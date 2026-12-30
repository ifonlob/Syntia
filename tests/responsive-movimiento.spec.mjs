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

const orientaciones = [
  ["320 px vertical", { width: 320, height: 640 }],
  ["667 px horizontal", { width: 667, height: 375 }],
  ["768 px tablet", { width: 768, height: 1024 }],
  ["1024 px escritorio", { width: 1024, height: 768 }],
];

for (const [nombre, viewport] of orientaciones) {
  test(`Sin desplazamiento de página en ${nombre}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await preparar(page, { tema: "dark" });
    for (const ruta of rutas) {
      if (["login", "registro"].includes(ruta)) {
        await page.evaluate(() => sessionStorage.removeItem("usuarioActivo"));
      }
      await page.goto(`/#/${ruta}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("#estado-ruta")).toBeEmpty();
      const medicion = await page.evaluate(() => {
        const visible = (nodo) => nodo.getClientRects().length > 0;
        const fuera = [
          ...document.querySelectorAll(
            "a[href], button, input, select, textarea"
          ),
        ]
          .filter(visible)
          .filter((nodo) => !nodo.classList.contains("utilidad-saltar"))
          .map((nodo) => {
            const rect = nodo.getBoundingClientRect();
            return {
              nombre:
                nodo.getAttribute("aria-label") ||
                nodo.textContent.trim().slice(0, 40),
              izquierda: rect.left,
              derecha: rect.right,
            };
          })
          .filter(
            ({ izquierda, derecha }) =>
              derecha < -1 || izquierda > innerWidth + 1
          );
        return {
          desborde: document.documentElement.scrollWidth - innerWidth,
          fuera,
        };
      });
      expect.soft(medicion.desborde, ruta).toBeLessThanOrEqual(1);
      expect.soft(medicion.fuera, ruta).toEqual([]);
    }
  });
}

test("Los objetivos alcanzan 24 × 24 px a 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await preparar(page);
  for (const ruta of rutas) {
    if (["login", "registro"].includes(ruta)) {
      await page.evaluate(() => sessionStorage.removeItem("usuarioActivo"));
    }
    await page.goto(`/#/${ruta}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const pequenos = await page.evaluate(() => {
      const area = (nodo) => {
        const { width, height } = nodo.getBoundingClientRect();
        return width >= 24 && height >= 24;
      };
      return [
        ...document.querySelectorAll(
          "a[href], button, input, select, textarea"
        ),
      ]
        .filter((nodo) => nodo.getClientRects().length && !nodo.disabled)
        .filter((nodo) => !nodo.classList.contains("utilidad-saltar"))
        .filter((nodo) => {
          if (area(nodo)) return false;
          if (!["checkbox", "radio"].includes(nodo.type)) return true;
          return ![...nodo.labels].some(area);
        })
        .map(
          (nodo) =>
            nodo.id ||
            nodo.getAttribute("aria-label") ||
            nodo.textContent.trim()
        );
    });
    expect.soft(pequenos, ruta).toEqual([]);
  }
});

test("La tabla de Evolución se desplaza en su región a 320 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await preparar(page);
  await page.goto("/#/evolucion");
  const region = page.getByRole("region", {
    name: "Desplazamiento horizontal de la tabla",
  });
  await expect(region).toBeVisible();
  await expect(region).toHaveAttribute("tabindex", "0");
  const medicion = await region.evaluate((nodo) => ({
    desbordePagina: document.documentElement.scrollWidth - innerWidth,
    desbordeRegion: nodo.scrollWidth - nodo.clientWidth,
  }));
  expect(medicion.desbordePagina).toBeLessThanOrEqual(1);
  expect(medicion.desbordeRegion).toBeGreaterThan(0);
});

for (const viewport of [
  { width: 320, height: 640 },
  { width: 667, height: 375 },
]) {
  test(`El diálogo cabe en el viewport ${viewport.width} × ${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await preparar(page);
    await page.goto("/#/historial");
    await page
      .getByRole("button", { name: /^Ver detalles/ })
      .first()
      .press("Enter");
    const dialogo = page.getByRole("dialog", { name: "Detalles del registro" });
    await expect(dialogo).toBeVisible();
    const rect = await dialogo.evaluate((nodo) => {
      const r = nodo.getBoundingClientRect();
      return {
        izquierda: r.left,
        arriba: r.top,
        derecha: r.right,
        abajo: r.bottom,
      };
    });
    expect(rect.izquierda).toBeGreaterThanOrEqual(0);
    expect(rect.arriba).toBeGreaterThanOrEqual(0);
    expect(rect.derecha).toBeLessThanOrEqual(viewport.width);
    expect(rect.abajo).toBeLessThanOrEqual(viewport.height);
    const cerrar = dialogo.getByRole("button", { name: "Cerrar detalles" });
    await expect(cerrar).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(cerrar).toBeFocused();
    await cerrar.press("Enter");
    await expect(dialogo).toBeHidden();
  });
}

test("Con movimiento reducido no hay transiciones, animaciones ni desplazamientos al hover", async ({
  page,
}, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await preparar(page);
  await page.goto("/#/inicio");
  await page.evaluate(() => document.fonts.ready);
  const sinMovimiento = await page.evaluate(() => {
    const conDuracion = [...document.querySelectorAll("*")]
      .filter((nodo) => nodo.getClientRects().length)
      .filter((nodo) => {
        const estilo = getComputedStyle(nodo);
        return (
          estilo.animationName !== "none" ||
          estilo.transitionDuration
            .split(",")
            .some((valor) => parseFloat(valor) > 0)
        );
      })
      .map((nodo) => nodo.className?.toString().slice(0, 60));
    return {
      desplazamiento: getComputedStyle(document.documentElement).scrollBehavior,
      conDuracion,
    };
  });
  await info.attach("movimiento-reducido", {
    contentType: "application/json",
    body: JSON.stringify(sinMovimiento),
  });
  expect(sinMovimiento.desplazamiento).toBe("auto");
  expect(sinMovimiento.conDuracion).toEqual([]);

  const enlace = page.locator(".navegacion__enlace--actual");
  await enlace.hover();
  await expect(enlace).toHaveCSS("transform", "none");
  const barra = page.locator(".actividad-semanal__barra--registrada").first();
  await barra.hover();
  await expect(barra).toHaveCSS("transform", "none");
  const boton = page.locator(".bienvenida__accion");
  await boton.hover();
  await expect(boton).toHaveCSS("transform", "none");
});

for (const viewport of [
  { width: 320, height: 640 },
  { width: 667, height: 375 },
]) {
  test(`El cierre del diálogo permanece visible al desplazar su contenido (${viewport.width} px)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await preparar(page);
    await page.goto("/#/historial");
    await page
      .getByRole("button", { name: /^Ver detalles/ })
      .first()
      .press("Enter");
    const dialogo = page.getByRole("dialog", { name: "Detalles del registro" });
    const contenido = dialogo.getByRole("region", {
      name: "Contenido del registro",
    });
    await contenido.focus();
    await contenido.evaluate((nodo) => {
      nodo.scrollTop = nodo.scrollHeight;
    });
    const cerrar = dialogo.getByRole("button", { name: "Cerrar detalles" });
    const rect = await cerrar.evaluate((nodo) => {
      const r = nodo.getBoundingClientRect();
      return { arriba: r.top, abajo: r.bottom };
    });
    expect(rect.arriba).toBeGreaterThanOrEqual(0);
    expect(rect.abajo).toBeLessThanOrEqual(viewport.height);
    const rectContenido = await contenido.evaluate((nodo) => {
      const r = nodo.getBoundingClientRect();
      const d = nodo.closest("dialog").getBoundingClientRect();
      return {
        arriba: r.top,
        abajo: r.bottom,
        arribaDialogo: d.top,
        abajoDialogo: d.bottom,
      };
    });
    expect(rectContenido.arriba).toBeGreaterThanOrEqual(
      rectContenido.arribaDialogo - 1
    );
    expect(rectContenido.abajo).toBeLessThanOrEqual(
      rectContenido.abajoDialogo + 1
    );
  });
}

test("Al enfocar un campo al final conserva espacio para su contorno", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await preparar(page);
  await page.goto("/#/nuevo-registro");
  const fecha = page.locator("#entrada-fecha");
  for (let paso = 0; paso < 30; paso++) {
    await page.keyboard.press("Tab");
    if (await fecha.evaluate((nodo) => document.activeElement === nodo)) break;
  }
  await expect(fecha).toBeFocused();
  await expect
    .poll(
      async () => fecha.evaluate((nodo) => nodo.getBoundingClientRect().bottom),
      { timeout: 8000 }
    )
    .toBeLessThanOrEqual(768 - 6);
  const medida = await fecha.evaluate((nodo) => {
    const r = nodo.getBoundingClientRect();
    return {
      abajo: r.bottom,
      margen: getComputedStyle(nodo).scrollMarginBottom,
      altoViewport: innerHeight,
    };
  });
  expect(parseFloat(medida.margen)).toBeGreaterThan(0);
  expect(medida.abajo).toBeLessThanOrEqual(medida.altoViewport - 6);
});

test("El foco no queda oculto al tabular en horizontal estrecho", async ({
  page,
}) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await preparar(page);
  await page.goto("/#/historial");
  const buscar = page.getByRole("searchbox", { name: "Buscar registros" });
  await buscar.focus();
  for (let paso = 0; paso < 6; paso++) {
    const rect = await buscar.evaluate((nodo) => {
      const r = nodo.getBoundingClientRect();
      return { arriba: r.top, abajo: r.bottom };
    });
    expect(rect.abajo).toBeGreaterThan(0);
    expect(rect.arriba).toBeLessThan(375);
    await page.keyboard.press("Tab");
    await buscar.focus();
    break;
  }
});
