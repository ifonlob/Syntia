import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

async function perderRespuestaTrasAplicar(page, db, coleccion) {
  let perdido = false;
  await page.route(`http://localhost:3000/${coleccion}**`, async (route) => {
    const peticion = route.request();
    const url = new URL(peticion.url());
    if (
      !perdido &&
      peticion.method() === "POST" &&
      url.pathname === `/${coleccion}`
    ) {
      perdido = true;
      const dato = peticion.postDataJSON();
      db[coleccion].push({ id: crypto.randomUUID(), ...dato });
      return route.abort("failed");
    }
    await route.fallback();
  });
}

test("Contacto: si la respuesta se pierde tras guardar, reintentar no duplica", async ({
  page,
}) => {
  const db = await preparar(page, { sesion: false });
  await perderRespuestaTrasAplicar(page, db, "mensajes");
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Persona recordada");
  await page.getByLabel("Correo electrónico").fill("recordada@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  await page
    .getByRole("textbox", { name: "Mensaje" })
    .fill("Mensaje ficticio aplicado sin respuesta.");
  const enviar = page.getByRole("button", { name: "Enviar mensaje" });
  await enviar.press("Enter");
  await expect(page.locator("#estado-contacto")).toHaveText(
    /no se pudo confirmar/i
  );
  expect(db.mensajes).toHaveLength(2);

  const mensaje = page.getByRole("textbox", { name: "Mensaje" });
  await expect(mensaje).toBeDisabled();
  await expect(mensaje).toHaveValue("Mensaje ficticio aplicado sin respuesta.");
  await expect(page.locator("#estado-contacto")).toHaveText(
    /comprueba el envío/i
  );
  const aplicado = db.mensajes.at(-1);
  const textoOriginal = aplicado.mensaje;
  aplicado.mensaje = "Contenido distinto devuelto con el mismo identificador.";
  await enviar.press("Enter");
  await expect(page.locator("#estado-contacto")).toHaveText(
    /comprueba el envío/i
  );
  await expect(mensaje).toHaveValue(textoOriginal);
  expect(db.mensajes).toHaveLength(2);
  aplicado.mensaje = textoOriginal;

  await enviar.press("Enter");
  await expect(page.locator("#estado-contacto")).toHaveText(
    "Tu mensaje se ha guardado correctamente."
  );
  expect(db.mensajes).toHaveLength(2);
  expect(db.mensajes.at(-1).mensaje).toBe(
    "Mensaje ficticio aplicado sin respuesta."
  );
});

test("Registro: si la respuesta se pierde tras crear, reintentar no duplica la cuenta", async ({
  page,
}) => {
  const db = await preparar(page, { sesion: false });
  await perderRespuestaTrasAplicar(page, db, "usuarios");
  await page.goto("/#/registro");
  await page.getByLabel("Nombre de usuario").fill("nueva-prueba");
  await page.getByLabel("Correo electrónico").fill("alta@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("Ejemplo-42");
  await page.getByLabel("Repetir contraseña").fill("Ejemplo-42");
  await page.getByLabel("Fecha de nacimiento").fill("1990-01-01");
  await page.getByRole("checkbox", { name: /He leído y acepto/ }).check();
  const crearCuenta = page.getByRole("button", { name: "Crear mi cuenta" });
  await crearCuenta.press("Enter");
  await expect(page.locator("#estado-registro")).toHaveText(
    /no se pudo confirmar/i
  );
  expect(db.usuarios).toHaveLength(2);

  await crearCuenta.press("Enter");
  await expect(page.locator("#estado-registro")).toHaveText(
    /cuenta se ha creado correctamente/
  );
  await expect(page).toHaveURL(/#\/inicio$/, { timeout: 7000 });
  expect(db.usuarios).toHaveLength(2);
  expect(
    db.usuarios.filter((u) => u.nombreUsuario === "nueva-prueba")
  ).toHaveLength(1);
});

test("Contacto: una confirmación incoherente no borra el formulario y un rechazo definitivo permite corregirlo", async ({
  page,
}) => {
  const db = await preparar(page, { sesion: false });
  let respuesta = "incoherente";
  await page.route("http://localhost:3000/mensajes", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    if (respuesta === "incoherente") {
      return route.fulfill({
        status: 201,
        json: { ...route.request().postDataJSON(), mensaje: "Otro contenido" },
      });
    }
    if (respuesta === "rechazo") return route.fulfill({ status: 422 });
    await route.fallback();
  });
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Persona ficticia");
  await page.getByLabel("Correo electrónico").fill("consulta@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  const mensaje = page.getByRole("textbox", { name: "Mensaje" });
  const enviar = page.getByRole("button", { name: "Enviar mensaje" });
  const estado = page.locator("#estado-contacto");
  await mensaje.fill("Contenido ficticio que se conserva.");
  await enviar.press("Enter");
  await expect(estado).toHaveText(/no se pudo confirmar/i);
  respuesta = "rechazo";
  await enviar.press("Enter");
  await expect(mensaje).toBeEnabled();
  await expect(mensaje).toHaveValue("Contenido ficticio que se conserva.");
  await expect(estado).toBeFocused();
  expect(db.mensajes).toHaveLength(1);
  respuesta = "normal";
  await mensaje.fill("Contenido ficticio revisado y guardado.");
  await enviar.press("Enter");
  await expect(estado).toHaveText("Tu mensaje se ha guardado correctamente.");
  expect(db.mensajes.at(-1).mensaje).toBe(
    "Contenido ficticio revisado y guardado."
  );
});

test("Medicamento puntual: si la respuesta se pierde tras guardar, reintentar no duplica", async ({
  page,
}) => {
  const db = await preparar(page);
  await perderRespuestaTrasAplicar(page, db, "medicamentos");
  await page.goto("/#/medicacion");
  const grupo = page.getByRole("group", { name: "Nuevo medicamento" });
  await grupo
    .getByLabel("Nombre del medicamento", { exact: true })
    .fill("Medicamento único");
  await grupo.getByLabel("Dosis").fill("1 unidad");
  const guardar = page.getByRole("button", { name: "Guardar medicamento" });
  await guardar.press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "no se pudo confirmar" })
  ).toBeVisible();
  expect(db.medicamentos).toHaveLength(2);

  await guardar.press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "Medicamento guardado correctamente." })
  ).toBeVisible();
  expect(db.medicamentos).toHaveLength(2);
});

test("Tratamiento: si se pierden las dos respuestas, reintentar no duplica medicamento ni tratamiento", async ({
  page,
}) => {
  const db = await preparar(page);
  await perderRespuestaTrasAplicar(page, db, "medicamentos");
  await perderRespuestaTrasAplicar(page, db, "tratamientos");
  await page.goto("/#/medicacion");
  await page
    .getByLabel("Medicamento", { exact: true })
    .selectOption("__nuevo__");
  await page
    .getByLabel("Nombre del medicamento nuevo")
    .fill("Medicamento del tratamiento");
  await page
    .getByRole("group", { name: "Nuevo tratamiento" })
    .getByLabel("Dosis", { exact: true })
    .fill("2 unidades");
  await page.getByLabel("Veces al día").fill("1");
  await page.getByLabel("Hora de la toma 1").fill("09:00");
  const guardar = page.getByRole("button", { name: "Guardar tratamiento" });
  await guardar.press("Enter");
  await expect(page.getByText(/no se pudo confirmar/i)).toBeVisible();
  expect(db.medicamentos).toHaveLength(2);
  expect(db.tratamientos).toHaveLength(1);
  await guardar.press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "no se pudo confirmar" })
  ).toBeVisible();
  expect(db.medicamentos).toHaveLength(2);
  expect(db.tratamientos).toHaveLength(2);

  await guardar.press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "Tratamiento guardado correctamente." })
  ).toBeVisible();
  expect(db.medicamentos).toHaveLength(2);
  expect(db.tratamientos).toHaveLength(2);
});

test("Síntoma: si la respuesta se pierde tras guardar, reintentar no duplica ni lo marca duplicado", async ({
  page,
}) => {
  const db = await preparar(page);
  await perderRespuestaTrasAplicar(page, db, "definicionesSintomas");
  await page.goto("/#/sintomas");
  await page.getByLabel("Categoría").selectOption("general");
  const nombre = page.getByLabel("Nombre", { exact: true });
  await nombre.fill("Tensión única");
  const guardar = page.getByRole("button", { name: "Guardar síntoma" });
  await guardar.press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "no se pudo confirmar" })
  ).toBeVisible();
  expect(db.definicionesSintomas).toHaveLength(2);

  db.definicionesSintomas.push({
    id: "sintoma-registrado-en-otra-pestana",
    nombre: "tensión única",
    categoria: "general",
  });
  await guardar.press("Enter");
  await expect(
    page
      .locator('[aria-live="polite"]')
      .filter({ hasText: "Síntoma guardado correctamente." })
  ).toBeVisible();
  expect(db.definicionesSintomas).toHaveLength(3);
});
