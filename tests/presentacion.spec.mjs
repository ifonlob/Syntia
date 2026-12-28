import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const rutas = [
  "inicio",
  "historial",
  "medicacion",
  "mensajes",
  "nuevo-registro",
  "perfil",
  "sintomas",
  "evolucion",
  "contacto",
  "ruta-inexistente",
  "registro?editar=1",
  "login",
  "registro",
];

const rgb = (color) => {
  if (color.startsWith("#")) {
    return color
      .slice(1)
      .match(/../g)
      .map((parte) => Number.parseInt(parte, 16));
  }
  return color.match(/[\d.]+/g).map(Number);
};
const lineal = (canal) => {
  const c = canal / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminancia = (color) => {
  const [rojo, verde, azul] = rgb(color).map(lineal);
  return 0.2126 * rojo + 0.7152 * verde + 0.0722 * azul;
};
const contraste = (frente, fondo) => {
  const [claro, oscuro] = [luminancia(frente), luminancia(fondo)].sort(
    (a, b) => b - a
  );
  return (claro + 0.05) / (oscuro + 0.05);
};

for (const tema of ["light", "dark"]) {
  test(`Contraste independiente de texto, bordes, gráfica y foco (${tema})`, async ({
    page,
  }, info) => {
    await preparar(page, { tema });
    await page.goto("/#/inicio");
    const enlace = page.getByRole("link", { name: "Ayuda y contacto" });
    await enlace.focus();
    const muestras = await enlace.evaluate((nodo) => {
      const estilo = getComputedStyle(nodo);
      const panel = getComputedStyle(nodo.closest(".barra-lateral__pie"));
      const barra = getComputedStyle(nodo.closest(".barra-lateral"));
      return {
        texto: estilo.color,
        foco: estilo.outlineColor,
        panel: panel.backgroundColor,
        barra: barra.backgroundColor,
      };
    });
    const [r, g, b, alfa] = rgb(muestras.panel);
    const compuesto = `rgb(${rgb(muestras.barra)
      .map((base, i) => base * (1 - alfa) + [r, g, b][i] * alfa)
      .join(", ")})`;
    const medidas = [];
    const medir = (nombre, frente, fondo, minimo) => {
      const ratio = contraste(frente, fondo);
      medidas.push({ nombre, frente, fondo, ratio });
      expect.soft(ratio, nombre).toBeGreaterThanOrEqual(minimo);
    };
    medir("Contacto", muestras.texto, compuesto, 4.5);
    medir("Foco de Contacto", muestras.foco, compuesto, 3);

    await page.goto("/#/evolucion");
    const colores = await page
      .locator(".evolucion__grafica")
      .evaluate((grafica) => {
        const estilo = getComputedStyle(grafica);
        const token = (nombre) => estilo.getPropertyValue(nombre).trim();
        return {
          fondo: estilo.backgroundColor,
          texto: token("--text-secondary"),
          series: ["intensidad", "estres", "energia", "sueno"].map((serie) =>
            token(`--evolucion-serie-${serie}`)
          ),
        };
      });
    medir("Etiquetas de la gráfica", colores.texto, colores.fondo, 4.5);
    colores.series.forEach((color, i) =>
      medir(`Serie ${i + 1}`, color, colores.fondo, 3)
    );

    await page.goto("/#/contacto");
    const correo = page.getByRole("textbox", { name: "Correo electrónico" });
    await correo.focus();
    const campo = await correo.evaluate((nodo) => {
      const estilo = getComputedStyle(nodo);
      return {
        texto: estilo.color,
        borde: estilo.borderTopColor,
        foco: estilo.outlineColor,
        fondo: estilo.backgroundColor,
        fondoTarjeta: getComputedStyle(nodo.closest(".contacto__tarjeta"))
          .backgroundColor,
      };
    });
    medir("Texto del campo", campo.texto, campo.fondo, 4.5);
    medir("Borde del campo enfocado", campo.borde, campo.fondo, 3);
    medir(
      "Foco del campo contra la tarjeta",
      campo.foco,
      campo.fondoTarjeta,
      3
    );
    await info.attach("contrastes", {
      contentType: "application/json",
      body: JSON.stringify(medidas),
    });
  });
}

for (const ancho of [320, 375, 640, 768, 1024, 1440]) {
  test(`Reflow y espaciado de texto a ${ancho}px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 });
    await preparar(page);
    for (const ruta of rutas) {
      if (["login", "registro"].includes(ruta)) {
        await page.evaluate(() => sessionStorage.removeItem("usuarioActivo"));
      }
      await page.goto(`/#/${ruta}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.addStyleTag({
        content: `
        * { line-height: 1.5 !important; letter-spacing: 0.12em !important;
          word-spacing: 0.16em !important; }
        p { margin-block-end: 2em !important; }
      `,
      });
      const desborde = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect
        .soft(desborde, `${ruta}: desplazamiento horizontal de toda la página`)
        .toBeLessThanOrEqual(1);
    }
  });
}

test("Colores forzados y movimiento reducido mantienen navegación y foco", async ({
  page,
}) => {
  await preparar(page);
  await page.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  await page.goto("/#/inicio");
  await page.keyboard.press("Tab");
  const salto = page.getByRole("link", {
    name: "Saltar al contenido principal",
  });
  await expect(salto).toBeFocused();
  await expect(salto).toHaveCSS("outline-style", "solid");
  await expect(salto).toHaveCSS("transition-duration", "0s");
  const historico = page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Historial" });
  await historico.press("Enter");
  await expect(historico).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("Los controles visibles alcanzan 24 × 24 px a 375 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await preparar(page);
  for (const ruta of rutas) {
    if (["login", "registro"].includes(ruta)) {
      await page.evaluate(() => sessionStorage.removeItem("usuarioActivo"));
    }
    await page.goto(`/#/${ruta}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("#estado-ruta")).toBeEmpty();
    const objetivosPequenos = await page.evaluate(() => {
      const tieneArea = (nodo) => {
        const { width, height } = nodo.getBoundingClientRect();
        return width >= 24 && height >= 24;
      };
      return [
        ...document.querySelectorAll(
          "a[href], button, input, select, textarea"
        ),
      ]
        .filter((nodo) => nodo.getClientRects().length && !nodo.disabled)
        .filter((nodo) => {
          if (tieneArea(nodo)) return false;
          if (!["checkbox", "radio"].includes(nodo.type)) return true;
          return !Array.from(nodo.labels).some(tieneArea);
        })
        .map((nodo) => nodo.id || nodo.textContent.trim() || nodo.outerHTML);
    });
    expect.soft(objetivosPequenos, ruta).toEqual([]);
  }
});
