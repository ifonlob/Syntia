import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

for (const sesion of [false, true]) {
  test(`La 404 conserva el foco y la salida al recargar ${sesion ? "con" : "sin"} sesión`, async ({
    page,
  }) => {
    await preparar(page, { sesion, tema: sesion ? "dark" : "light" });
    await page.setViewportSize({ width: 320, height: 640 });
    const aviso = page.getByRole("region", { name: "Página no encontrada" });
    const comprobar = async () => {
      await expect(aviso.getByRole("heading")).toBeFocused();
      await expect(
        aviso.getByRole("link", {
          name: sesion ? "Volver al inicio" : "Iniciar sesión",
        })
      ).toHaveAttribute("href", sesion ? "#/inicio" : "#/login");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBeLessThanOrEqual(320);
    };
    await page.goto("/#/no-existe");
    await comprobar();
    await page.reload();
    await comprobar();
    const { violations } = await new AxeBuilder({ page })
      .include(".aviso-error")
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    expect(violations).toEqual([]);
  });
}

for (const caso of [
  { codigo: 404, mensaje: /no se encontró/i },
  { codigo: 503, mensaje: /servidor no está disponible/i },
  { codigo: "red", mensaje: /no se pudo contactar/i },
  { codigo: "timeout", mensaje: /solicitud tardó demasiado/i },
]) {
  test(`Mensajes distingue el fallo ${caso.codigo} de una 404 de navegación`, async ({
    page,
  }) => {
    await preparar(page);
    const patron = "http://localhost:3000/mensajes**";
    if (caso.codigo === "timeout") {
      await page.clock.install();
      await page.route(patron, () => {
        // La respuesta queda pendiente hasta que venza el plazo del transporte.
      });
    } else {
      await page.route(patron, (route) =>
        caso.codigo === "red"
          ? route.abort("internetdisconnected")
          : route.fulfill({
              status: caso.codigo,
              body: "dato técnico reservado",
            })
      );
    }
    const consulta = page.waitForRequest(patron);
    await page.goto("/#/mensajes");
    await consulta;
    if (caso.codigo === "timeout") await page.clock.runFor(8_001);
    const aviso = page.getByRole("region", {
      name: "No se pudo cargar Mensajes",
    });
    await expect(aviso.getByRole("heading")).toBeFocused();
    await expect(aviso.getByRole("heading")).toHaveAccessibleDescription(
      caso.mensaje
    );
    await expect(aviso).toContainText(caso.mensaje);
    await expect(aviso).not.toContainText("dato técnico reservado");
    const reintentar = aviso.getByRole("button", { name: "Reintentar" });
    if (caso.codigo === 404) {
      await expect(reintentar).toHaveCount(0);
      await expect(
        aviso.getByRole("link", { name: "Volver al inicio" })
      ).toBeVisible();
      return;
    }
    await page.unroute(patron);
    await page.keyboard.press("Tab");
    await expect(reintentar).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByText("Mensaje ficticio de la prueba de accesibilidad.")
    ).toBeVisible();
  });
}

test("Un 401 al leer Mensajes permite volver a iniciar sesión", async ({
  page,
}) => {
  await preparar(page);
  await page.route("http://localhost:3000/mensajes**", (route) =>
    route.fulfill({ status: 401 })
  );
  await page.goto("/#/mensajes");
  const aviso = page.getByRole("region", {
    name: "No se pudo cargar Mensajes",
  });
  await expect(aviso.getByRole("heading")).toBeFocused();
  await aviso
    .getByRole("button", { name: "Volver a iniciar sesión" })
    .press("Enter");
  await expect(page).toHaveURL(/#\/login$/);
  await expect(
    page.getByRole("button", { name: "Iniciar sesión" })
  ).toBeVisible();
});

test("Salir de Mensajes durante la lectura no muestra un aviso ni roba el foco", async ({
  page,
}) => {
  await preparar(page);
  const ahora = Date.now();
  await page.clock.install({ time: ahora });
  await page.clock.pauseAt(ahora + 1_000);
  const patron = "http://localhost:3000/mensajes**";
  await page.route(patron, () => {});
  const consulta = page.waitForRequest(patron);
  await page.goto("/#/mensajes");
  await consulta;
  const cancelada = page.waitForEvent("requestfailed", {
    predicate: (peticion) => peticion.url().includes("/mensajes?"),
  });
  await page.getByRole("link", { name: "Síntomas" }).press("Enter");
  await cancelada;
  await expect(
    page.getByRole("heading", { name: "Catálogo de síntomas", level: 1 })
  ).toBeFocused();
  await expect(
    page.getByRole("region", { name: /No se pudo cargar/ })
  ).toHaveCount(0);
});

for (const modulo of ["main.js", "medicacion.js"]) {
  test(`Contacto se recupera por teclado si falla ${modulo} al arrancar`, async ({
    page,
  }) => {
    await preparar(page, { sesion: false });
    const patron = `**/assets/js/${modulo}`;
    await page.route(patron, (route) => route.abort("internetdisconnected"));
    const fallo = page.waitForEvent("requestfailed", {
      predicate: (peticion) => peticion.url().endsWith(`/assets/js/${modulo}`),
    });

    await page.goto("/#/contacto");
    await fallo;
    await expect(page).toHaveURL(/#\/contacto$/);
    const titulo = page.getByRole("heading", {
      name: "No se pudo iniciar Syntia",
    });
    await expect(titulo).toBeFocused();
    await expect(titulo).toHaveAccessibleDescription(/comprueba tu conexión/i);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page).toHaveTitle("No se pudo iniciar Syntia");
    expect
      .soft((await page.getByRole("main").boundingBox()).width)
      .toBeGreaterThan(900);
    const salto = page.getByRole("link", {
      name: "Saltar al contenido principal",
    });
    await salto.press("Enter");
    await expect(page).toHaveURL(/#\/contacto$/);
    await expect(page.getByRole("main")).toBeFocused();
    await page.unroute(patron);
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: "Recargar página" })
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#\/contacto$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Hablemos. Estamos aquí."
    );
  });
}
