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
  const canales = color.match(/[\d.]+/g).map(Number);
  return color.startsWith("color(srgb ")
    ? canales.map((valor, i) => (i < 3 ? valor * 255 : valor))
    : canales;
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

// Aplica los colores de fondo de fuera hacia dentro, incluyendo las paradas
// de los degradados reales. Se prueba el peor par aunque el texto no se solape
// con esa parada a la anchura del caso.
const medirSuperficies = async (nodo, propiedad) => {
  const { frente, capas } = await nodo.evaluate((elemento, propiedad) => {
    const capas = [];
    for (let actual = elemento; actual; actual = actual.parentElement) {
      const { backgroundColor, backgroundImage } = getComputedStyle(actual);
      capas.unshift([
        [backgroundColor],
        backgroundImage.match(/rgba?\([^)]+\)/g) ?? [],
      ]);
    }
    return { frente: getComputedStyle(elemento)[propiedad], capas };
  }, propiedad);
  const mezclar = (arriba, abajo) => {
    const [r, g, b, alfa = 1] = rgb(arriba);
    return `rgb(${rgb(abajo)
      .map((canal, i) => canal * (1 - alfa) + [r, g, b][i] * alfa)
      .join(", ")})`;
  };
  let fondos = ["rgb(255, 255, 255)"];
  for (const grupos of capas) {
    for (const paradas of grupos) {
      if (paradas.length) {
        fondos = [
          ...new Set(
            paradas.flatMap((color) =>
              fondos.map((fondo) => mezclar(color, fondo))
            )
          ),
        ];
      }
    }
  }
  return {
    frente,
    fondos,
    ratio: Math.min(...fondos.map((fondo) => contraste(frente, fondo))),
  };
};

for (const tema of ["light", "dark"]) {
  test(`Degradados y estados interactivos (${tema})`, async ({
    page,
  }, info) => {
    await preparar(page, { tema });
    const medidas = [];
    const verificar = async (
      selector,
      propiedad = "color",
      minimo = 4.5,
      estado = "reposo"
    ) => {
      const nodo = page.locator(selector).first();
      await expect(nodo).toBeVisible();
      const medida = await medirSuperficies(nodo, propiedad);
      medidas.push({ selector, propiedad, estado, minimo, ...medida });
      expect
        .soft(medida.ratio, `${selector} ${estado} ${propiedad}`)
        .toBeGreaterThanOrEqual(minimo);
    };
    for (const [ruta, muestras] of [
      [
        "inicio",
        [
          ".tarjeta-entrada__fecha",
          ".tarjeta-entrada__encabezado > .texto-ceja",
          ".tarjeta-entrada__encabezado > h2",
          ".tarjeta-entrada__pie",
          ".metricas-ultimo__termino",
          ".metricas-ultimo__valor",
          ".tarjeta-apoyo > .texto-ceja",
          ".tarjeta-apoyo__titulo",
          ".tarjeta-apoyo__texto",
          ".tarjeta-apoyo__firma",
        ],
      ],
      [
        "perfil",
        [".tarjeta-perfil__titulo", ".tarjeta-perfil__boton--eliminar"],
      ],
      [
        "contacto",
        [
          "#fecha-actual",
          ".sesion-cabecera__cerrar",
          ".contacto__marca-nombre",
          ".contacto__marca-descriptor",
          ".contacto__enlaces .enlace-texto",
          "#titulo-contacto",
          "#titulo-contacto > span",
          ".contacto__descripcion",
          ".contacto__pie > p",
          ".contacto__pie > span",
        ],
      ],
    ]) {
      await page.goto(`/#/${ruta}`);
      for (const selector of muestras) await verificar(selector);
    }
    const selectorCampo = "#correo-contacto";
    const campo = page.locator(selectorCampo);
    await verificar(selectorCampo, "borderTopColor", 3);
    await campo.hover();
    await verificar(selectorCampo, "borderTopColor", 3, "hover");
    await campo.focus();
    await verificar(selectorCampo, "outlineColor", 3, "focus-visible");
    await campo.fill("correo-incorrecto");
    await campo.press("Tab");
    await expect(campo).toHaveAttribute("aria-invalid", "true");
    await verificar(selectorCampo, "borderTopColor", 3, "inválido");
    await verificar("#error-correo-contacto", "color", 4.5, "inválido");

    await page.goto("/#/inicio");
    const selectorAccion = ".bienvenida__accion";
    await verificar(selectorAccion);
    await page.locator(selectorAccion).hover();
    await verificar(selectorAccion, "color", 4.5, "hover");
    await page.mouse.down();
    await verificar(selectorAccion, "color", 4.5, "active");
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await verificar(
      ".navegacion__enlace--actual .navegacion__icono",
      "color",
      3
    );

    await page.evaluate(() => sessionStorage.removeItem("usuarioActivo"));
    for (const [ruta, prefijo] of [
      ["login", "login"],
      ["registro", "registro"],
    ]) {
      await page.goto(`/#/${ruta}`);
      for (const sufijo of [
        "marca-nombre",
        "marca-descriptor",
        "titulo",
        "titulo > span:not(.utilidad-oculta)",
        "descripcion",
        "pie > p",
        "pie > span",
      ]) {
        await verificar(`.${prefijo}__${sufijo}`);
      }
    }
    await info.attach("contraste-degradados-estados", {
      contentType: "application/json",
      body: JSON.stringify(medidas),
    });
  });
}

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
