import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

test("Historial vacío ofrece crear el primer registro", async ({ page }) => {
  const db = await preparar(page, { vacio: true, tema: "dark" });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/#/historial");
  const vacio = page.locator("#resultados-historial .estado-vacio");
  await expect(vacio).toContainText("Todavía no hay registros diarios.");
  await expect(page.locator("#estado-seccion")).not.toHaveText("0 registros");
  await vacio
    .getByRole("link", { name: "Crear mi primer registro" })
    .press("Enter");
  await expect(page).toHaveURL(/#\/nuevo-registro$/);
  await page.getByLabel("Horas de sueño").fill("7");
  await page.getByLabel("Energía (1–10)").fill("6");
  await page.getByLabel("Estrés (1–10)").fill("4");
  await page
    .getByRole("button", { name: /guardar (registro|entrada)/i })
    .press("Enter");
  await expect.poll(() => db.entradasDiarias.length).toBe(1);
  await page
    .getByRole("link", { name: "Historial", exact: true })
    .press("Enter");
  await expect(page.locator("#estado-seccion")).toHaveText("1 registro");
  await expect(vacio).toHaveCount(0);
});

test("Limpiar una búsqueda sin coincidencias restaura resultados y foco", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/historial");
  const buscar = page.getByRole("searchbox", { name: "Buscar registros" });
  await expect(page.locator("#estado-seccion")).toHaveText("2 registros");
  await buscar.fill("No existe");
  await buscar.press("Enter");
  await expect(
    page.getByText("No hay registros que coincidan", { exact: false })
  ).toBeVisible();
  await expect(buscar).toBeFocused();
  await page.getByRole("button", { name: "Limpiar filtros" }).press("Enter");
  await expect(buscar).toBeEmpty();
  await expect(buscar).toBeFocused();
  await expect(page.locator("#estado-seccion")).toHaveText("2 registros");
  await expect(page.locator("#resultados-historial .estado-vacio")).toHaveCount(
    0
  );
});

test("Historial conserva las tarjetas ante un HTTP 503 o una página incoherente", async ({
  page,
}) => {
  await preparar(page);
  await page.route(
    (url) => url.pathname === "/entradasDiarias" && url.searchParams.has("q"),
    (route) => {
      const filtro = new URL(route.request().url()).searchParams.get("q");
      if (filtro === "Error") return route.fulfill({ status: 503 });
      return route.fulfill({
        headers: {
          "X-Total-Count": filtro === "Incoherente" ? "2" : "1",
          "Access-Control-Expose-Headers": "X-Total-Count",
        },
        json:
          filtro === "Incoherente"
            ? []
            : [{ id: "sin-fecha", usuarioId: "auditoria" }],
      });
    }
  );
  await page.goto("/#/historial");
  const tarjeta = page.locator('[data-entrada-id="entrada-0"]');
  await expect(tarjeta).toBeVisible();
  const buscar = page.getByRole("searchbox");
  const estado = page.locator("#estado-seccion");
  for (const [filtro, error] of [
    ["Error", "El servidor no está disponible"],
    ["Incoherente", "La respuesta del servidor no es válida"],
    ["Sin fecha", "La respuesta del servidor no es válida"],
  ]) {
    const respuesta = page.waitForResponse(
      (r) => new URL(r.url()).searchParams.get("q") === filtro
    );
    await buscar.fill(filtro);
    await buscar.press("Enter");
    await respuesta;
    await expect(estado).toContainText(error);
    await expect(tarjeta).toBeVisible();
    await expect(
      page.locator("#resultados-historial .estado-vacio")
    ).toHaveCount(0);
  }
});

test("Al borrar el último mensaje se anuncia el borrado y se ofrece Contacto", async ({
  page,
}) => {
  await preparar(page);
  page.on("dialog", async (dialogo) => dialogo.accept());
  await page.goto("/#/mensajes");
  await page.getByRole("button", { name: /^Borrar mensaje:/ }).press("Enter");
  await expect(page.locator("#estado-seccion")).toHaveText("Mensaje borrado.");
  await expect(
    page.getByRole("heading", { name: "Mensajes enviados" })
  ).toBeFocused();
  const vacio = page.locator(".mensajes .estado-vacio");
  await expect(vacio).toContainText("Todavía no has enviado ninguna consulta.");
  await vacio.getByRole("link", { name: "Ir a Contacto" }).press("Enter");
  await expect(page).toHaveURL(/#\/contacto$/);
});

test("Inicio distingue una métrica ausente de un cero y conserva entradas si fallan los síntomas", async ({
  page,
}) => {
  let reintento = false;
  const db = await preparar(page, {
    falla: (url) =>
      (!reintento && url.pathname === "/aparicionesSintomas") ||
      (reintento && url.pathname === "/entradasDiarias"),
  });
  db.entradasDiarias[0].horasSueno = 0;
  db.entradasDiarias[0].nivelEstres = null;
  delete db.entradasDiarias[1].horasSueno;
  await page.goto("/#/inicio");
  await expect(page.locator(".tarjeta-sintomas__estado")).toContainText(
    "No se pudieron cargar los síntomas"
  );
  await expect(page.locator(".metricas-ultimo__valor").first()).toHaveText(
    "0 h"
  );
  await expect(page.locator(".metricas-ultimo__valor").last()).toHaveText(
    "Sin dato"
  );
  await expect(page.locator(".actividad-reciente")).toContainText(
    "Sueño: sin dato"
  );
  await expect(page.locator(".actividad-reciente")).not.toContainText(
    "undefined"
  );
  reintento = true;
  await page.getByRole("button", { name: "Reintentar" }).press("Enter");
  await expect(page.locator(".tarjeta-sintomas__lista")).toContainText(
    "Fatiga"
  );
  await expect(page.locator(".actividad-reciente")).toContainText(
    "Sueño: sin dato"
  );
});

test("Evolución distingue una semana vacía de una con valores insuficientes", async ({
  page,
}) => {
  const db = await preparar(page, { vacio: true });
  await page.goto("/#/evolucion");
  await expect(page.locator(".evolucion__estado-datos")).toHaveText(
    "No hay registros en esta semana."
  );
  await expect(
    page.getByRole("table", { name: /^Detalle diario/ })
  ).toBeVisible();
  await expect(page.locator(".evolucion__cobertura")).toHaveText("");
  const hoy = new Date().toLocaleDateString("sv-SE");
  db.entradasDiarias.push(
    { id: "duplicada-a", usuarioId: "auditoria", fecha: hoy },
    { id: "duplicada-b", usuarioId: "auditoria", fecha: hoy }
  );
  await page.reload();
  await expect(page.locator(".evolucion__estado-grafica")).toHaveText(
    "No hay valores válidos en esta semana."
  );
  await expect(page.locator(".evolucion__estado-datos")).toBeEmpty();
});

test("Nueva entrada distingue el fallo del detalle de una fecha sin registros", async ({
  page,
}) => {
  await preparar(page, {
    falla: (url) => url.pathname === "/definicionesSintomas",
  });
  await page.goto("/#/nuevo-registro");
  await expect(
    page.getByText("No se pudo cargar el detalle de la entrada", {
      exact: true,
    })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Reintentar búsqueda" })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Medicación registrada" })
  ).toHaveCount(0);
});

test("Una toma puntual precargada no aparece junto a un mensaje de ausencia", async ({
  page,
}) => {
  const db = await preparar(page);
  db.tratamientos.length = 0;
  db.tomasMedicacion.push({
    id: "puntual",
    entradaId: "entrada-0",
    medicamentoId: "m1",
    hora: "10:00",
    dosisTexto: "1 unidad",
    estado: "tomada",
  });
  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  await expect(
    page.locator(".entrada-medicacion-puntual__tarjeta")
  ).toContainText("Ejemplo");
  await expect(
    page.locator(".entrada-medicacion-puntual__estado")
  ).not.toContainText("Sin medicamentos puntuales añadidos.");
});

test("Una búsqueda vacía de una sesión anterior no sustituye los registros de la cuenta actual", async ({
  page,
}) => {
  const db = await preparar(page);
  db.entradasDiarias.push({
    ...db.entradasDiarias[0],
    id: "entrada-otra",
    usuarioId: "otra",
  });
  const antigua = (url) =>
    url.pathname === "/entradasDiarias" &&
    url.searchParams.get("q") === "Vacio";
  await page.route(antigua, () => {});
  await page.goto("/#/historial");
  await expect(page.locator("#estado-seccion")).toHaveText("2 registros");
  const peticion = page.waitForRequest((request) =>
    antigua(new URL(request.url()))
  );
  await page.getByRole("searchbox").fill("Vacio");
  await peticion;
  await expect(page.locator("#resultados-historial")).toHaveAttribute(
    "aria-busy",
    "true"
  );
  const cancelada = page.waitForEvent("requestfailed", {
    predicate: (request) => antigua(new URL(request.url())),
  });
  await page.evaluate(async () => {
    const { iniciarSesion } = await import("/assets/js/sesion.js");
    iniciarSesion({ id: "otra", nombreUsuario: "Cuenta ficticia" });
  });
  await cancelada;
  await expect(page.locator('[data-entrada-id="entrada-otra"]')).toBeVisible();
  await expect(page.locator("#estado-seccion")).toHaveText("1 registro");
  await expect(page.locator("#resultados-historial .estado-vacio")).toHaveCount(
    0
  );
});

test("Medicación ofrece enfocar el formulario cuando no existen tratamientos", async ({
  page,
}) => {
  await preparar(page, { vacio: true });
  await page.goto("/#/medicacion");
  const vacio = page.locator(".tratamientos__listado .estado-vacio");
  await expect(vacio).toContainText("Todavía no hay tratamientos registrados.");
  await vacio
    .getByRole("button", { name: "Configurar un tratamiento" })
    .press("Enter");
  await expect(page.getByLabel("Medicamento", { exact: true })).toBeFocused();
});
