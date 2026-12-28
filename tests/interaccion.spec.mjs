import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

test("Historial: abrir, recorrer y cerrar el diálogo con teclado", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/historial");
  const acciones = page.getByRole("button", {
    name: /^Ver detalles del registro del/,
  });
  await expect(acciones).toHaveCount(2);
  const primera = acciones.first();
  const nombre = await primera.getAttribute("aria-label");
  await expect(acciones.last()).not.toHaveAttribute("aria-label", nombre);
  await primera.press("Enter");
  const dialogo = page.getByRole("dialog", { name: "Detalles del registro" });
  const cerrar = dialogo.getByRole("button", { name: "Cerrar detalles" });
  const contenido = dialogo.getByRole("region", {
    name: "Contenido del registro",
  });
  await expect(cerrar).toBeFocused();
  const { violations } = await new AxeBuilder({ page })
    .include("#dialogo-detalles")
    .analyze();
  expect(violations).toEqual([]);
  await page.keyboard.press("Shift+Tab");
  await expect(contenido).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cerrar).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(contenido).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialogo).toBeHidden();
  await expect(primera).toBeFocused();
  await primera.press("Enter");
  await cerrar.press("Enter");
  await expect(primera).toBeFocused();
});

test("Lectura emergente de Evolución: deja pasar el puntero, persiste y se cierra con Escape", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/evolucion");
  const lienzo = page.locator(".evolucion__trazado canvas");
  const lectura = page.locator(".evolucion__lectura-puntero");
  await expect(lienzo).toBeVisible();
  await expect
    .poll(() =>
      lienzo.evaluate((nodo) =>
        window.Chart?.getChart(nodo)?.data.datasets[2].data.includes(7)
      )
    )
    .toBe(true);
  const punto = await lienzo.evaluate((nodo) => {
    const grafica = window.Chart.getChart(nodo);
    const indice = grafica.data.datasets[2].data.indexOf(7);
    const { x, y } = grafica.getDatasetMeta(2).data[indice];
    return { x, y };
  });
  await lienzo.hover({ position: punto });
  await expect(lectura).toContainText("Energía: 7 / 10");
  const texto = await lectura.textContent();
  await lectura.hover();
  await expect(lectura).toHaveText(texto);
  await lienzo.hover({ position: punto });
  await page.keyboard.press("Escape");
  await expect(lectura).toBeHidden();
  await lienzo.hover({ position: { x: punto.x + 1, y: punto.y } });
  await expect(lectura).toBeHidden();
  await page.getByRole("heading", { name: "Gráfica semanal" }).hover();
  await lienzo.hover({ position: punto });
  await expect(lectura).toHaveText(texto);
  await page.getByRole("heading", { name: "Gráfica semanal" }).hover();
  await expect(lectura).toBeHidden();
});

test("Historial: un registro ausente no abre un diálogo obsoleto", async ({
  page,
}) => {
  const db = await preparar(page);
  await page.goto("/#/historial");
  const primera = page
    .getByRole("button", { name: /^Ver detalles del registro del/ })
    .first();
  await expect(primera).toBeVisible();
  db.entradasDiarias.length = 0;
  await primera.press("Enter");
  await expect(
    page.getByText("Esta entrada ya no está disponible en tu historial.")
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(primera).toBeFocused();
});

for (const [ruta, api, mensaje, destino] of [
  [
    "inicio",
    "/entradasDiarias",
    /No se pudo cargar el resumen/,
    "Tu último registro",
  ],
  [
    "historial",
    "/entradasDiarias",
    /No se pudo cargar el historial/,
    "Historial de registros",
  ],
  ["perfil", "/usuarios/auditoria", /No se pudo cargar el perfil/, "Mi perfil"],
]) {
  test(`Recuperación de foco después de reintentar en ${ruta}`, async ({
    page,
  }) => {
    let fallo = true;
    await preparar(page, { falla: (url) => fallo && url.pathname === api });
    await page.goto(`/#/${ruta}`);
    await expect(
      page.locator('[aria-live="polite"]').filter({ hasText: mensaje })
    ).toBeVisible();
    const reintentar = page.getByRole("button", { name: "Reintentar" });
    await expect(reintentar).toBeVisible();
    fallo = false;
    await reintentar.press("Enter");
    await expect(
      page.getByRole("heading", { name: destino, exact: true })
    ).toBeFocused();
    await expect(page.getByText(mensaje)).toBeHidden();
    await expect(reintentar).toBeHidden();
  });
}

test("Evolución: tabla, nombres de regiones y desplazamiento por teclado", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await preparar(page);
  await page.goto("/#/evolucion");
  const tabla = page.getByRole("table", { name: /^Detalle diario/ });
  await expect(tabla.getByRole("row")).toHaveCount(8);
  await expect(
    page.getByRole("region", { name: "Detalle diario", exact: true })
  ).toHaveCount(1);
  const region = page.getByRole("region", {
    name: "Desplazamiento horizontal de la tabla",
  });
  await region.focus();
  await expect(region).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => region.evaluate((nodo) => nodo.scrollLeft))
    .toBeGreaterThan(0);
  await expect(
    page.getByRole("img", { name: /^Gráfica semanal/ })
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Evolución");
});

test("Router: salto, navegación, atrás, recarga y 404", async ({ page }) => {
  await preparar(page);
  await page.goto("/#/inicio");
  await page.keyboard.press("Tab");
  const salto = page.getByRole("link", {
    name: "Saltar al contenido principal",
  });
  await expect(salto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(page).toHaveURL(/#\/inicio$/);
  const enlace = page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Historial" });
  await enlace.press("Enter");
  const titulo = page.getByRole("heading", { level: 1 });
  await expect(titulo).toBeFocused();
  await expect(titulo).toHaveText("Historial de registros");
  await expect(enlace).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveTitle("Historial · Syntia");
  await page.goBack();
  await expect(titulo).toContainText("Inicio");
  await page.reload();
  await expect(page).toHaveTitle("Inicio · Syntia");
  await page.evaluate(() => {
    location.hash = "/no-existe";
  });
  await expect(titulo).toHaveText("Página no encontrada");
  await expect(titulo).toBeFocused();
  await expect(page.locator(".navegacion [aria-current]")).toHaveCount(0);
});

test("Acceso simulado: redirección, autocompletado y acceso sin prueba cognitiva", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.goto("/#/historial");
  await expect(page).toHaveURL(/#\/login$/);
  const nombre = page.getByRole("textbox", { name: "Nombre de usuario" });
  const correo = page.getByRole("textbox", { name: "Correo electrónico" });
  await expect(nombre).toHaveAttribute("autocomplete", "username");
  await expect(correo).toHaveAttribute("autocomplete", "email");
  await nombre.fill("prueba");
  await correo.fill("prueba@example.test");
  await page.getByRole("button", { name: "Iniciar sesión" }).press("Enter");
  await expect(page).toHaveURL(/#\/inicio$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("Contacto: instrucciones, error asociado y envío ficticio", async ({
  page,
}) => {
  const datos = await preparar(page, { sesion: false });
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Prueba ficticia");
  await page.getByLabel("Correo electrónico").fill("prueba@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  const mensaje = page.getByRole("textbox", { name: "Mensaje" });
  await expect(mensaje).toHaveAccessibleDescription(/20 y 1000 caracteres/);
  await mensaje.fill("Corto");
  await mensaje.press("Tab");
  await expect(mensaje).toHaveAttribute("aria-invalid", "true");
  await expect(mensaje).toHaveAccessibleDescription(/20 caracteres/);
  await mensaje.fill("Este mensaje ficticio comprueba el estado de éxito.");
  const llamada = page.getByRole("checkbox", {
    name: "Prefiero que me llaméis",
  });
  await llamada.check();
  const telefono = page.getByRole("textbox", { name: /^Teléfono/ });
  await expect(telefono).toHaveAttribute("required", "");
  await llamada.uncheck();
  await page.getByRole("button", { name: "Enviar mensaje" }).press("Enter");
  const estado = page.locator("#estado-contacto");
  await expect(estado).toHaveText("Tu mensaje se ha guardado correctamente.");
  await expect(estado).toBeFocused();
  expect(datos.mensajes).toHaveLength(2);
});

test("Registro: instrucciones, validación y confirmación de alta sin guardar la contraseña", async ({
  page,
}) => {
  const datos = await preparar(page, { sesion: false });
  await page.goto("/#/registro");
  await page.getByLabel("Nombre de usuario").fill("nueva-prueba");
  await page.getByLabel("Correo electrónico").fill("alta@example.test");
  const clave = page.getByLabel("Contraseña", { exact: true });
  await expect(clave).toHaveAccessibleDescription(/8 caracteres/);
  await clave.fill("Mal");
  await clave.press("Tab");
  await expect(clave).toHaveAttribute("aria-invalid", "true");
  await clave.fill("Ejemplo-42");
  await page.getByLabel("Repetir contraseña").fill("Ejemplo-42");
  await page.getByLabel("Fecha de nacimiento").fill("1990-01-01");
  await page.getByRole("checkbox", { name: /He leído y acepto/ }).check();
  await page.getByRole("button", { name: "Crear mi cuenta" }).press("Enter");
  const estado = page.locator("#estado-registro");
  await expect(estado).toHaveText(/Tu cuenta se ha creado correctamente/);
  await expect(estado).toBeFocused();
  expect(datos.usuarios.at(-1)).not.toHaveProperty("password");
  await expect(page).toHaveURL(/#\/inicio$/);
});

test("Medicación: validación con etiqueta y foco en la confirmación", async ({
  page,
}) => {
  const datos = await preparar(page);
  await page.goto("/#/medicacion");
  const nombre = page.getByLabel("Nombre del medicamento", { exact: true });
  await nombre.focus();
  await nombre.press("Tab");
  await expect(nombre).toHaveAttribute("aria-invalid", "true");
  await nombre.fill("Medicamento ficticio");
  await page
    .getByRole("group", { name: "Nuevo medicamento" })
    .getByLabel("Dosis")
    .fill("1 unidad");
  await page
    .getByRole("button", { name: "Guardar medicamento" })
    .press("Enter");
  const estado = page
    .locator('[aria-live="polite"]')
    .filter({ hasText: "Medicamento guardado correctamente." });
  await expect(estado).toBeFocused();
  expect(datos.medicamentos.at(-1).nombre).toBe("Medicamento ficticio");
});

test("Síntomas: duplicado asociado al campo y alta confirmada", async ({
  page,
}) => {
  const datos = await preparar(page);
  await page.goto("/#/sintomas");
  await page.getByLabel("Categoría").selectOption("general");
  const nombre = page.getByLabel("Nombre", { exact: true });
  await nombre.fill("fatiga");
  await nombre.press("Tab");
  await expect(nombre).toHaveAttribute("aria-invalid", "true");
  await nombre.fill("Tensión de prueba");
  await page.getByRole("button", { name: "Guardar síntoma" }).press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "Síntoma guardado correctamente." })
  ).toBeFocused();
  expect(datos.definicionesSintomas.at(-1).nombre).toBe("tensión de prueba");
});

test("Nueva entrada: validación, guardado y foco en su estado", async ({
  page,
}) => {
  const datos = await preparar(page, { vacio: true });
  await page.goto("/#/nuevo-registro");
  const sueno = page.getByLabel("Horas de sueño");
  await sueno.fill("25");
  await sueno.press("Tab");
  await expect(sueno).toHaveAttribute("aria-invalid", "true");
  await sueno.fill("8");
  await page.getByLabel(/Energía/).fill("7");
  await page.getByLabel(/Estrés/).fill("3");
  await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "Entrada guardada correctamente." })
  ).toBeFocused();
  expect(datos.entradasDiarias).toHaveLength(1);
});
