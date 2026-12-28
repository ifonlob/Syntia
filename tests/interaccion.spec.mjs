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
      page.getByRole("status").filter({ hasText: mensaje })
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
