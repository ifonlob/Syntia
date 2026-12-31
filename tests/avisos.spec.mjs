import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const luminancia = (rgb) => {
  const canales = rgb
    .match(/\d+/g)
    .slice(0, 3)
    .map((n) => Number(n) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return canales[0] * 0.2126 + canales[1] * 0.7152 + canales[2] * 0.0722;
};

test("Mensajes: perder la respuesta de DELETE exige comprobar el resultado", async ({
  page,
}, info) => {
  await preparar(page);
  await page.route("**/mensajes/msg", (ruta) => ruta.abort("connectionreset"));
  await page.goto("/#/mensajes");
  page.once("dialog", (dialogo) => dialogo.accept());
  const borrar = page.locator('[data-accion="borrar-mensaje"]');
  await borrar.click();
  await expect(borrar).toBeFocused();
  const aviso = page.locator("#estado-seccion");
  await expect(aviso).toContainText("No se pudo confirmar");
  await comprobar(aviso, "warning", info, "light");
});

test("Una lectura fallida no resuelve la incertidumbre del alta", async ({
  page,
}) => {
  await preparar(page, { vacio: true });
  let bloquear = false;
  await page.route("**/entradasDiarias**", (ruta) => {
    if (ruta.request().method() === "POST") return ruta.abort("failed");
    if (bloquear) return ruta.fulfill({ status: 503 });
    return ruta.fallback();
  });
  await page.goto("/#/nuevo-registro");
  await page.getByLabel("Horas de sueño").fill("8");
  await page.getByLabel("Energía (1–10)").fill("7");
  await page.getByLabel("Estrés (1–10)").fill("3");
  await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
  const estado = page.locator(".formulario-entrada__estado");
  await expect(estado).toContainText("No se pudo confirmar");
  bloquear = true;
  await page.getByRole("button", { name: "Comprobar fecha" }).press("Enter");
  await expect(estado).toContainText("sigue sin confirmarse");
  expect(await estado.getAttribute("data-aviso")).toBe("warning");
});

async function comprobar(aviso, tipo, info, tema) {
  await expect(aviso).toBeVisible();
  const estilos = await aviso.evaluate((nodo, tipo) => {
    const estilo = getComputedStyle(nodo);
    const icono = getComputedStyle(nodo, "::before");
    const referencia = document.createElement("span");
    referencia.style.color = `var(--status-${tipo})`;
    document.body.append(referencia);
    const esperado = getComputedStyle(referencia).color;
    referencia.remove();
    return {
      color: estilo.color,
      fondo: estilo.backgroundColor,
      esperado,
      icono: icono.content,
    };
  }, tipo);
  await info.attach(`${tema}-${tipo}`, {
    body: await aviso.screenshot(),
    contentType: "image/png",
  });
  expect(estilos.color).toBe(estilos.esperado);
  expect.soft(estilos.fondo).toMatch(/^rgb\(/);
  const [a, b] = [luminancia(estilos.color), luminancia(estilos.fondo)].sort(
    (x, y) => x - y
  );
  const contraste = (b + 0.05) / (a + 0.05);
  await info.attach("medida", {
    body: JSON.stringify({ tipo, tema, ...estilos, contraste }),
    contentType: "application/json",
  });
  expect(contraste).toBeGreaterThanOrEqual(4.5);
  expect.soft(estilos.icono).not.toBe("none");
  await expect(aviso).toHaveAttribute("aria-live", "polite");
  await expect(aviso).toHaveAttribute("aria-atomic", "true");
}

async function rellenarContacto(page) {
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Persona ficticia");
  await page.getByLabel("Correo electrónico").fill("demo@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  await page
    .getByRole("textbox", { name: "Mensaje" })
    .fill("Consulta ficticia para la prueba.");
  return page.getByRole("button", { name: "Enviar mensaje" });
}

test("Un POST 201 con otra identidad no confirma el envío", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.route("**/mensajes", (ruta) =>
    ruta.fulfill({
      status: 201,
      json: { ...ruta.request().postDataJSON(), id: "otro" },
    })
  );
  const enviar = await rellenarContacto(page);
  await enviar.press("Enter");
  const aviso = page.locator("#estado-contacto");
  await expect(aviso).toHaveAttribute("data-aviso", "warning");
  await expect(aviso).toContainText("No se pudo confirmar");
});

for (const tema of ["light", "dark"]) {
  test(`Login ${tema}: validación descrita y error de acceso`, async ({
    page,
  }, info) => {
    await preparar(page, { sesion: false, tema });
    await page.goto("/#/login");
    const nombre = page.locator("#nombre-login");
    await nombre.press("Tab");
    await expect(nombre).toHaveAttribute("aria-invalid", "true");
    const error = page.locator("#error-nombre-login");
    await expect(error).toBeVisible();
    await expect(nombre).toHaveAccessibleDescription(await error.innerText());
    await nombre.fill("Persona ficticia");
    await expect(error).toBeEmpty();
    await page.locator("#correo-login").fill("ausente@example.test");
    await page.getByRole("button", { name: "Iniciar sesión" }).press("Enter");
    const aviso = page.locator("#estado-login");
    await expect(aviso).toContainText("no coinciden");
    await comprobar(aviso, "error", info, tema);
  });
  test(`Contacto ${tema}: espera, rechazo y confirmación`, async ({
    page,
  }, info) => {
    await preparar(page, { sesion: false, tema });
    let liberar;
    await page.route(
      "**/mensajes",
      async (ruta) => {
        await new Promise((resolve) => {
          liberar = resolve;
        });
        await ruta.fulfill({ status: 422 });
      },
      { times: 1 }
    );
    const boton = await rellenarContacto(page);
    const aviso = page.locator("#estado-contacto");
    await boton.press("Enter");
    await expect.poll(() => Boolean(liberar)).toBe(true);
    await expect(aviso).toBeFocused();
    await expect(aviso).toHaveClass(/estado-carga--activo/);
    await comprobar(aviso, "info", info, tema);
    liberar();
    await expect(aviso).toContainText("no son válidos");
    await comprobar(aviso, "error", info, tema);
    await boton.press("Enter");
    await expect(aviso).toContainText("guardado correctamente");
    await comprobar(aviso, "success", info, tema);
  });
  test(`Contacto ${tema}: sin respuesta no hay éxito`, async ({
    page,
  }, info) => {
    await preparar(page, { sesion: false, tema });
    let intentos = 0;
    await page.route("**/mensajes", (ruta) => {
      intentos++;
      return ruta.abort("connectionreset");
    });
    const boton = await rellenarContacto(page);
    await boton.press("Enter");
    const aviso = page.locator("#estado-contacto");
    await expect(aviso).toContainText("No se pudo confirmar");
    await comprobar(aviso, "warning", info, tema);
    await expect(aviso).not.toContainText("correctamente");
    expect(intentos).toBe(1);
  });
}
