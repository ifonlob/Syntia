import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const privadas = [
  "inicio",
  "historial",
  "medicacion",
  "mensajes",
  "nuevo-registro",
  "perfil",
  "sintomas",
  "evolucion",
];
const otros = [
  "contacto",
  "ruta-inexistente",
  "registro?editar=1",
  "login",
  "registro",
];
const criterios = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22a",
  "wcag22aa",
  "best-practice",
];

const auditar = async (page, info) => {
  const { violations, incomplete, testEngine } = await new AxeBuilder({ page })
    .withTags(criterios)
    .analyze();
  const resumir = (resultados) =>
    resultados.map(({ id, nodes }) => ({
      id,
      nodos: nodes.map(({ target }) => target),
    }));
  await info.attach("axe", {
    contentType: "application/json",
    body: JSON.stringify({
      version: testEngine.version,
      infracciones: resumir(violations),
      revisar: resumir(incomplete),
    }),
  });
  expect.soft(resumir(violations)).toEqual([]);
};

for (const tema of ["light", "dark"]) {
  for (const ruta of [...privadas, ...otros]) {
    for (const vacio of privadas.includes(ruta) ? [false, true] : [false]) {
      test(`${tema} / ${ruta} / ${vacio ? "sin datos" : "habitual"}`, async ({
        page,
      }, info) => {
        const errores = [];
        page.on("pageerror", (error) => errores.push(error.message));
        page.on("console", (mensaje) => {
          if (mensaje.type() === "error") errores.push(mensaje.text());
        });
        await preparar(page, {
          tema,
          vacio,
          sesion: !["login", "registro"].includes(ruta),
        });
        await page.goto(`/#/${ruta}`);
        const estadoRuta = page.locator("#estado-ruta");
        if (await estadoRuta.count()) await expect(estadoRuta).toBeEmpty();
        await expect(page.getByText("Cargando…", { exact: true })).toHaveCount(
          0
        );
        if (ruta === "evolucion") {
          await expect(page.locator(".evolucion__estado-datos")).not.toHaveText(
            /Cargando/
          );
        }
        await page.evaluate(() => document.fonts.ready.then(() => null));
        await expect
          .soft(page.getByRole("heading", { level: 1 }))
          .toHaveCount(1, { timeout: 500 });
        await auditar(page, info);
        if (
          !vacio &&
          ["inicio", "historial", "evolucion", "contacto"].includes(ruta)
        ) {
          await info.attach("arbol-accesibilidad", {
            contentType: "text/plain",
            body: await page.getByRole("main").ariaSnapshot(),
          });
          await info.attach("captura", {
            contentType: "image/png",
            body: await page.screenshot({ animations: "disabled" }),
          });
        }
        const estructura = await page.evaluate(() => {
          const ids = [...document.querySelectorAll("[id]")].map(
            (nodo) => nodo.id
          );
          const duplicados = ids.filter((id, i) => ids.indexOf(id) !== i);
          const huerfanos = [
            ...document.querySelectorAll(
              "[aria-labelledby], [aria-describedby], label[for]"
            ),
          ].flatMap((nodo) =>
            ["aria-labelledby", "aria-describedby", "for"]
              .flatMap((atributo) =>
                (nodo.getAttribute(atributo) ?? "").split(/\s+/)
              )
              .filter((id) => id && !document.getElementById(id))
          );
          const niveles = [
            ...document.querySelectorAll("h1, h2, h3, h4, h5, h6"),
          ]
            .filter((nodo) => nodo.getClientRects().length)
            .map((nodo) => Number(nodo.tagName.at(-1)));
          return {
            duplicados,
            huerfanos,
            saltos: niveles.filter(
              (nivel, i) => i > 0 && nivel > niveles[i - 1] + 1
            ),
          };
        });
        expect(estructura).toEqual({
          duplicados: [],
          huerfanos: [],
          saltos: [],
        });
        expect(errores).toEqual([]);
      });
    }
  }
}
