import { once } from "node:events";
import { expect, test } from "@playwright/test";
import jsonServer from "json-server";
import middlewareRegistros from "../borrado-registros.cjs";
import { preparar } from "./datos.mjs";

function prepararConfirmaciones(page) {
  const cola = [];
  const mensajes = [];
  page.on("dialog", async (dialogo) => {
    mensajes.push(dialogo.message());
    if (cola.shift()) await dialogo.accept();
    else await dialogo.dismiss();
  });
  return {
    mensajes,
    responder: (...respuestas) => cola.push(...respuestas),
  };
}

const desplazamiento = (dias) => {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return fecha.toLocaleDateString("sv-SE");
};

test("Perfil: edición precargada, fallo con reintento y alta sin contraseña", async ({
  page,
}) => {
  let fallarPatch = true;
  const db = await preparar(page, {
    falla: (url, peticion) =>
      fallarPatch &&
      peticion.method() === "PATCH" &&
      url.pathname === "/usuarios/auditoria",
  });
  await page.goto("/#/registro?editar=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Editar perfil"
  );
  await expect(page.getByLabel("Nombre de usuario")).toHaveValue("prueba");
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(
    "prueba@example.test"
  );
  await expect(page.getByLabel("Fecha de nacimiento")).toHaveValue(
    "1990-01-01"
  );
  await expect(page.getByLabel("Contraseña", { exact: true })).toBeHidden();
  await expect(
    page.getByRole("checkbox", { name: /He leído y acepto/ })
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: /He leído y acepto/ })
  ).toBeDisabled();

  await page.getByLabel("Nombre de usuario").fill("prueba-editada");
  const guardar = page.getByRole("button", { name: "Actualizar Perfil" });
  await guardar.press("Enter");
  const estado = page.locator("#estado-registro");
  await expect(estado).toHaveText(/El servidor no está disponible/);
  await expect(estado).toBeFocused();
  await expect(page.getByLabel("Nombre de usuario")).toHaveValue(
    "prueba-editada"
  );
  await expect(page.getByLabel("Nombre de usuario")).toBeEnabled();
  expect(db.usuarios).toHaveLength(1);
  expect(db.usuarios[0].nombreUsuario).toBe("prueba");

  fallarPatch = false;
  await guardar.press("Enter");
  await expect(estado).toHaveText(/perfil se ha actualizado correctamente/);
  expect(db.usuarios[0].nombreUsuario).toBe("prueba-editada");
  expect(db.usuarios[0]).not.toHaveProperty("password");
  await expect(page).toHaveURL(/#\/perfil$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("Perfil: cancelar el borrado conserva la cuenta; un fallo parcial se reintenta", async ({
  page,
}) => {
  const confirmaciones = prepararConfirmaciones(page);
  let fallarEntrada = true;
  const db = await preparar(page, {
    falla: (url, peticion) =>
      fallarEntrada &&
      peticion.method() === "DELETE" &&
      url.pathname === "/entradasDiarias/entrada-0",
  });
  await page.goto("/#/perfil");
  const eliminar = page.getByRole("button", { name: "Eliminar cuenta" });
  await eliminar.focus();
  confirmaciones.responder(false);
  await eliminar.press("Enter");
  await expect(page).toHaveURL(/#\/perfil$/);
  await expect(eliminar).toBeEnabled();
  await expect(eliminar).toBeFocused();
  expect(db.usuarios).toHaveLength(1);
  expect(db.entradasDiarias).toHaveLength(2);
  expect(db.aparicionesSintomas).toHaveLength(1);

  confirmaciones.responder(true);
  await eliminar.press("Enter");
  await expect(
    page.getByText(/no se ha restaurado nada\. Puedes intentarlo de nuevo/)
  ).toBeVisible();
  await expect(eliminar).toBeEnabled();
  await expect(eliminar).toBeFocused();
  expect(db.usuarios).toHaveLength(1);
  expect(db.aparicionesSintomas).toHaveLength(0);
  expect(db.entradasDiarias).toHaveLength(2);

  fallarEntrada = false;
  confirmaciones.responder(true);
  await eliminar.press("Enter");
  await expect(page).toHaveURL(/#\/login$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(db.usuarios).toHaveLength(0);
  expect(db.entradasDiarias).toHaveLength(0);
  expect(db.aparicionesSintomas).toHaveLength(0);
  expect(confirmaciones.mensajes).toEqual([
    "¿Estás seguro de que quieres eliminar tu cuenta? Esta acción no se puede deshacer.",
    "¿Estás seguro de que quieres eliminar tu cuenta? Esta acción no se puede deshacer.",
    "¿Estás seguro de que quieres eliminar tu cuenta? Esta acción no se puede deshacer.",
  ]);
});

test("Mensajes: cancelar conserva el botón; fallo y éxito devuelven el foco", async ({
  page,
}) => {
  const confirmaciones = prepararConfirmaciones(page);
  let fallarBorrado = true;
  const db = await preparar(page, {
    falla: (url, peticion) =>
      fallarBorrado &&
      peticion.method() === "DELETE" &&
      url.pathname === "/mensajes/msg",
  });
  await page.goto("/#/mensajes");
  const borrar = page.getByRole("button", { name: /^Borrar mensaje:/ });
  await borrar.focus();

  confirmaciones.responder(false);
  await borrar.press("Enter");
  await expect(borrar).toBeEnabled();
  await expect(borrar).toBeFocused();
  expect(db.mensajes).toHaveLength(1);

  confirmaciones.responder(true);
  await borrar.press("Enter");
  await expect(
    page.locator('[aria-live="polite"]').filter({
      hasText: "El servidor no está disponible",
    })
  ).toBeVisible();
  await expect(borrar).toBeEnabled();
  await expect(borrar).toBeFocused();
  expect(db.mensajes).toHaveLength(1);

  fallarBorrado = false;
  confirmaciones.responder(true);
  await borrar.press("Enter");
  await expect(
    page.locator('[aria-live="polite"]').filter({ hasText: "Mensaje borrado." })
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(db.mensajes).toHaveLength(0);
});

test("Entrada existente: cancelar y rechazar la salida conservan la edición", async ({
  page,
}) => {
  const confirmaciones = prepararConfirmaciones(page);
  const db = await preparar(page);
  await page.goto("/#/nuevo-registro");
  await expect(
    page.getByRole("heading", { name: "Entrada existente" })
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByLabel("Energía (1–10)")
        .evaluate((campo) => Boolean(campo.closest("[inert]")))
    )
    .toBe(true);
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  await expect(page.getByLabel("Horas de sueño")).toBeFocused();
  const energia = page.getByLabel("Energía (1–10)");
  await expect(energia).toHaveValue("7");

  const cancelar = page.getByRole("button", { name: "Cancelar edición" });
  await energia.fill("8");
  confirmaciones.responder(false);
  await cancelar.press("Enter");
  await expect(page).toHaveURL(/#\/nuevo-registro$/);
  await expect(energia).toHaveValue("8");
  expect(db.entradasDiarias[0].nivelEnergia).toBe(7);

  confirmaciones.responder(true);
  await cancelar.press("Enter");
  await expect(page).toHaveURL(/#\/historial$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(db.entradasDiarias[0].nivelEnergia).toBe(7);
});

test("Entrada existente: sin cambios no escribe; fallo conserva y reintento guarda", async ({
  page,
}) => {
  let fallarPatch = true;
  const db = await preparar(page);
  await page.route(
    "http://localhost:3000/entradasDiarias/entrada-0",
    (route) => {
      if (fallarPatch && route.request().method() === "PATCH") {
        return route.fulfill({ status: 429 });
      }
      return route.fallback();
    }
  );
  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  const guardar = page.getByRole("button", { name: "Guardar cambios" });
  await guardar.press("Enter");
  await expect(
    page.locator('[aria-live="polite"]').filter({
      hasText: "No hay cambios para guardar.",
    })
  ).toBeVisible();
  expect(db.entradasDiarias[0].nivelEnergia).toBe(7);

  const energia = page.getByLabel("Energía (1–10)");
  await energia.fill("9");
  await guardar.press("Enter");
  const estado = page.locator(".formulario-entrada__estado");
  await expect(estado).toContainText(
    "No se han podido guardar los cambios. La entrada se ha restaurado y se conserva el formulario."
  );
  await expect(estado).toContainText("Espera un momento");
  await expect(estado).toBeFocused();
  await expect(energia).toHaveValue("9");
  await expect(energia).toBeEnabled();
  expect(db.entradasDiarias[0].nivelEnergia).toBe(7);

  fallarPatch = false;
  await guardar.press("Enter");
  await expect(estado).toHaveText("Cambios guardados correctamente.");
  await expect(estado).toBeFocused();
  expect(db.entradasDiarias[0].nivelEnergia).toBe(9);
  await page.getByRole("button", { name: "Ver Historial" }).press("Enter");
  await expect(page).toHaveURL(/#\/historial$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});

test("Guardar una edición exige que el PATCH confirme los campos enviados", async ({
  page,
}) => {
  const db = await preparar(page);
  const original = { ...db.entradasDiarias[0] };
  await page.route(
    "http://localhost:3000/entradasDiarias/entrada-0",
    async (route) => {
      const peticion = route.request();
      if (
        peticion.method() === "PATCH" &&
        peticion.postDataJSON().nivelEnergia === 9
      ) {
        const cambios = peticion.postDataJSON();
        return route.fulfill({
          status: 200,
          json: { ...original, actualizadoEn: cambios.actualizadoEn },
        });
      }
      await route.fallback();
    }
  );
  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  const energia = page.getByLabel("Energía (1–10)");
  await energia.fill("9");
  const guardar = page.getByRole("button", { name: "Guardar cambios" });
  const estado = page.locator(".formulario-entrada__estado");
  await guardar.press("Enter");

  await expect(estado).toContainText("No se pudo confirmar la restauración.");
  await expect(estado).toBeFocused();
  await expect(energia).toHaveValue("9");
  await expect(energia).toBeDisabled();
  await expect(guardar).toBeDisabled();
  expect(db.entradasDiarias[0]).toEqual(original);
  expect(db.entradasDiarias).toHaveLength(2);
});

for (const caso of [
  {
    nombre: "síntoma",
    coleccion: "aparicionesSintomas",
    propiedad: "intensidad",
    esperado: 6,
    incorrecto: 8,
  },
  {
    nombre: "toma",
    coleccion: "tomasMedicacion",
    propiedad: "hora",
    esperado: "10:00",
    incorrecto: "11:00",
  },
]) {
  test(`Edición: rechaza el 201 incoherente al añadir un registro de ${caso.nombre}`, async ({
    page,
  }) => {
    const db = await preparar(page);
    db.definicionesSintomas.push({
      id: "s2",
      nombre: "Mareo ficticio",
      categoria: "general",
    });
    db.medicamentos.push({
      id: "m2",
      nombre: "Puntual ficticio",
      dosisPrescritaTexto: "1 unidad",
    });
    const filas = db[caso.coleccion];
    const originales = filas.map((fila) => ({ ...fila }));
    let idIncorrecto;
    await page.route(
      `http://localhost:3000/${caso.coleccion}`,
      async (route) => {
        if (route.request().method() === "POST" && !idIncorrecto) {
          const dato = route.request().postDataJSON();
          idIncorrecto = dato.id;
          const incoherente = { ...dato, [caso.propiedad]: caso.incorrecto };
          filas.push(incoherente);
          return route.fulfill({ status: 201, json: incoherente });
        }
        await route.fallback();
      }
    );

    await page.goto("/#/nuevo-registro");
    await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
    let campo;
    if (caso.nombre === "síntoma") {
      await page.getByLabel("Añadir un síntoma (opcional)").selectOption("s2");
      campo = page.getByLabel("Intensidad de Mareo ficticio (0–10)");
    } else {
      await page
        .getByLabel("Añadir un medicamento puntual (opcional)")
        .selectOption("m2");
      await page
        .getByRole("checkbox", {
          name: /Confirmo la toma 1 de Puntual ficticio/,
        })
        .check();
      campo = page.getByLabel("Hora de Puntual ficticio, toma 1");
    }
    await campo.fill(String(caso.esperado));
    const guardar = page.getByRole("button", { name: "Guardar cambios" });
    const estado = page.locator(".formulario-entrada__estado");
    await guardar.press("Enter");

    await expect(estado).toHaveText(/No se han podido guardar los cambios/);
    await expect(estado).toBeFocused();
    await expect(campo).toHaveValue(String(caso.esperado));
    await expect(guardar).toBeEnabled();
    expect(idIncorrecto).toBeTruthy();
    expect(filas).toEqual(originales);

    await guardar.press("Enter");
    await expect(estado).toHaveText("Cambios guardados correctamente.");
    await expect(estado).toBeFocused();
    expect(filas).toHaveLength(originales.length + 1);
    expect(filas.at(-1)).toMatchObject({
      entradaId: "entrada-0",
      [caso.propiedad]: caso.esperado,
    });
    expect(filas.some(({ id }) => id === idIncorrecto)).toBe(false);
  });
}

test("Edición parcial: el PATCH de restauración debe confirmar los valores originales", async ({
  page,
}) => {
  const db = await preparar(page);
  const entrada = db.entradasDiarias[0];
  entrada.actualizadoEn = "2026-01-01T10:00:00.000Z";
  const original = { ...entrada };
  let confirmarRestauracion = false;
  let limitarRestauracion = false;
  await page.route(
    "http://localhost:3000/entradasDiarias/entrada-0",
    async (route) => {
      const peticion = route.request();
      if (peticion.method() !== "PATCH") return route.fallback();
      const cambios = peticion.postDataJSON();
      if (cambios.nivelEnergia === 9) {
        Object.assign(entrada, cambios);
        return route.abort("failed");
      }
      if (limitarRestauracion) return route.fulfill({ status: 429 });
      if (!confirmarRestauracion) {
        return route.fulfill({ status: 200, json: entrada });
      }
      await route.fallback();
    }
  );

  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  const energia = page.getByLabel("Energía (1–10)");
  await energia.fill("9");
  const guardar = page.getByRole("button", { name: "Guardar cambios" });
  const estado = page.locator(".formulario-entrada__estado");
  const reintentar = page.getByRole("button", {
    name: "Reintentar restauración",
  });
  await guardar.press("Enter");
  await expect(estado).toHaveText(/ni terminar la restauración/);
  await expect(reintentar).toBeEnabled();
  await expect(guardar).toBeDisabled();
  expect(entrada.nivelEnergia).toBe(9);
  expect(entrada.actualizadoEn).not.toBe(original.actualizadoEn);

  limitarRestauracion = true;
  await reintentar.press("Enter");
  await expect(estado).toContainText("La restauración sigue pendiente.");
  await expect(estado).toContainText("Espera un momento");
  await expect(estado).toContainText("Reintentar restauración");
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeEnabled();
  await expect(guardar).toBeDisabled();
  expect(entrada.nivelEnergia).toBe(9);

  limitarRestauracion = false;
  confirmarRestauracion = true;
  await reintentar.press("Enter");
  await expect(estado).toContainText("No se pudo confirmar la restauración.");
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeHidden();
  await expect(guardar).toBeDisabled();
  await expect(energia).toHaveValue("9");
  expect(db.entradasDiarias[0]).toEqual(original);
});

test("Restauración por PUT: un GET sin la nota mantiene la recuperación pendiente", async ({
  page,
}) => {
  const db = await preparar(page);
  const original = { ...db.entradasDiarias[0] };
  let mostrarNota = false;
  let lecturasIncompletas = 0;
  let reemplazos = 0;
  await page.route(
    "http://localhost:3000/entradasDiarias/entrada-0",
    async (route) => {
      const peticion = route.request();
      if (peticion.method() === "PATCH") {
        Object.assign(db.entradasDiarias[0], peticion.postDataJSON());
        return route.abort("failed");
      }
      if (peticion.method() === "GET" && !mostrarNota) {
        const parcial = { ...db.entradasDiarias[0] };
        delete parcial.notas;
        lecturasIncompletas++;
        return route.fulfill({ json: parcial });
      }
      if (peticion.method() === "PUT") reemplazos++;
      await route.fallback();
    }
  );
  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  const energia = page.getByLabel("Energía (1–10)");
  await energia.fill("9");
  const guardar = page.getByRole("button", { name: "Guardar cambios" });
  const estado = page.locator(".formulario-entrada__estado");
  const reintentar = page.getByRole("button", {
    name: "Reintentar restauración",
  });
  await guardar.press("Enter");

  await expect(estado).toHaveText(/No se han podido guardar los cambios/);
  expect(db.entradasDiarias[0].notas).toBe(original.notas);
  await expect(estado).toHaveText(/ni terminar la restauración/);
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeEnabled();
  await expect(guardar).toBeDisabled();
  expect(lecturasIncompletas).toBe(1);
  expect(reemplazos).toBe(0);
  expect(db.entradasDiarias[0]).toMatchObject({
    notas: original.notas,
    nivelEnergia: 9,
  });

  await reintentar.press("Enter");
  await expect(estado).toHaveText(/La restauración sigue pendiente/);
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeEnabled();
  expect(lecturasIncompletas).toBe(2);
  expect(reemplazos).toBe(0);
  expect(db.entradasDiarias[0].notas).toBe(original.notas);

  // La nota puede cambiar fuera de esta edición antes del reintento.
  const notaActual = "Nota ficticia actualizada en otra vista.";
  db.entradasDiarias[0].notas = notaActual;
  mostrarNota = true;
  await reintentar.press("Enter");
  await expect(estado).toContainText("No se pudo confirmar la restauración.");
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeHidden();
  await expect(guardar).toBeDisabled();
  await expect(energia).toHaveValue("9");
  expect(reemplazos).toBe(1);
  expect(db.entradasDiarias[0]).toEqual({ ...original, notas: notaActual });
});

test("Edición parcial: el PUT solo completa la restauración al confirmar los datos originales", async ({
  page,
}) => {
  const db = await preparar(page);
  const original = { ...db.entradasDiarias[0] };
  const aparicionOriginal = { ...db.aparicionesSintomas[0] };
  let respuestaRestauracion = "html";
  await page.route(
    "http://localhost:3000/entradasDiarias/entrada-0",
    async (route) => {
      const peticion = route.request();
      if (peticion.method() === "PATCH") {
        Object.assign(db.entradasDiarias[0], peticion.postDataJSON());
        return route.abort("failed");
      }
      if (peticion.method() === "PUT") {
        if (respuestaRestauracion === "html") {
          return route.fulfill({
            status: 200,
            contentType: "text/html",
            body: "<!doctype html><title>Página del proxy</title>",
          });
        }
        if (respuestaRestauracion === "incoherente") {
          return route.fulfill({ json: db.entradasDiarias[0] });
        }
      }
      await route.fallback();
    }
  );

  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  const energia = page.getByLabel("Energía (1–10)");
  const intensidad = page.getByLabel("Intensidad de Fatiga (0–10)");
  await energia.fill("9");
  await intensidad.fill("6");
  const guardar = page.getByRole("button", { name: "Guardar cambios" });
  const estado = page.locator(".formulario-entrada__estado");
  const reintentar = page.getByRole("button", {
    name: "Reintentar restauración",
  });
  await guardar.press("Enter");

  await expect(estado).toHaveText(/ni terminar la restauración/);
  await expect(reintentar).toBeEnabled();
  await expect(guardar).toBeDisabled();
  expect(db.entradasDiarias[0].nivelEnergia).toBe(9);
  expect(db.entradasDiarias[0]).toHaveProperty("actualizadoEn");
  expect(db.aparicionesSintomas[0].intensidad).toBe(6);

  respuestaRestauracion = "incoherente";
  await reintentar.press("Enter");
  await expect(estado).toHaveText(/La restauración sigue pendiente/);
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeEnabled();
  expect(db.entradasDiarias[0].nivelEnergia).toBe(9);
  expect(db.aparicionesSintomas[0].intensidad).toBe(6);

  respuestaRestauracion = "valida";
  await reintentar.press("Enter");
  await expect(estado).toContainText("No se pudo confirmar la restauración.");
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeHidden();
  await expect(guardar).toBeDisabled();
  await expect(energia).toHaveValue("9");
  await expect(intensidad).toHaveValue("6");
  expect(db.entradasDiarias[0]).toEqual(original);
  expect(db.aparicionesSintomas).toEqual([aparicionOriginal]);
});

test("Restaurar un síntoma eliminado exige confirmar sus valores y no duplica el registro", async ({
  page,
}) => {
  const db = await preparar(page);
  await page.route(
    "http://localhost:3000/entradasDiarias/entrada-0",
    (route) => {
      if (route.request().method() === "PATCH")
        return route.fulfill({ status: 429 });
      return route.fallback();
    }
  );
  const original = { ...db.aparicionesSintomas[0] };
  let recreaciones = 0;
  await page.route(
    "http://localhost:3000/aparicionesSintomas",
    async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      recreaciones++;
      if (recreaciones === 1) {
        expect(db.aparicionesSintomas).toHaveLength(0);
        expect(route.request().postDataJSON()).toEqual(original);
        const incoherente = { ...original, intensidad: 8 };
        db.aparicionesSintomas.push(incoherente);
        return route.fulfill({ status: 201, json: incoherente });
      }
      await route.fallback();
    }
  );

  await page.goto("/#/nuevo-registro");
  await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
  const quitar = page.getByRole("button", { name: "Quitar Fatiga" });
  await quitar.press("Enter");
  const guardar = page.getByRole("button", { name: "Guardar cambios" });
  const estado = page.locator(".formulario-entrada__estado");
  const reintentar = page.getByRole("button", {
    name: "Reintentar restauración",
  });
  await guardar.press("Enter");

  await expect(estado).toHaveText(/ni terminar la restauración/);
  await expect(reintentar).toBeEnabled();
  await expect(guardar).toBeDisabled();
  expect(db.aparicionesSintomas).toEqual([{ ...original, intensidad: 8 }]);

  const comprobacion = page.waitForResponse(
    (respuesta) =>
      respuesta.url() === "http://localhost:3000/aparicionesSintomas/a1" &&
      respuesta.request().method() === "GET" &&
      respuesta.status() === 200
  );
  await reintentar.press("Enter");
  expect(await (await comprobacion).json()).toEqual({
    ...original,
    intensidad: 8,
  });
  await expect(estado).toHaveText(/La restauración sigue pendiente/);
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeEnabled();
  expect(db.aparicionesSintomas).toEqual([{ ...original, intensidad: 8 }]);
  expect(recreaciones).toBe(1);

  // El servidor vuelve a ofrecer una vista coherente: el registro no existe.
  db.aparicionesSintomas.splice(0, 1);
  await reintentar.press("Enter");
  await expect(estado).toHaveText(
    "La entrada se ha restaurado a su estado anterior. Se conserva el formulario."
  );
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeHidden();
  await expect(guardar).toBeEnabled();
  await expect(quitar).toHaveCount(0);
  expect(recreaciones).toBe(2);
  expect(db.aparicionesSintomas).toEqual([original]);
});

async function servirRegistrosFicticios(db) {
  const api = jsonServer.create();
  const router = jsonServer.router(db);
  api.db = router.db;
  api.use(jsonServer.bodyParser, middlewareRegistros, router);
  const servidor = api.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  return {
    servidor,
    url: `http://127.0.0.1:${servidor.address().port}/entradasDiarias`,
  };
}

for (const [respuestaInicial, titulo, requiereReintento, cambiaCuenta] of [
  ["202", "", false, false],
  ["202", " tras reintentar", true, false],
  ["202", " al volver a la cuenta original", false, true],
  ["con respuesta perdida", "", false, false],
  ["con respuesta perdida", " tras reintentar", true, false],
  ["504 de pasarela", "", false, false],
  ["200 HTML de un proxy", "", false, false],
  ["200 HTML de un proxy", " tras reintentar", true, false],
]) {
  test(`Edición: un PATCH ${respuestaInicial} aplicado después de compensar no confirma la restauración${titulo}`, async ({
    page,
  }) => {
    const confirmaciones = prepararConfirmaciones(page);
    const db = await preparar(page);
    db.entradasDiarias[0].actualizadoEn = "2026-01-01T10:00:00.000Z";
    const original = { ...db.entradasDiarias[0] };
    const { servidor, url } = await servirRegistrosFicticios(db);
    const urlEntrada = `${url}/${original.id}`;
    const escribir = (cambios) =>
      fetch(urlEntrada, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cambios),
      });
    const leer = async () => (await fetch(urlEntrada)).json();
    let diferido;
    let compensaciones = 0;
    const compensacionEnCurso = Promise.withResolvers();
    const continuarCompensacion = Promise.withResolvers();
    const elegirCuenta = (id) =>
      page.evaluate((id) => {
        sessionStorage.setItem(
          "usuarioActivo",
          JSON.stringify({ id, nombreUsuario: id })
        );
        document.dispatchEvent(new Event("cambio-sesion"));
      }, id);
    try {
      await page.route(
        `http://localhost:3000/entradasDiarias/${original.id}`,
        async (route) => {
          if (route.request().method() !== "PATCH") return route.fallback();
          const cambios = route.request().postDataJSON();
          if (!diferido) {
            diferido = cambios;
            if (respuestaInicial === "con respuesta perdida") {
              return route.abort("failed");
            }
            if (respuestaInicial === "504 de pasarela") {
              return route.fulfill({ status: 504 });
            }
            if (respuestaInicial === "200 HTML de un proxy") {
              return route.fulfill({
                status: 200,
                contentType: "text/html",
                body: "<!doctype html><title>Página del proxy</title>",
              });
            }
            return route.fulfill({
              status: 202,
              json: { ...original, ...cambios },
            });
          }
          compensaciones++;
          if (requiereReintento && compensaciones === 1) {
            return route.fulfill({ status: 429 });
          }
          if (cambiaCuenta) {
            compensacionEnCurso.resolve();
            await continuarCompensacion.promise;
          }
          const respuesta = await escribir(cambios);
          await route.fulfill({
            status: respuesta.status,
            json: await respuesta.json(),
          });
        }
      );
      await page.goto("/#/nuevo-registro");
      await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
      const energia = page.getByLabel("Energía (1–10)");
      const guardar = page.getByRole("button", { name: "Guardar cambios" });
      const estado = page.locator(".formulario-entrada__estado");
      const reintentar = page.getByRole("button", {
        name: "Reintentar restauración",
      });
      await energia.fill("9");
      await guardar.press("Enter");
      if (cambiaCuenta) {
        await compensacionEnCurso.promise;
        await elegirCuenta("otra-cuenta-ficticia");
        const nuevaBusqueda = page.waitForRequest((peticion) => {
          const consulta = new URL(peticion.url());
          return (
            consulta.pathname === "/entradasDiarias" &&
            consulta.searchParams.get("usuarioId") === "otra-cuenta-ficticia"
          );
        });
        continuarCompensacion.resolve();
        await nuevaBusqueda;
        await expect(energia).toBeEnabled();
        await elegirCuenta(original.usuarioId);
      } else if (requiereReintento) {
        await expect(reintentar).toBeEnabled();
        await reintentar.press("Enter");
        await expect(reintentar).toBeHidden();
      } else {
        await expect(estado).toHaveText(
          /No se han podido guardar|No se pudo confirmar/
        );
      }
      expect(compensaciones).toBe(requiereReintento ? 2 : 1);
      expect(await leer()).toEqual(original);
      expect(diferido.nivelEnergia).toBe(9);
      const avisoTrasCompensar = await estado.textContent();

      const aplicada = await escribir(diferido);
      expect(aplicada.status).toBe(200);
      await aplicada.json();
      expect(await leer()).toEqual({ ...original, ...diferido });

      await expect(estado).not.toContainText(
        /se ha restaurado|guardados correctamente/i
      );
      await expect(estado).toContainText(
        "No se pudo confirmar la restauración."
      );
      expect(avisoTrasCompensar).toContain(
        "No se pudo confirmar la restauración."
      );
      await expect(estado).toHaveAttribute("aria-live", "polite");
      if (cambiaCuenta) {
        await expect(estado).not.toContainText("Se conserva el formulario");
        await expect(energia).toHaveValue("");
        await expect(
          page.getByRole("button", { name: "Editar entrada" })
        ).toBeHidden();
        return;
      }
      await expect(estado).toBeFocused();
      await expect(guardar).toBeDisabled();
      await expect(energia).toHaveValue("9");
      const historial = page.getByRole("button", { name: "Ver Historial" });
      confirmaciones.responder(false);
      await historial.press("Enter");
      await expect(page).toHaveURL(/#\/nuevo-registro$/);
      await expect(energia).toHaveValue("9");
      confirmaciones.responder(true);
      await historial.press("Enter");
      await expect(page).toHaveURL(/#\/historial$/);
    } finally {
      continuarCompensacion.resolve();
      servidor.close();
      servidor.closeAllConnections();
    }
  });
}

test("Edición: un DELETE de síntoma sin respuesta puede llegar después de la compensación", async ({
  page,
}) => {
  const db = await preparar(page);
  const original = { ...db.aparicionesSintomas[0] };
  const { servidor, url } = await servirRegistrosFicticios(db);
  const ruta = `/aparicionesSintomas/${original.id}`;
  const urlRegistro = new URL(ruta, url);
  let borrados = 0;
  const consultaRestauracion = page.waitForResponse(
    (respuesta) =>
      respuesta.url() === `http://localhost:3000${ruta}` &&
      respuesta.request().method() === "GET" &&
      respuesta.status() === 200
  );
  try {
    await page.route(`http://localhost:3000${ruta}`, async (route) => {
      if (route.request().method() === "DELETE") {
        borrados++;
        return route.abort("failed");
      }
      const respuesta = await fetch(urlRegistro);
      return route.fulfill({
        status: respuesta.status,
        json: await respuesta.json(),
      });
    });
    await page.goto("/#/nuevo-registro");
    await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
    const nota = page.getByLabel(/Nota personal/);
    await nota.fill("Borrador ficticio de edición.");
    await page.getByRole("button", { name: "Quitar Fatiga" }).press("Enter");
    const guardar = page.getByRole("button", { name: "Guardar cambios" });
    const estado = page.locator(".formulario-entrada__estado");
    await guardar.press("Enter");
    expect(await (await consultaRestauracion).json()).toEqual(original);
    await expect(estado).toHaveText(
      /No se han podido guardar|No se pudo confirmar/
    );
    const aviso = await estado.textContent();

    const borrado = await fetch(urlRegistro, { method: "DELETE" });
    expect(borrado.status).toBe(200);
    expect((await fetch(urlRegistro)).status).toBe(404);
    expect(borrados).toBe(1);
    expect(aviso).not.toContain("se ha restaurado");
    await expect(estado).toContainText("No se pudo confirmar la restauración.");
    await expect(estado).toBeFocused();
    await expect(guardar).toBeDisabled();
    await expect(nota).toHaveValue("Borrador ficticio de edición.");
  } finally {
    servidor.close();
    servidor.closeAllConnections();
  }
});

const escribirEntrada = (url, dato) =>
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dato),
  });

test("La API acepta un solo POST concurrente por cuenta y fecha", async () => {
  const { servidor, url } = await servirRegistrosFicticios({
    entradasDiarias: [],
  });
  try {
    const base = { usuarioId: "cuenta-ficticia", fecha: "2026-01-03" };
    const respuestas = await Promise.all(
      ["primera", "segunda"].map((id) => escribirEntrada(url, { ...base, id }))
    );
    expect(respuestas.map(({ status }) => status).sort()).toEqual([201, 409]);
    const alta = respuestas.find(({ status }) => status === 201);
    const entrada = await alta.json();
    expect(alta.headers.get("Location")).toBe(`${url}/${entrada.id}`);
    const otraCuenta = await escribirEntrada(url, {
      ...base,
      id: "tercera",
      usuarioId: "otra-cuenta-ficticia",
    });
    const otraFecha = await escribirEntrada(url, {
      ...base,
      id: "cuarta",
      fecha: "2026-01-04",
    });
    expect([otraCuenta.status, otraFecha.status]).toEqual([201, 201]);
    const filas = await (await fetch(url)).json();
    expect(filas).toHaveLength(3);
    expect(
      filas.filter(
        ({ usuarioId, fecha }) =>
          usuarioId === base.usuarioId && fecha === base.fecha
      )
    ).toHaveLength(1);
  } finally {
    servidor.close();
    servidor.closeAllConnections();
  }
});

for (const [titulo, requiereLimpieza, borrarAlReintentar] of [
  ["mantiene el aviso hasta comprobar la fecha", false, false],
  ["mantiene el aviso tras reintentar la limpieza", true, false],
  [
    "deja de estar incierto si la limpieza encuentra y borra la fila",
    true,
    true,
  ],
]) {
  test(`Nueva entrada: un POST tardío sin reintento ${titulo}`, async ({
    page,
  }) => {
    const db = await preparar(page, { vacio: true });
    const { servidor, url } = await servirRegistrosFicticios(db);
    let diferido;
    let envios = 0;
    let bloquearLimpieza = requiereLimpieza;
    let fallarConsulta = false;
    try {
      await page.route(
        "http://localhost:3000/entradasDiarias**",
        async (route) => {
          const peticion = route.request();
          if (["GET", "DELETE"].includes(peticion.method())) {
            const { pathname, search } = new URL(peticion.url());
            if (
              bloquearLimpieza &&
              pathname === `/entradasDiarias/${diferido?.id}`
            ) {
              return route.fulfill({ status: 503 });
            }
            if (fallarConsulta && pathname === "/entradasDiarias") {
              return route.fulfill({ status: 503 });
            }
            const respuesta = await fetch(
              new URL(`${pathname}${search}`, url),
              {
                method: peticion.method(),
              }
            );
            return route.fulfill({
              status: respuesta.status,
              json: await respuesta.json(),
            });
          }
          if (peticion.method() !== "POST") return route.fallback();
          envios++;
          diferido = peticion.postDataJSON();
          await route.abort("failed");
        }
      );
      await page.goto("/#/nuevo-registro");
      await page.getByLabel("Horas de sueño").fill("8");
      await page.getByLabel("Energía (1–10)").fill("7");
      await page.getByLabel("Estrés (1–10)").fill("3");
      const nota = page.getByLabel(/Nota personal/);
      await nota.fill("Primer envío ficticio.");
      const estado = page.locator(".formulario-entrada__estado");
      await page
        .getByRole("button", { name: "Guardar entrada" })
        .press("Enter");
      if (requiereLimpieza) {
        const reintentar = page.getByRole("button", {
          name: "Reintentar limpieza",
        });
        await expect(reintentar).toBeEnabled();
        bloquearLimpieza = false;
        if (borrarAlReintentar) {
          const aplicado = await escribirEntrada(url, diferido);
          expect(aplicado.status).toBe(201);
          await aplicado.json();
        }
        await reintentar.press("Enter");
        await expect(reintentar).toBeHidden();
      } else {
        await expect(estado).toHaveText(
          /No se ha podido guardar|No se pudo confirmar/
        );
      }
      const avisoAntesDelPost = await estado.textContent();
      expect(await (await fetch(url)).json()).toEqual([]);

      const consultar = page.getByRole("button", { name: "Comprobar fecha" });
      if (borrarAlReintentar) {
        await expect(estado).toContainText("Limpieza completada.");
        await expect(consultar).toBeHidden();
        expect(envios).toBe(1);
        return;
      }
      await consultar.press("Enter");
      await expect(consultar).toBeEnabled();
      await expect(estado).toContainText("No se pudo confirmar");
      await expect(estado).toBeFocused();
      if (!requiereLimpieza) {
        fallarConsulta = true;
        await consultar.press("Enter");
        await expect(estado).toContainText(
          "El resultado del envío sigue sin confirmarse."
        );
        fallarConsulta = false;
        await page
          .getByRole("button", { name: "Reintentar búsqueda" })
          .press("Enter");
        await expect(consultar).toBeEnabled();
        await expect(estado).toContainText("No se pudo confirmar");
      }

      const aplicado = await escribirEntrada(url, diferido);
      expect(aplicado.status).toBe(201);
      await aplicado.json();
      expect(await (await fetch(url)).json()).toEqual([diferido]);
      expect(envios).toBe(1);
      expect(avisoAntesDelPost).not.toMatch(
        /completó la limpieza|limpieza completada/i
      );
      await expect(estado).toContainText(
        "No se pudo confirmar el resultado del envío."
      );
      await expect(estado).toHaveAttribute("aria-live", "polite");
      await expect(nota).toHaveValue("Primer envío ficticio.");
      await nota.fill("Borrador conservado al comprobar.");
      await expect(estado).toContainText(
        "No se pudo confirmar el resultado del envío."
      );

      await consultar.press("Enter");
      const resumen = page.getByRole("heading", { name: "Entrada existente" });
      await expect(resumen).toBeFocused();
      await expect(
        page.getByText("Nota personal: Primer envío ficticio.")
      ).toBeVisible();
      await expect(consultar).toBeHidden();
      expect(envios).toBe(1);
      await page.getByRole("button", { name: "Editar entrada" }).press("Enter");
      await expect(nota).toHaveValue("Borrador conservado al comprobar.");
    } finally {
      servidor.close();
      servidor.closeAllConnections();
    }
  });
}

for (const { gana, cambios } of [
  { gana: "reintento", cambios: true },
  { gana: "primer envío", cambios: true },
  { gana: "primer envío", cambios: false },
]) {
  test(`Nueva entrada: el POST tardío no duplica el día si se aplica primero el ${gana}${cambios ? "" : " y el borrador es idéntico"}`, async ({
    page,
  }) => {
    const db = await preparar(page, { vacio: true });
    db.definicionesSintomas.push({ id: "s1", nombre: "Fatiga" });
    db.medicamentos.push({
      id: "m2",
      nombre: "Puntual ficticio",
      dosisPrescritaTexto: "1 unidad",
    });
    const { servidor, url } = await servirRegistrosFicticios(db);
    let diferido;
    let respuestaTardia;
    try {
      await page.route(
        "http://localhost:3000/entradasDiarias",
        async (route) => {
          if (route.request().method() !== "POST") return route.fallback();
          const dato = route.request().postDataJSON();
          if (!diferido) {
            diferido = dato;
            return route.abort("failed");
          }
          if (gana === "primer envío")
            respuestaTardia = await escribirEntrada(url, diferido);
          const reintento = await escribirEntrada(url, dato);
          respuestaTardia ??= await escribirEntrada(url, diferido);
          await respuestaTardia.text();
          await route.fulfill({
            status: reintento.status,
            json: await reintento.json(),
          });
        }
      );

      await page.goto("/#/nuevo-registro");
      await page.getByLabel("Horas de sueño").fill("8");
      await page.getByLabel("Energía (1–10)").fill("7");
      await page.getByLabel("Estrés (1–10)").fill("3");
      const nota = page.getByLabel(/Nota personal/);
      await nota.fill("Primer borrador ficticio.");
      const intensidad = page.getByLabel("Intensidad de Fatiga (0–10)");
      const hora = page.getByLabel("Hora de Puntual ficticio, toma 1");
      if (cambios) {
        await page
          .getByLabel("Añadir un síntoma (opcional)")
          .selectOption("s1");
        await intensidad.fill("6");
        await page
          .getByLabel("Añadir un medicamento puntual (opcional)")
          .selectOption("m2");
        await page
          .getByRole("checkbox", {
            name: "Confirmo la toma 1 de Puntual ficticio",
          })
          .check();
        await hora.fill("10:00");
      }
      const guardar = page.getByRole("button", { name: "Guardar entrada" });
      const estado = page.locator(".formulario-entrada__estado");
      await guardar.press("Enter");
      await expect(estado).toContainText(
        "No se pudo confirmar el resultado del envío."
      );
      await expect(nota).toHaveValue("Primer borrador ficticio.");
      expect(await (await fetch(url)).json()).toEqual([]);

      if (cambios) await nota.fill("Versión ficticia del reintento.");
      await guardar.press("Enter");
      if (gana === "reintento") {
        await expect(estado).toHaveText("Entrada guardada correctamente.");
        await expect(estado).toBeFocused();
        expect(respuestaTardia.status).toBe(409);
      } else {
        const resumen = page.getByRole("heading", {
          name: "Entrada existente",
        });
        await expect(resumen).toBeFocused();
        await expect(estado).not.toHaveText("Entrada guardada correctamente.");
        expect(respuestaTardia.status).toBe(201);
      }
      const entradas = await (await fetch(url)).json();
      expect(entradas).toHaveLength(1);
      expect(entradas[0]).toMatchObject({
        usuarioId: diferido.usuarioId,
        fecha: diferido.fecha,
        notas:
          gana === "reintento"
            ? "Versión ficticia del reintento."
            : "Primer borrador ficticio.",
      });
      if (gana === "primer envío") {
        expect(db.aparicionesSintomas).toHaveLength(0);
        expect(db.tomasMedicacion).toHaveLength(0);
        await page
          .getByRole("button", { name: "Editar entrada" })
          .press("Enter");
        const guardarCambios = page.getByRole("button", {
          name: "Guardar cambios",
        });
        if (!cambios) {
          await guardarCambios.press("Enter");
          await expect(estado).toHaveText("No hay cambios para guardar.");
          expect(db.entradasDiarias).toEqual(entradas);
          return;
        }
        await expect(nota).toHaveValue("Versión ficticia del reintento.");
        await expect(intensidad).toHaveValue("6");
        await expect(hora).toHaveValue("10:00");
        await guardarCambios.press("Enter");
        await expect(estado).toHaveText("Cambios guardados correctamente.");
      }
      expect(db.entradasDiarias).toMatchObject([
        { id: entradas[0].id, notas: "Versión ficticia del reintento." },
      ]);
      expect(db.aparicionesSintomas).toMatchObject([
        { entradaId: entradas[0].id, intensidad: 6 },
      ]);
      expect(db.tomasMedicacion).toMatchObject([
        { entradaId: entradas[0].id, hora: "10:00" },
      ]);
    } finally {
      servidor.close();
      servidor.closeAllConnections();
    }
  });
}

for (const [coleccion, llegaAntes, esEdicion] of [
  ["aparicionesSintomas", false],
  ["tomasMedicacion", false],
  ["aparicionesSintomas", true],
  ["tomasMedicacion", true],
  ["aparicionesSintomas", false, true],
]) {
  const titulo = esEdicion
    ? `Edición: un POST tardío de ${coleccion} no confirma la restauración`
    : `Nueva entrada: un POST tardío de ${coleccion} no deja una fila huérfana si llega ${llegaAntes ? "antes del borrado" : "después de la limpieza"}`;
  test(titulo, async ({ page }) => {
    const db = await preparar(page, { vacio: !esEdicion });
    db.definicionesSintomas.push({ id: "s2", nombre: "Mareo ficticio" });
    db.medicamentos.push({
      id: "m2",
      nombre: "Puntual ficticio",
      dosisPrescritaTexto: "1 unidad",
    });
    const { servidor, url } = await servirRegistrosFicticios(db);
    const urlDependientes = new URL(`/${coleccion}`, url);
    let diferido;
    let entrega;
    let envios = 0;
    const entregarDependiente = async () => {
      const respuesta = await escribirEntrada(urlDependientes, diferido);
      entrega = respuesta.status;
      await respuesta.json();
    };
    try {
      await page.route("http://localhost:3000/**", async (route) => {
        const peticion = route.request();
        const destino = new URL(peticion.url());
        const metodo = peticion.method();
        if (
          metodo === "POST" &&
          destino.pathname === urlDependientes.pathname
        ) {
          envios++;
          diferido = peticion.postDataJSON();
          return route.abort("failed");
        }
        if (
          llegaAntes &&
          !entrega &&
          metodo === "DELETE" &&
          destino.pathname === `/entradasDiarias/${diferido?.entradaId}`
        ) {
          await entregarDependiente();
        }
        const respuesta = await fetch(
          new URL(destino.pathname + destino.search, url),
          {
            method: metodo,
            headers:
              metodo === "POST" ? { "Content-Type": "application/json" } : {},
            body: metodo === "POST" ? peticion.postData() : undefined,
          }
        );
        await route.fulfill({
          status: respuesta.status,
          headers: Object.fromEntries(respuesta.headers),
          body: await respuesta.text(),
        });
      });

      await page.goto("/#/nuevo-registro");
      if (esEdicion) {
        await page
          .getByRole("button", { name: "Editar entrada" })
          .press("Enter");
      }
      await page.getByLabel("Horas de sueño").fill("8");
      await page.getByLabel("Energía (1–10)").fill("7");
      await page.getByLabel("Estrés (1–10)").fill("3");
      const nota = page.getByLabel(/Nota personal/);
      await nota.fill("Alta parcial ficticia.");
      if (coleccion === "aparicionesSintomas") {
        await page
          .getByLabel("Añadir un síntoma (opcional)")
          .selectOption("s2");
        await page.getByLabel("Intensidad de Mareo ficticio (0–10)").fill("6");
      } else {
        await page
          .getByLabel("Añadir un medicamento puntual (opcional)")
          .selectOption("m2");
        await page
          .getByRole("checkbox", {
            name: "Confirmo la toma 1 de Puntual ficticio",
          })
          .check();
        await page.getByLabel("Hora de Puntual ficticio, toma 1").fill("10:00");
      }

      const guardar = page.getByRole("button", {
        name: esEdicion ? "Guardar cambios" : "Guardar entrada",
      });
      const estado = page.locator(".formulario-entrada__estado");
      await guardar.press("Enter");
      await expect(estado).toHaveText(
        /No se ha podido guardar|No se pudo terminar|No se han podido guardar|No se pudo confirmar/
      );
      if (esEdicion) {
        const aviso = await estado.textContent();
        const comprobar = async () =>
          fetch(new URL(`/${coleccion}/${diferido.id}`, url));
        expect((await comprobar()).status).toBe(404);
        await entregarDependiente();
        expect(entrega).toBe(201);
        expect(await (await comprobar()).json()).toEqual(diferido);
        expect(aviso).not.toContain("se ha restaurado");
        await expect(estado).toContainText(
          "No se pudo confirmar la restauración."
        );
        await expect(estado).toBeFocused();
        await expect(nota).toHaveValue("Alta parcial ficticia.");
        await expect(guardar).toBeDisabled();
        expect(envios).toBe(1);
        return;
      }
      if (llegaAntes) {
        expect(entrega).toBe(201);
        const alerta = await estado.textContent();
        const padre = await (await fetch(url)).json();
        const hijos = await (await fetch(urlDependientes)).json();
        expect({ padre, hijos, alerta }).toMatchObject({
          padre: [{ id: diferido.entradaId }],
          hijos: [diferido],
          alerta: expect.stringContaining("No se pudo terminar la limpieza"),
        });
        await expect(guardar).toBeDisabled();
        await page
          .getByRole("button", { name: "Reintentar limpieza" })
          .press("Enter");
      } else {
        expect(await (await fetch(url)).json()).toEqual([]);
        await entregarDependiente();
        expect({
          estado: entrega,
          filas: await (await fetch(urlDependientes)).json(),
        }).toEqual({ estado: 409, filas: [] });
      }
      await expect(estado).toContainText(
        /Se completó la limpieza|Limpieza completada/
      );
      await expect(estado).toBeFocused();
      await expect(estado).toHaveAttribute("aria-live", "polite");
      await expect(nota).toHaveValue("Alta parcial ficticia.");
      await expect(guardar).toBeEnabled();
      expect(await (await fetch(url)).json()).toEqual([]);
      expect(await (await fetch(urlDependientes)).json()).toEqual([]);
      expect(envios).toBe(1);
    } finally {
      servidor.close();
      servidor.closeAllConnections();
    }
  });
}

test("Nueva entrada: un 429 pide esperar tras limpiar el alta parcial", async ({
  page,
}) => {
  const db = await preparar(page, { vacio: true });
  db.definicionesSintomas.push({
    id: "s1",
    nombre: "Fatiga",
    categoria: "general",
  });
  let idParcial;
  await page.route(
    "http://localhost:3000/aparicionesSintomas",
    async (route) => {
      if (route.request().method() === "POST" && !idParcial) {
        idParcial = route.request().postDataJSON().entradaId;
        expect(db.entradasDiarias).toMatchObject([{ id: idParcial }]);
        return route.fulfill({ status: 429 });
      }
      await route.fallback();
    }
  );
  await page.goto("/#/nuevo-registro");
  const sueno = page.getByLabel("Horas de sueño");
  const energia = page.getByLabel("Energía (1–10)");
  const estres = page.getByLabel("Estrés (1–10)");
  const nota = page.getByLabel(/Nota personal/);
  const texto = "Nota ficticia que se conserva al esperar.";
  await sueno.fill("8");
  await energia.fill("7");
  await estres.fill("3");
  await nota.fill(texto);
  await page.getByLabel("Añadir un síntoma (opcional)").selectOption("s1");
  const intensidad = page.getByLabel("Intensidad de Fatiga (0–10)");
  await intensidad.fill("6");

  const guardar = page.getByRole("button", { name: "Guardar entrada" });
  const estado = page.locator(".formulario-entrada__estado");
  await guardar.press("Enter");
  await expect(estado).toContainText(
    "Se han enviado demasiadas solicitudes. Espera un momento y vuelve a intentarlo."
  );
  await expect(estado).toContainText("Se completó la limpieza");
  await expect(estado).toHaveAttribute("aria-live", "polite");
  await expect(estado).toBeFocused();
  await expect(sueno).toHaveValue("8");
  await expect(energia).toHaveValue("7");
  await expect(estres).toHaveValue("3");
  await expect(nota).toHaveValue(texto);
  await expect(intensidad).toHaveValue("6");
  await expect(guardar).toBeEnabled();
  expect(db.entradasDiarias).toHaveLength(0);
  expect(db.aparicionesSintomas).toHaveLength(0);

  await guardar.press("Enter");
  await expect(estado).toHaveText("Entrada guardada correctamente.");
  await expect(estado).toBeFocused();
  expect(db.entradasDiarias).toHaveLength(1);
  expect(db.entradasDiarias[0]).toMatchObject({ notas: texto });
  expect(db.entradasDiarias[0].id).not.toBe(idParcial);
  expect(db.aparicionesSintomas).toHaveLength(1);
  expect(db.aparicionesSintomas).toMatchObject([
    { entradaId: db.entradasDiarias[0].id, intensidad: 6 },
  ]);
});

test("Alta con limpieza pendiente: conserva el formulario y permite reintentar", async ({
  page,
}) => {
  let fallarAparicion = true;
  let limitarLimpieza = true;
  const db = await preparar(page, {
    vacio: true,
    falla: (url, peticion) =>
      peticion.method() === "POST" &&
      url.pathname === "/aparicionesSintomas" &&
      fallarAparicion,
  });
  await page.route("http://localhost:3000/entradasDiarias/*", (route) => {
    if (limitarLimpieza && route.request().method() === "DELETE") {
      return route.fulfill({ status: 429 });
    }
    return route.fallback();
  });
  db.definicionesSintomas.push({
    id: "s1",
    nombre: "Fatiga",
    categoria: "general",
  });
  await page.goto("/#/nuevo-registro");
  await page.getByLabel("Horas de sueño").fill("8");
  await page.getByLabel("Energía (1–10)").fill("7");
  await page.getByLabel("Estrés (1–10)").fill("3");
  await page.getByLabel(/Nota personal/).fill("Nota que debe conservarse.");
  await page.getByLabel("Añadir un síntoma (opcional)").selectOption("s1");
  await page.getByLabel("Intensidad de Fatiga (0–10)").fill("6");

  const guardar = page.getByRole("button", { name: "Guardar entrada" });
  await guardar.press("Enter");
  const reintentar = page.getByRole("button", { name: "Reintentar limpieza" });
  const estado = page.locator(".formulario-entrada__estado");
  await expect(reintentar).toBeVisible();
  await expect(
    page.locator('[aria-live="polite"]').filter({
      hasText: "No se pudo terminar la limpieza",
    })
  ).toBeVisible();
  await expect(estado).toContainText("Espera un momento");
  expect(db.entradasDiarias).toHaveLength(1);
  expect(db.aparicionesSintomas).toHaveLength(0);

  await reintentar.press("Enter");
  await expect(estado).toContainText("La limpieza sigue pendiente.");
  await expect(estado).toContainText("Espera un momento");
  await expect(estado).toContainText("Reintentar limpieza");
  await expect(estado).toBeFocused();
  await expect(reintentar).toBeEnabled();
  await expect(guardar).toBeDisabled();
  expect(db.entradasDiarias).toHaveLength(1);

  limitarLimpieza = false;
  await reintentar.press("Enter");
  await expect(
    page.locator('[aria-live="polite"]').filter({
      hasText: "Limpieza completada. Ya puedes volver a registrar una entrada.",
    })
  ).toBeFocused();
  await expect(page.getByLabel(/Nota personal/)).toHaveValue(
    "Nota que debe conservarse."
  );
  await expect(page.getByLabel("Intensidad de Fatiga (0–10)")).toHaveValue("6");
  expect(db.entradasDiarias).toHaveLength(0);

  fallarAparicion = false;
  await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
  await expect(
    page.locator('[aria-live="polite"]').filter({
      hasText: "Entrada guardada correctamente.",
    })
  ).toBeVisible();
  expect(db.entradasDiarias).toHaveLength(1);
  expect(db.aparicionesSintomas).toHaveLength(1);
});

test("Medición: rechazar el cambio de fecha conserva la medicación pendiente; aceptarlo la descarta", async ({
  page,
}) => {
  const confirmaciones = prepararConfirmaciones(page);
  const db = await preparar(page);
  db.medicamentos.push({
    id: "m2",
    nombre: "Puntual ficticio",
    dosisPrescritaTexto: "1 unidad",
  });
  await page.goto("/#/nuevo-registro");
  const fecha = page.getByLabel("Fecha", { exact: true });
  await fecha.fill(desplazamiento(2));
  await expect(page.getByLabel("Horas de sueño")).toBeEnabled();
  await page.getByLabel("Horas de sueño").fill("8");
  await page.getByLabel("Energía (1–10)").fill("7");
  await page.getByLabel("Estrés (1–10)").fill("3");
  await page
    .getByLabel("Añadir un medicamento puntual (opcional)")
    .selectOption("m2");
  await page
    .getByRole("checkbox", { name: /Confirmo la toma 1 de Puntual ficticio/ })
    .check();
  await page.getByLabel("Hora de Puntual ficticio, toma 1").fill("10:00");

  confirmaciones.responder(false);
  await fecha.fill(desplazamiento(3));
  // `fill` no garantiza `change`; se dispara una interacción equivalente al salir.
  await fecha.press("Tab");
  await expect(fecha).toHaveValue(desplazamiento(2));
  await expect(page.getByLabel("Hora de Puntual ficticio, toma 1")).toHaveValue(
    "10:00"
  );

  confirmaciones.responder(true);
  await fecha.fill(desplazamiento(3));
  await fecha.press("Tab");
  await expect(fecha).toHaveValue(desplazamiento(3));
  await expect(
    page.getByRole("heading", { name: "Puntual ficticio", exact: true })
  ).toHaveCount(0);
});

test("Duplicado detectado al guardar: no crea otra entrada y ofrece editar la existente", async ({
  page,
}) => {
  const confirmaciones = prepararConfirmaciones(page);
  const db = await preparar(page, { vacio: true });
  await page.goto("/#/nuevo-registro");
  await page.getByLabel("Horas de sueño").fill("8");
  await page.getByLabel("Energía (1–10)").fill("7");
  await page.getByLabel("Estrés (1–10)").fill("3");
  const nota = page.getByLabel(/Nota personal/);
  await nota.fill("Borrador sin guardar.");
  db.entradasDiarias.push({
    id: "entrada-concurrente",
    usuarioId: "auditoria",
    fecha: desplazamiento(0),
    horasSueno: 7,
    nivelEnergia: 6,
    nivelEstres: 4,
    notas: "Entrada concurrente ficticia",
  });
  db.aparicionesSintomas.push({
    id: "sintoma-concurrente",
    entradaId: "entrada-concurrente",
    definicionSintomaId: "historico",
    nombreRegistrado: "Síntoma histórico ficticio",
    intensidad: 4,
  });

  await page.getByRole("button", { name: "Guardar entrada" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Entrada existente" })
  ).toBeVisible();
  const editar = page.getByRole("button", { name: "Editar entrada" });
  await expect(editar).toBeEnabled();
  confirmaciones.responder(false);
  await editar.press("Enter");
  await expect(editar).toBeFocused();
  await expect(nota).toHaveValue("Borrador sin guardar.");
  confirmaciones.responder(true);
  await editar.press("Enter");
  await expect(nota).toHaveValue("Entrada concurrente ficticia");
  expect(db.entradasDiarias).toHaveLength(1);
  expect(db.aparicionesSintomas).toHaveLength(1);
});

test("Navegación y ayuda: menú, accesos contextuales y Contacto repetido", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/inicio");
  const principal = page.getByRole("navigation", { name: "Principal" });
  for (const [nombre, ruta] of [
    ["Inicio", "inicio"],
    ["Historial", "historial"],
    ["Síntomas", "sintomas"],
    ["Medicación", "medicacion"],
    ["Evolución", "evolucion"],
    ["Mi perfil", "perfil"],
  ]) {
    await expect(
      principal.getByRole("link", { name: nombre, exact: true })
    ).toHaveAttribute("href", `#/${ruta}`);
  }

  await page.getByRole("link", { name: /Registrar mi día/ }).press("Enter");
  await expect(page).toHaveURL(/#\/nuevo-registro$/);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Inicio");

  await principal
    .getByRole("link", { name: "Historial", exact: true })
    .press("Enter");
  await page
    .getByRole("link", { name: "Nuevo registro", exact: true })
    .press("Enter");
  await expect(page).toHaveURL(/#\/nuevo-registro$/);
  await page.goBack();

  for (const ancho of [375, 1280]) {
    await page.setViewportSize({ width: ancho, height: 800 });
    await page.goto("/#/perfil");
    const contacto = page.locator(".barra-lateral__contacto");
    await expect(contacto).toBeVisible();
    const orden = await principal.evaluate((nav) => {
      const enlace = document.querySelector(".barra-lateral__contacto");
      const posicion = nav.compareDocumentPosition(enlace);
      return {
        despues: Boolean(posicion & Node.DOCUMENT_POSITION_FOLLOWING),
        enPie: Boolean(enlace.closest(".barra-lateral__pie")),
      };
    });
    expect(orden).toEqual({ despues: true, enPie: true });
  }

  await page.locator(".barra-lateral__contacto").press("Enter");
  await expect(page).toHaveURL(/#\/contacto$/);
  await page
    .getByRole("link", { name: /Consulta tus mensajes enviados/ })
    .first()
    .press("Enter");
  await expect(page).toHaveURL(/#\/mensajes$/);

  await page.evaluate(() => sessionStorage.removeItem("usuarioActivo"));
  for (const ruta of ["login", "registro"]) {
    await page.goto(`/#/${ruta}`);
    const ayuda = page.getByRole("link", {
      name: "Ayuda y contacto",
      exact: true,
    });
    await expect(ayuda).toBeVisible();
    const ordenPie = await page.evaluate(() => {
      const enlace = [...document.querySelectorAll("a")].find((item) =>
        item.textContent.trim().startsWith("Ayuda y contacto")
      );
      return Boolean(enlace?.closest("footer"));
    });
    expect(ordenPie).toBe(true);
  }
});

test("Contacto: un fallo conserva los datos y las cookies separan invitado y cuenta", async ({
  page,
}) => {
  let fallarEnvio = true;
  await preparar(page, {
    sesion: false,
    falla: (url, peticion) =>
      fallarEnvio &&
      peticion.method() === "POST" &&
      url.pathname === "/mensajes",
  });
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Persona invitada");
  await page.getByLabel("Correo electrónico").fill("invitada@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  const mensaje = page.getByRole("textbox", { name: "Mensaje" });
  await mensaje.fill("Mensaje que debe conservarse tras un fallo ficticio.");
  const enviar = page.getByRole("button", { name: "Enviar mensaje" });
  await enviar.press("Enter");
  await expect(page.locator("#estado-contacto")).toHaveText(
    /no se pudo confirmar/i
  );
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(
    "Persona invitada"
  );
  await expect(mensaje).toHaveValue(
    "Mensaje que debe conservarse tras un fallo ficticio."
  );

  fallarEnvio = false;
  await enviar.press("Enter");
  await expect(page.locator("#estado-contacto")).toHaveText(
    "Tu mensaje se ha guardado correctamente."
  );

  await page.goto("/#/login");
  await page.getByLabel("Nombre de usuario").fill("prueba");
  await page.getByLabel("Correo electrónico").fill("prueba@example.test");
  await page.getByRole("button", { name: "Iniciar sesión" }).press("Enter");
  await expect(page).toHaveURL(/#\/inicio$/);
  await page.goto("/#/contacto");
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue("");
  await page.getByLabel("Nombre", { exact: true }).fill("Persona de la cuenta");
  await page.getByLabel("Correo electrónico").fill("cuenta@example.test");

  await page.evaluate(() => sessionStorage.removeItem("usuarioActivo"));
  await page.reload();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(
    "Persona invitada"
  );
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(
    "invitada@example.test"
  );
});

test("Contacto: reabrir reutiliza nombre y correo sin reintroducir el mensaje", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Persona recordada");
  await page.getByLabel("Correo electrónico").fill("recordada@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  await page
    .getByRole("textbox", { name: "Mensaje" })
    .fill("Mensaje ficticio para comprobar la reutilización.");
  await page.getByRole("button", { name: "Enviar mensaje" }).press("Enter");
  await expect(page.locator("#estado-contacto")).toHaveText(
    "Tu mensaje se ha guardado correctamente."
  );
  const cookie = await page.context().cookies("http://127.0.0.1:5531");
  expect(cookie.some((item) => item.name === "syntia_contacto_invitado")).toBe(
    true
  );

  await page.reload();
  await expect(page.getByLabel("Nombre", { exact: true })).toHaveValue(
    "Persona recordada"
  );
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(
    "recordada@example.test"
  );
  await expect(page.getByRole("textbox", { name: "Mensaje" })).toHaveValue("");
});
