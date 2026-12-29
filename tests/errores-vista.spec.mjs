import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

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
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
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
