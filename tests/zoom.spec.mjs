import { chromium, expect, test } from "@playwright/test";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preparar } from "./datos.mjs";

test("Foco real con Tab y Mayús+Tab al 200 % y 400 %", async ({
  baseURL,
}, info) => {
  test.setTimeout(120_000);
  const directorio = await mkdtemp(join(tmpdir(), "syntia-zoom-"));
  const extension = join(directorio, "extension");
  await mkdir(extension);
  // El zoom de la pestaña modifica el viewport CSS; no es una simulación DPR.
  await writeFile(
    join(extension, "manifest.json"),
    JSON.stringify({
      manifest_version: 3,
      name: "Prueba de zoom Syntia",
      version: "1.0",
      permissions: ["tabs"],
      background: { service_worker: "zoom.js" },
    })
  );
  await writeFile(
    join(extension, "zoom.js"),
    "chrome.runtime.onInstalled.addListener(() => {});"
  );
  let contexto;
  const resultados = [];
  try {
    contexto = await chromium.launchPersistentContext(
      join(directorio, "perfil"),
      {
        channel: "chromium",
        viewport: null,
        deviceScaleFactor: undefined,
        baseURL,
        reducedMotion: "reduce",
        args: [
          `--disable-extensions-except=${extension}`,
          `--load-extension=${extension}`,
          "--window-size=1280,900",
        ],
      }
    );
    const pagina = contexto.pages()[0];
    const extensionZoom =
      contexto.serviceWorkers()[0] ??
      (await contexto.waitForEvent("serviceworker"));
    await preparar(pagina, { tema: "dark" });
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
    const escenarios = [
      { tema: "dark", zoom: 2 },
      { tema: "dark", zoom: 4 },
      { tema: "light", zoom: 2 },
      { tema: "light", zoom: 4 },
    ];
    for (const [indice, { tema, zoom }] of escenarios.entries()) {
      await pagina.emulateMedia({ colorScheme: tema });
      for (const ruta of rutas) {
        await pagina.goto(`/#/${ruta}`);
        if (ruta === "login") {
          await pagina.evaluate(() =>
            sessionStorage.removeItem("usuarioActivo")
          );
          await pagina.reload();
        }
        await expect(pagina.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(pagina.locator("#estado-ruta")).toBeEmpty();
        const zoomReal = await extensionZoom.evaluate(async (factor) => {
          const [tab] = await globalThis.chrome.tabs.query({ active: true });
          await globalThis.chrome.tabs.setZoom(tab.id, factor);
          return globalThis.chrome.tabs.getZoom(tab.id);
        }, zoom);
        expect(zoomReal).toBeCloseTo(zoom);
        const anchoCSS = await pagina.evaluate(() => innerWidth);
        expect(anchoCSS).toBe(1280 / zoom);
        const medir = () =>
          pagina.evaluate(() => {
            const nodo = document.activeElement;
            if (nodo === document.body) return null;
            const rect = nodo.getBoundingClientRect();
            const estilo = getComputedStyle(nodo);
            const x = Math.max(0, rect.left);
            const y = Math.max(0, rect.top);
            const derecha = Math.min(innerWidth, rect.right);
            const abajo = Math.min(innerHeight, rect.bottom);
            const centro = document.elementFromPoint(
              (x + derecha) / 2,
              (y + abajo) / 2
            );
            return {
              objetivo:
                nodo.id ||
                nodo.getAttribute("href") ||
                nodo.textContent.trim().slice(0, 60) ||
                nodo.tagName,
              visible:
                derecha > x &&
                abajo > y &&
                (nodo.contains(centro) || centro?.contains(nodo)),
              indicador:
                estilo.outlineStyle !== "none" &&
                parseFloat(estilo.outlineWidth) > 0,
            };
          });
        // La SPA mueve el foco al título al cambiar de hash. Se vuelve al
        // primer control y se recorre el resto mediante teclas reales.
        await pagina.keyboard.press("Tab");
        await pagina
          .getByRole("link", { name: "Saltar al contenido principal" })
          .focus();
        const recorrido = [await medir()];
        for (let paso = 0; paso < 80; paso++) {
          await pagina.keyboard.press("Tab");
          const foco = await medir();
          if (!foco) break;
          recorrido.push(foco);
        }
        expect(recorrido.length, `${ruta}, ${zoom}×`).toBeGreaterThan(2);
        expect(recorrido.length, `posible trampa en ${ruta}`).toBeLessThan(80);
        expect
          .soft(
            recorrido.filter(
              ({ visible, indicador }) => !visible || !indicador
            ),
            `${ruta}, ${zoom}×, ${tema}`
          )
          .toEqual([]);
        await pagina.keyboard.press("Shift+Tab");
        const retroceso = await medir();
        expect
          .soft(retroceso, `${ruta}, ${zoom}× al retroceder`)
          .toMatchObject({
            objetivo: recorrido.at(-1).objetivo,
            visible: true,
            indicador: true,
          });
        resultados.push({ ruta, zoom, tema, anchoCSS, recorrido, retroceso });
      }
      if (indice < escenarios.length - 1) {
        await pagina.goto("/#/login");
        await pagina.getByLabel("Nombre de usuario").fill("prueba");
        await pagina
          .getByLabel("Correo electrónico")
          .fill("prueba@example.test");
        await pagina.getByRole("button", { name: "Iniciar sesión" }).click();
        await expect(pagina).toHaveURL(/#\/inicio$/);
      }
    }
  } finally {
    await contexto?.close();
    await rm(directorio, { recursive: true, force: true });
    await info.attach("foco-con-zoom-nativo", {
      contentType: "application/json",
      body: JSON.stringify(resultados),
    });
  }
});
