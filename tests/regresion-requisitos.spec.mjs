import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const requireCjs = createRequire(import.meta.url);
const jsonServer = requireCjs("json-server");
const protegerRegistros = requireCjs("../borrado-registros.cjs");
const crearAutenticacion = requireCjs("../scripts/autenticacion.cjs");

const privadas = [
  "inicio",
  "historial",
  "medicacion",
  "mensajes",
  "nuevo-registro",
  "perfil",
  "sintomas",
  "evolucion",
  "registro?editar=1",
];

test("El acceso directo sin sesión redirige al login en las rutas privadas", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  const errores = [];
  page.on("pageerror", (error) => errores.push(error.message));
  for (const ruta of privadas) {
    await page.goto(`/#/${ruta}`);
    await expect(page).toHaveURL(/#\/login$/);
    await expect(
      page.getByRole("heading", { name: "Iniciar sesión", exact: true })
    ).toBeVisible();
  }
  expect(errores).toEqual([]);
});

for (const [nombre, valor] of [
  ["JSON corrupto", "{no-es-json"],
  ["sin identificador", JSON.stringify({ nombreUsuario: "Sin id" })],
  [
    "identificador no textual",
    JSON.stringify({ id: 42, nombreUsuario: "Numérico" }),
  ],
]) {
  test(`Una sesión ${nombre} se descarta y no abre rutas privadas`, async ({
    page,
  }) => {
    await preparar(page, { sesion: false });
    await page.addInitScript((texto) => {
      sessionStorage.setItem("usuarioActivo", texto);
    }, valor);
    const errores = [];
    page.on("pageerror", (error) => errores.push(error.message));
    await page.goto("/#/historial");
    await expect(page).toHaveURL(/#\/login$/);
    expect(
      await page.evaluate(() => sessionStorage.getItem("usuarioActivo"))
    ).toBeNull();
    expect(errores).toEqual([]);
  });
}

test("La sesión y los datos persisten tras recargar la página", async ({
  page,
}) => {
  const db = await preparar(page);
  await page.goto("/#/nuevo-registro");
  const libre = new Date();
  libre.setDate(libre.getDate() - 3);
  await page
    .getByLabel("Fecha", { exact: true })
    .fill(libre.toLocaleDateString("sv-SE"));
  await page.getByLabel("Horas de sueño").fill("7");
  await page.getByLabel("Energía (1–10)").fill("6");
  await page.getByLabel("Estrés (1–10)").fill("4");
  await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
  await expect.poll(() => db.entradasDiarias.length).toBe(3);
  await page.reload();
  await expect(page).toHaveURL(/#\/nuevo-registro$/);
  await page.goto("/#/historial");
  await expect(page.locator("#estado-seccion")).toHaveText("3 registros");
});

test("Con sesión activa, login y registro redirigen a Inicio", async ({
  page,
}) => {
  await preparar(page);
  for (const ruta of ["login", "registro"]) {
    await page.goto(`/#/${ruta}`);
    await expect(page).toHaveURL(/#\/inicio$/);
  }
});

test("Historial filtra por rango de fechas, ordena y pagina adelante y atrás", async ({
  page,
}) => {
  const db = await preparar(page);
  const base = db.entradasDiarias[0];
  for (let indice = 0; indice < 10; indice++) {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - (indice + 2));
    db.entradasDiarias.push({
      ...base,
      id: `extra-${indice}`,
      fecha: fecha.toLocaleDateString("sv-SE"),
    });
  }
  await page.goto("/#/historial");
  await expect(page.locator("#estado-seccion")).toHaveText("12 registros");
  const hoy = base.fecha;
  const ayer = db.entradasDiarias[1].fecha;
  await page.getByLabel("Desde").fill(ayer);
  await expect(page.locator("#estado-seccion")).toHaveText("2 registros");
  await page.getByLabel("Hasta").fill(ayer);
  await expect(page.locator("#estado-seccion")).toHaveText("1 registro");
  await page.getByLabel("Hasta").fill(hoy);
  await page.getByLabel("Desde").fill(hoy);
  await expect(page.locator("#estado-seccion")).toHaveText("1 registro");
  await page.getByLabel("Hasta").fill(ayer);
  await expect(page.locator("#estado-seccion")).toContainText(
    "La fecha 'Desde' debe ser anterior o igual a la fecha 'Hasta'."
  );
  await page.getByLabel("Hasta").fill("");
  await page.getByLabel("Desde").fill("");
  await page.getByLabel("Ordenar por fecha").selectOption("asc");
  await expect(page.locator("#estado-seccion")).toHaveText("12 registros");
  await expect(page.locator('[data-entrada-id="extra-9"]')).toBeVisible();
  await page
    .getByRole("button", { name: "Siguiente", exact: true })
    .press("Enter");
  await expect(page.locator("#indicador-pagina-historial")).toHaveText(
    "Página 2 de 2"
  );
  await page.getByRole("button", { name: "Anterior" }).press("Enter");
  await expect(page.locator("#indicador-pagina-historial")).toHaveText(
    "Página 1 de 2"
  );
  await expect(page.getByRole("button", { name: "Anterior" })).toBeDisabled();
});

test("El flujo principal no produce errores de consola ni excepciones", async ({
  page,
}) => {
  await preparar(page);
  const errores = [];
  page.on("console", (mensaje) => {
    if (mensaje.type() === "error") errores.push(mensaje.text());
  });
  page.on("pageerror", (error) => errores.push(error.message));
  page.on("dialog", async (dialogo) => dialogo.accept());
  await page.goto("/#/nuevo-registro");
  const libre = new Date();
  libre.setDate(libre.getDate() - 4);
  await page
    .getByLabel("Fecha", { exact: true })
    .fill(libre.toLocaleDateString("sv-SE"));
  await page.getByLabel("Horas de sueño").fill("7");
  await page.getByLabel("Energía (1–10)").fill("6");
  await page.getByLabel("Estrés (1–10)").fill("4");
  await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
  await page.waitForTimeout(300);
  await page.reload();
  await page.goto("/#/historial");
  await expect(page.locator("#estado-seccion")).toHaveText("3 registros");
  await page.goto("/#/mensajes");
  await page.getByRole("button", { name: /^Borrar mensaje:/ }).press("Enter");
  await expect(page.locator("#estado-seccion")).toHaveText("Mensaje borrado.");
  expect(errores).toEqual([]);
});

test("Una escritura por UI persiste en disco tras reiniciar json-server real", async ({
  page,
}) => {
  const rutaDb = join(mkdtempSync(join(tmpdir(), "syntia-real-")), "db.json");
  const semilla = {
    usuarios: [
      {
        id: "real",
        nombreUsuario: "Prueba Real",
        email: "real@example.test",
        fechaNacimiento: "1990-01-01",
        aceptaCondiciones: true,
      },
    ],
    entradasDiarias: [],
    definicionesSintomas: [],
    aparicionesSintomas: [],
    medicamentos: [],
    tratamientos: [],
    tomasMedicacion: [],
    mensajes: [],
  };
  writeFileSync(rutaDb, JSON.stringify(semilla));
  const arrancar = () =>
    new Promise((resolver, rechazar) => {
      const app = jsonServer.create();
      const api = jsonServer.router(rutaDb);
      app.db = api.db;
      const html = readFileSync("index.html", "utf8").replace(
        "<head>",
        '<head>\n    <meta name="syntia-api" content="/api" />'
      );
      app.get("/", (_req, res) => res.type("html").send(html));
      app.get("/assets/*", (req, res) =>
        res.sendFile(req.params[0], { root: "assets", dotfiles: "deny" })
      );
      const autenticacion = crearAutenticacion(
        () => api.db,
        [{ usuarioId: "real", password: "Ficticio-21" }]
      );
      app.use(
        "/api/auth",
        jsonServer.bodyParser,
        requireCjs("../scripts/error-json.cjs"),
        autenticacion
      );
      app.use(
        "/api",
        jsonServer.bodyParser,
        autenticacion.proteger,
        protegerRegistros,
        api
      );
      const servidor = app.listen(0, "127.0.0.1");
      servidor.once("error", rechazar);
      servidor.once("listening", () => resolver(servidor));
    });
  const cerrar = (servidor) =>
    new Promise((resolver) => {
      servidor.close(() => resolver());
      servidor.closeAllConnections();
    });
  const entrar = async (origen) => {
    await page.goto(`${origen}/#/login`);
    await page.getByLabel("Nombre de usuario").fill("Prueba Real");
    await page.getByLabel("Correo electrónico").fill("real@example.test");
    await page.getByLabel("Contraseña").fill("Ficticio-21");
    await page.getByRole("button", { name: "Iniciar sesión" }).press("Enter");
    await expect(page).toHaveURL(/#\/inicio$/);
  };
  let servidor = await arrancar();
  let origen = `http://127.0.0.1:${servidor.address().port}`;
  await entrar(origen);
  await page.goto(`${origen}/#/nuevo-registro`);
  await page.getByLabel("Horas de sueño").fill("7");
  await page.getByLabel("Energía (1–10)").fill("6");
  await page.getByLabel("Estrés (1–10)").fill("4");
  await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
  await expect
    .poll(() => JSON.parse(readFileSync(rutaDb, "utf8")).entradasDiarias.length)
    .toBe(1);
  await page.reload();
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  await page.getByLabel("Horas de sueño").fill("9");
  await page.getByRole("button", { name: "Guardar cambios" }).press("Enter");
  await expect
    .poll(
      () =>
        JSON.parse(readFileSync(rutaDb, "utf8")).entradasDiarias[0]?.horasSueno
    )
    .toBe(9);
  await cerrar(servidor);
  servidor = await arrancar();
  origen = `http://127.0.0.1:${servidor.address().port}`;
  try {
    const enDisco = JSON.parse(readFileSync(rutaDb, "utf8"));
    expect(enDisco.entradasDiarias).toHaveLength(1);
    expect(enDisco.entradasDiarias[0].horasSueno).toBe(9);
    await entrar(origen);
    await page.goto(`${origen}/#/historial`);
    await expect(page.locator("#estado-seccion")).toHaveText("1 registro");
  } finally {
    await cerrar(servidor);
  }
});

test("Cerrar sesión y recargar no restaura el acceso privado", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/inicio");
  await page.getByRole("button", { name: "Cerrar sesión" }).press("Enter");
  await expect(page).toHaveURL(/#\/login$/);
  await page.reload();
  await page.goto("/#/historial");
  await expect(page).toHaveURL(/#\/login$/);
});
