import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const luminancia = (color) =>
  color
    .match(/\d+/g)
    .map((canal) => Number(canal) / 255)
    .map((canal) =>
      canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4
    )
    .reduce((suma, canal, i) => suma + canal * [0.2126, 0.7152, 0.0722][i], 0);

const contraste = (frente, fondo) => {
  const [claro, oscuro] = [frente, fondo].map(luminancia).sort((a, b) => b - a);
  return (claro + 0.05) / (oscuro + 0.05);
};

test("Contacto deja de llamar opcional al teléfono al solicitar una llamada", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.goto("/#/contacto");
  const telefono = page.locator("#telefono-contacto");
  const llamada = page.getByRole("checkbox", { name: /Prefiero/ });
  await expect(telefono).toHaveAccessibleName("Teléfono (opcional)");
  await llamada.check();
  await expect(telefono).toHaveAccessibleName("Teléfono");
  await expect(telefono).toHaveJSProperty("required", true);
  await llamada.uncheck();
  await expect(telefono).toHaveAccessibleName("Teléfono (opcional)");
  await expect(telefono).toHaveJSProperty("required", false);
});

test("Medicación solo requiere la dosis cuando puede introducirse", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/medicacion");
  const medicamento = page.getByLabel("Medicamento", { exact: true });
  const dosis = page.locator("#tratamiento-dosis");
  await medicamento.selectOption("m1");
  await expect(dosis).toHaveJSProperty("readOnly", true);
  await expect(dosis).toHaveJSProperty("required", false);
  await medicamento.selectOption({ label: "Crear un medicamento nuevo…" });
  await expect(dosis).toHaveJSProperty("readOnly", false);
  await expect(dosis).toHaveJSProperty("required", true);
});

test("El detalle de Historial conserva el diálogo sin una cabecera de página interna", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/historial");
  await page
    .getByRole("button", { name: /^Ver detalles/ })
    .first()
    .press("Enter");
  const dialogo = page.getByRole("dialog", { name: "Detalles del registro" });
  await expect(
    dialogo.getByRole("button", { name: "Cerrar detalles" })
  ).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  const { root } = await cdp.send("DOM.getDocument");
  const { nodeId } = await cdp.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector: ".dialogo-detalles__cabecera",
  });
  const {
    nodes: [cabecera],
  } = await cdp.send("Accessibility.getPartialAXTree", { nodeId });
  expect(cabecera.role.value).not.toBe("banner");
});

test("Evolución no ofrece consultar la tabla cuando falla la carga de datos", async ({
  page,
}, info) => {
  await preparar(page, { falla: (url) => url.pathname === "/entradasDiarias" });
  let cargasChart = 0;
  await page.route("**/assets/vendor/chart.js/chart.umd.min.js", (route) => {
    cargasChart++;
    return route.abort();
  });
  await page.goto("/#/evolucion");
  const reintentar = page.getByRole("button", {
    name: "Volver a cargar los datos",
  });
  await expect(reintentar).toBeVisible();
  await expect(page.locator(".evolucion__tabla tbody tr")).toHaveCount(0);
  await expect(page.locator(".evolucion__reintentar")).toBeHidden();
  await expect(page.locator(".evolucion__estado-grafica")).toBeEmpty();
  expect(cargasChart).toBe(0);
  const { borde, fondo } = await reintentar.evaluate((nodo) => ({
    borde: getComputedStyle(nodo).borderTopColor,
    fondo: getComputedStyle(document.body).backgroundColor,
  }));
  const ratio = contraste(borde, fondo);
  await info.attach("contraste-reintentar-datos", {
    contentType: "application/json",
    body: JSON.stringify({ borde, fondo, ratio }),
  });
  expect(ratio).toBeGreaterThanOrEqual(3);
});

test("Registro asocia y anuncia el error al desmarcar las condiciones", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.goto("/#/registro");
  const condiciones = page.getByRole("checkbox", { name: /He leído y acepto/ });
  await condiciones.press("Space");
  await condiciones.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(condiciones).toBeFocused();
  await page.keyboard.press("Space");
  await expect(condiciones).toHaveAttribute("aria-invalid", "true");
  await expect(condiciones).toHaveAccessibleDescription(/acepta/i);
  await expect(page.locator("#error-condiciones")).toHaveAttribute(
    "aria-live",
    "polite"
  );
});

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
    const { marca, fondo } = await enlace.evaluate((nodo) => {
      const { boxShadow, backgroundColor } = getComputedStyle(nodo);
      const marca = boxShadow.match(/rgb\([^)]+\)/)[0];
      return { marca, fondo: backgroundColor };
    });
    const medida = { marca, fondo, ratio: contraste(marca, fondo) };
    await info.attach("contraste-marca", {
      contentType: "application/json",
      body: JSON.stringify(medida),
    });
    expect(medida.ratio, JSON.stringify(medida)).toBeGreaterThanOrEqual(3);
  });

  test(`La ayuda del buscador tiene contraste de texto normal (${tema})`, async ({
    page,
  }, info) => {
    await preparar(page, { tema });
    await page.goto("/#/historial");
    const buscador = page.getByRole("searchbox", { name: "Buscar registros" });
    for (const [estado, activar] of [
      ["reposo", () => {}],
      ["hover", () => buscador.hover()],
      ["foco", () => buscador.focus()],
    ]) {
      await activar();
      const { texto, fondo } = await buscador.evaluate((nodo) => ({
        texto: getComputedStyle(nodo, "::placeholder").color,
        fondo: getComputedStyle(nodo).backgroundColor,
      }));
      const medida = { estado, texto, fondo, ratio: contraste(texto, fondo) };
      await info.attach("contraste-placeholder", {
        contentType: "application/json",
        body: JSON.stringify(medida),
      });
      expect(medida.ratio, JSON.stringify(medida)).toBeGreaterThanOrEqual(4.5);
    }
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
