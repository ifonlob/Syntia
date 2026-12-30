import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

for (const falla of [false, true]) {
  test(`La navegación pendiente respeta el foco al ${falla ? "fallar" : "terminar"}`, async ({
    page,
  }) => {
    await preparar(page);
    let responder;
    await page.route("http://localhost:3000/mensajes**", async (route) => {
      await new Promise((resolver) => {
        responder = resolver;
      });
      if (falla) await route.fulfill({ status: 503 });
      else await route.fallback();
    });
    await page.goto("/#/contacto");
    const nav = page.getByRole("navigation", { name: "Principal" });
    await page
      .getByRole("link", { name: "Mensajes enviados", exact: true })
      .press("Enter");
    await expect(page.locator("#estado-ruta")).toHaveText("Cargando Mensajes…");
    const otroEnlace = nav.getByRole("link", { name: "Síntomas" });
    await otroEnlace.focus();
    await expect(otroEnlace).toBeFocused();
    await expect.poll(() => Boolean(responder)).toBe(true);
    responder();
    await expect(
      page.getByRole("heading", {
        name: falla ? "No se pudo cargar Mensajes" : "Mensajes enviados",
      })
    ).toBeVisible();
    await expect(otroEnlace).toBeFocused();
    await expect(page.locator("#estado-ruta")).toHaveText(
      falla ? "No se pudo cargar Mensajes" : ""
    );
  });
}

test("Un detalle tardío no abre un modal cuando la persona sigue tabulando", async ({
  page,
}) => {
  await preparar(page);
  let responder;
  await page.route(
    (url) => url.pathname === "/entradasDiarias" && url.searchParams.has("id"),
    async (route) => {
      await new Promise((resolver) => {
        responder = resolver;
      });
      await route.fallback();
    }
  );
  await page.goto("/#/historial");
  const botones = page.getByRole("button", { name: /^Ver detalles/ });
  await expect(botones).toHaveCount(2);
  const [detalle, siguiente] = await botones.all();
  await detalle.press("Enter");
  await expect(detalle).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Tab");
  await expect(siguiente).toBeFocused();
  await expect.poll(() => Boolean(responder)).toBe(true);
  responder();
  await expect(detalle).not.toHaveAttribute("aria-busy");
  await expect(siguiente).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Una página lenta mantiene una posición de foco y no recupera el foco después", async ({
  page,
}) => {
  const db = await preparar(page);
  const ejemplo = db.entradasDiarias[0];
  for (let indice = 0; indice < 10; indice++) {
    db.entradasDiarias.push({ ...ejemplo, id: `prueba-pagina-${indice}` });
  }
  let responder;
  await page.route(
    (url) =>
      url.pathname === "/entradasDiarias" &&
      url.searchParams.get("_page") === "2",
    async (route) => {
      await new Promise((resolver) => {
        responder = resolver;
      });
      await route.fallback();
    }
  );
  await page.goto("/#/historial");
  await page
    .getByRole("button", { name: "Siguiente", exact: true })
    .press("Enter");
  await expect(page.locator("#resultados-historial")).toHaveAttribute(
    "aria-busy",
    "true"
  );
  const indicador = page.locator("#indicador-pagina-historial");
  await expect(indicador).toBeFocused();
  const buscar = page.getByRole("searchbox", { name: "Buscar registros" });
  await buscar.focus();
  await expect.poll(() => Boolean(responder)).toBe(true);
  responder();
  await expect(indicador).toHaveText("Página 2 de 2");
  await expect(buscar).toBeFocused();
});

test("Cambiar de cuenta con el detalle abierto retira el diálogo y recupera foco", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/historial");
  await page
    .getByRole("button", { name: /^Ver detalles/ })
    .first()
    .press("Enter");
  const dialogo = page.getByRole("dialog");
  await expect(
    dialogo.getByRole("button", { name: "Cerrar detalles" })
  ).toBeFocused();
  await page.evaluate(async () => {
    const { iniciarSesion } = await import("/assets/js/sesion.js");
    iniciarSesion({ id: "nueva-cuenta", nombreUsuario: "Cuenta ficticia B" });
  });
  await expect(dialogo).toHaveCount(0);
  await expect(
    page.getByRole("searchbox", { name: "Buscar registros" })
  ).toBeFocused();
  await expect(page.locator("#estado-seccion")).toHaveText("Historial vacío.");
});

test("Borrar un mensaje conserva el foco durante el DELETE y pasa al siguiente", async ({
  page,
}) => {
  const db = await preparar(page);
  db.mensajes.push({
    ...db.mensajes[0],
    id: "otro-msg",
    motivo: "privacidad-datos",
  });
  let responder;
  await page.route("http://localhost:3000/mensajes/msg", async (route) => {
    if (route.request().method() !== "DELETE") return route.fallback();
    await new Promise((resolver) => {
      responder = resolver;
    });
    await route.fallback();
  });
  page.on("dialog", async (dialogo) => dialogo.accept());
  await page.goto("/#/mensajes");
  await page.locator('[data-mensaje-id="msg"] button').press("Enter");
  const estado = page.locator("#estado-seccion");
  await expect(estado).toHaveText("Borrando mensaje…");
  await expect(estado).toBeFocused();
  await expect.poll(() => Boolean(responder)).toBe(true);
  responder();
  await expect(estado).toHaveText("Mensaje borrado.");
  await expect(
    page.getByRole("button", { name: /Borrar mensaje: Privacidad/ })
  ).toBeFocused();
});

test("El error asíncrono al borrar una cuenta respeta el foco elegido", async ({
  page,
}) => {
  await preparar(page);
  let responder;
  await page.route("http://localhost:3000/entradasDiarias**", async (route) => {
    await new Promise((resolver) => {
      responder = resolver;
    });
    await route.fulfill({ status: 503 });
  });
  page.on("dialog", async (dialogo) => dialogo.accept());
  await page.goto("/#/perfil");
  const borrar = page.getByRole("button", { name: /Eliminar cuenta/ });
  await borrar.press("Enter");
  const ayuda = page.getByRole("link", { name: "Ayuda y contacto" });
  await ayuda.focus();
  await expect.poll(() => Boolean(responder)).toBe(true);
  responder();
  await expect(page.locator(".tarjeta-perfil__estado")).toContainText(
    "No se ha podido completar"
  );
  await expect(borrar).toBeEnabled();
  await expect(ayuda).toBeFocused();
});

test("Un síntoma duplicado detectado tarde no roba foco al mostrar el error", async ({
  page,
}) => {
  const db = await preparar(page);
  let responder;
  await page.goto("/#/sintomas");
  const nombre = page.getByLabel("Nombre", { exact: true });
  await nombre.fill("Nombre ficticio");
  await page.getByLabel("Categoría").selectOption("general");
  await page.route(
    "http://localhost:3000/definicionesSintomas**",
    async (route) => {
      await new Promise((resolver) => {
        responder = resolver;
      });
      await route.fallback();
    }
  );
  await page.getByRole("button", { name: "Guardar síntoma" }).press("Enter");
  const ayuda = page.getByRole("link", { name: "Ayuda y contacto" });
  await ayuda.focus();
  await expect.poll(() => Boolean(responder)).toBe(true);
  db.definicionesSintomas.push({
    id: "concurrente",
    nombre: "Nombre ficticio",
    categoria: "general",
  });
  responder();
  await expect(nombre).toHaveAttribute("aria-invalid", "true");
  await expect(nombre).toBeEnabled();
  await expect(ayuda).toBeFocused();
});

for (const [etiqueta, destino] of [
  ["Añadir un síntoma (opcional)", "input[name=intensidad]"],
  [
    "Añadir un medicamento puntual (opcional)",
    ".entrada-medicacion-puntual__tarjeta input[type=time]",
  ],
]) {
  test(`La última opción de ${etiqueta} deja foco en el campo añadido`, async ({
    page,
  }) => {
    const db = await preparar(page);
    db.entradasDiarias.length = 0;
    db.tratamientos.length = 0;
    await page.goto("/#/nuevo-registro");
    const selector = page.getByLabel(etiqueta, { exact: true });
    await expect(selector).toBeEnabled();
    await selector.press("End");
    await expect(selector).toBeDisabled();
    await expect(page.locator(destino)).toBeFocused();
  });
}

for (const incierta of [false, true]) {
  test(`La fecha ${incierta ? "tras un envío incierto" : "ocupada al guardar"} no roba el foco`, async ({
    page,
  }) => {
    const db = await preparar(page, { vacio: true });
    let consultas = 0;
    let responder;
    let envios = 0;
    let altaDiferida;
    await page.route(
      "http://localhost:3000/entradasDiarias**",
      async (route) => {
        if (route.request().method() === "POST") {
          envios++;
          altaDiferida = route.request().postDataJSON();
          return route.abort("failed");
        }
        if (!new URL(route.request().url()).searchParams.has("fecha"))
          return route.fallback();
        consultas++;
        if (consultas === 2 && !incierta) {
          db.entradasDiarias.push({
            id: "fecha-ocupada",
            usuarioId: "auditoria",
            fecha: new URL(route.request().url()).searchParams.get("fecha"),
          });
        } else if (consultas === 3) {
          await new Promise((resolver) => {
            responder = resolver;
          });
          if (altaDiferida) db.entradasDiarias.push(altaDiferida);
        }
        return route.fallback();
      }
    );
    await page.goto("/#/nuevo-registro");
    await page.getByLabel("Horas de sueño").fill("7");
    await page.getByLabel("Energía (1–10)").fill("6");
    await page.getByLabel("Estrés (1–10)").fill("4");
    await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
    if (incierta) {
      await page
        .getByRole("button", { name: "Comprobar fecha" })
        .press("Enter");
    }
    await expect.poll(() => Boolean(responder)).toBe(true);
    const ayuda = page.getByRole("link", { name: "Ayuda y contacto" });
    await ayuda.focus();
    responder();
    await expect(
      page.getByRole("heading", { name: "Entrada existente" })
    ).toBeVisible();
    await expect(ayuda).toBeFocused();
    expect(envios).toBe(incierta ? 1 : 0);
  });
}
