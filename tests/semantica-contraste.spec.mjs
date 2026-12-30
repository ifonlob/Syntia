import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

test("La página actual mantiene una marca visible en colores forzados", async ({
  page,
}) => {
  await preparar(page);
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/#/historial");
  const navegacion = page.getByRole("navigation", { name: "Principal" });
  const actual = navegacion.getByRole("link", { name: "Historial" });
  await expect(actual).toHaveAttribute("aria-current", "page");
  await expect(actual).toHaveCSS("text-decoration-line", "underline");
  await expect(navegacion.getByRole("link", { name: "Inicio" })).not.toHaveCSS(
    "text-decoration-line",
    "underline"
  );
});

for (const tema of ["light", "dark"]) {
  test(`La marca de página actual se distingue del fondo (${tema})`, async ({
    page,
  }, info) => {
    await preparar(page, { tema });
    await page.goto("/#/historial");
    const enlace = page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", {
        name: "Historial",
      });
    await expect(enlace).toHaveAttribute("aria-current", "page");
    const medida = await enlace.evaluate((nodo) => {
      const { boxShadow, backgroundColor } = getComputedStyle(nodo);
      const marca = boxShadow.match(/rgb\([^)]+\)/)[0];
      const luminancia = (color) =>
        color
          .match(/\d+/g)
          .map((canal) => Number(canal) / 255)
          .map((canal) =>
            canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4
          )
          .reduce(
            (suma, canal, i) => suma + canal * [0.2126, 0.7152, 0.0722][i],
            0
          );
      const [claro, oscuro] = [marca, backgroundColor]
        .map(luminancia)
        .sort((a, b) => b - a);
      return {
        marca,
        fondo: backgroundColor,
        ratio: (claro + 0.05) / (oscuro + 0.05),
      };
    });
    await info.attach("contraste-marca", {
      contentType: "application/json",
      body: JSON.stringify(medida),
    });
    expect(medida.ratio, JSON.stringify(medida)).toBeGreaterThanOrEqual(3);
  });

  test(`Mensajes expone carga y error como estados distintos (${tema})`, async ({
    page,
  }, info) => {
    await preparar(page, { tema });
    let fallar;
    await page.route("http://localhost:3000/mensajes**", async (route) => {
      await new Promise((resolver) => {
        fallar = resolver;
      });
      await route.fulfill({ status: 503 });
    });
    await page.goto("/#/mensajes");
    const main = page.getByRole("main");
    const estado = main.locator("#estado-ruta");
    await expect(estado).toHaveText("Cargando Mensajes…");
    await expect(estado).toHaveRole("status");
    await expect(page.locator("#vista-router")).toHaveAttribute(
      "aria-busy",
      "true"
    );
    await info.attach("arbol-carga", {
      contentType: "text/plain",
      body: await main.ariaSnapshot(),
    });
    fallar();
    const error = main.getByRole("region", {
      name: "No se pudo cargar Mensajes",
    });
    await expect(error).toHaveAccessibleDescription(
      /servidor no está disponible/
    );
    await expect(estado).toBeEmpty();
    await expect(page.locator("#vista-router")).not.toHaveAttribute(
      "aria-busy"
    );
    const resultado = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    await info.attach("arbol-error", {
      contentType: "text/plain",
      body: await main.ariaSnapshot(),
    });
    expect(resultado.violations.map(({ id }) => id)).toEqual([]);
  });
}
