import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const mensajesPorEstado = {
  400: [/solicitud no es válida/i, "solicitud-invalida", false, false],
  401: [/sesión no es válida/i, "sesion-invalida", false, false],
  403: [/permiso/i, "sin-permiso", false, false],
  404: [/no se encontró/i, "no-encontrado", false, false],
  409: [/conflicto/i, "conflicto", false, false],
  422: [/datos no son válidos/i, "datos-invalidos", false, false],
  429: [/demasiadas solicitudes/i, "demasiadas-solicitudes", true, false],
  500: [/servidor devolvió un error/i, "error-servidor", true, false],
  502: [/servidor no está disponible/i, "servidor-no-disponible", true, false],
  503: [/servidor no está disponible/i, "servidor-no-disponible", true, false],
};

test("Un 202 no confirma las escrituras aunque devuelva los datos enviados", async ({
  page,
}) => {
  await preparar(page);
  await page.route("http://localhost:3000/mensajes**", (route) =>
    route.fulfill({ status: 202, json: route.request().postDataJSON() })
  );
  await page.goto("/#/inicio");
  const errores = await page.evaluate(async () => {
    const { solicitarRespuesta, leerJson } =
      await import("/assets/js/peticiones.js");
    const resultados = [];
    for (const metodo of ["POST", "PATCH", "PUT"]) {
      const contexto = { metodo, coleccion: "mensajes" };
      try {
        const respuesta = await solicitarRespuesta(
          "http://localhost:3000/mensajes/msg",
          { method: metodo, body: JSON.stringify({ id: "msg" }) },
          contexto
        );
        await leerJson(respuesta, contexto, "object-id");
        resultados.push(null);
      } catch (error) {
        resultados.push({
          metodo: error.metodo,
          status: error.status,
          codigo: error.codigo,
          resultadoIncierto: error.resultadoIncierto,
        });
      }
    }
    return resultados;
  });
  expect(errores).toEqual(
    ["POST", "PATCH", "PUT"].map((metodo) => ({
      metodo,
      status: 202,
      codigo: "respuesta-invalida",
      resultadoIncierto: metodo === "POST",
    }))
  );
});

test("Un DELETE redirigido no toma un GET 204 por confirmación", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/inicio");
  const peticiones = [];
  const servidor = createServer((peticion, respuesta) => {
    respuesta.setHeader("Access-Control-Allow-Origin", "*");
    respuesta.setHeader("Access-Control-Allow-Methods", "DELETE");
    if (peticion.method === "OPTIONS") {
      respuesta.writeHead(204).end();
      return;
    }
    peticiones.push(`${peticion.method} ${peticion.url}`);
    if (peticion.url === "/mensajes/msg") {
      respuesta.writeHead(303, { Location: "/confirmacion" }).end();
    } else {
      respuesta.writeHead(204).end();
    }
  });
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  try {
    const url = `http://127.0.0.1:${servidor.address().port}/mensajes/msg`;
    const error = await page.evaluate(async (url) => {
      const { solicitarRespuesta, validarRespuestaBorrado } =
        await import("/assets/js/peticiones.js");
      try {
        const respuesta = await solicitarRespuesta(
          url,
          { method: "DELETE" },
          { metodo: "DELETE", coleccion: "mensajes" }
        );
        await validarRespuestaBorrado(respuesta, "mensajes");
        return null;
      } catch (error) {
        return error.codigo;
      }
    }, url);
    expect({ error, peticiones }).toEqual({
      error: "respuesta-invalida",
      peticiones: ["DELETE /mensajes/msg"],
    });
  } finally {
    servidor.close();
  }
});

test("Mensajes: un DELETE 429 pide esperar y conserva la tarjeta hasta el reintento", async ({
  page,
}) => {
  const db = await preparar(page);
  const original = { ...db.mensajes[0] };
  let borrados = 0;
  await page.route("http://localhost:3000/mensajes/msg", async (route) => {
    if (route.request().method() === "DELETE") {
      borrados++;
      if (borrados === 1) return route.fulfill({ status: 429 });
    }
    await route.fallback();
  });
  page.on("dialog", async (dialogo) => dialogo.accept());
  await page.goto("/#/mensajes");

  const borrar = page.getByRole("button", { name: /^Borrar mensaje:/ });
  const estado = page.locator("#estado-seccion");
  await borrar.press("Enter");
  await expect(estado).toHaveText(
    "Se han enviado demasiadas solicitudes. Espera un momento y vuelve a intentarlo."
  );
  await expect(estado).toHaveAttribute("aria-live", "polite");
  await expect(page.getByText(original.mensaje, { exact: true })).toBeVisible();
  await expect(borrar).toBeEnabled();
  await expect(borrar).toBeFocused();
  expect(borrados).toBe(1);
  expect(db.mensajes).toEqual([original]);

  await borrar.press("Enter");
  await expect(estado).toHaveText("Mensaje borrado.");
  await expect(borrar).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  expect(borrados).toBe(2);
  expect(db.mensajes).toHaveLength(0);
});

test("Mensajes: un DELETE 404 mantiene el aviso de recargar el listado", async ({
  page,
}) => {
  const db = await preparar(page);
  page.on("dialog", async (dialogo) => dialogo.accept());
  await page.goto("/#/mensajes");
  const borrar = page.getByRole("button", { name: /^Borrar mensaje:/ });
  await expect(borrar).toBeVisible();
  db.mensajes.splice(0, 1);

  await borrar.press("Enter");
  await expect(page.locator("#estado-seccion")).toHaveText(
    "El mensaje ya no existe. Recarga la página para actualizar el listado."
  );
  await expect(borrar).toBeEnabled();
  await expect(borrar).toBeFocused();
});

for (const confirmacion of [200, 204]) {
  test(`Mensajes: rechaza el HTML de un proxy y admite el borrado ${confirmacion}`, async ({
    page,
  }) => {
    const db = await preparar(page);
    let proxy = true;
    await page.route("http://localhost:3000/mensajes/msg", async (route) => {
      if (route.request().method() !== "DELETE") return route.fallback();
      if (proxy) {
        return route.fulfill({
          status: 200,
          contentType: "text/html",
          body: "<!doctype html><title>Página del proxy</title>",
        });
      }
      if (confirmacion === 204) {
        db.mensajes.splice(0, 1);
        return route.fulfill({ status: 204 });
      }
      await route.fallback();
    });
    page.on("dialog", async (dialogo) => dialogo.accept());
    await page.goto("/#/mensajes");

    const borrar = page.getByRole("button", { name: /^Borrar mensaje:/ });
    const estado = page.locator("#estado-seccion");
    await borrar.press("Enter");
    await expect(estado).toHaveText("La respuesta del servidor no es válida.");
    await expect(borrar).toBeEnabled();
    await expect(borrar).toBeFocused();
    expect(db.mensajes.map(({ id }) => id)).toEqual(["msg"]);

    proxy = false;
    await borrar.press("Enter");
    await expect(estado).toHaveText("Mensaje borrado.");
    await expect(borrar).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    expect(db.mensajes).toHaveLength(0);
  });
}

for (const caso of [
  { titulo: "cancelación", codigo: "cancelada" },
  { titulo: "corte de conexión", codigo: "red" },
]) {
  test(`La lectura parcial del cuerpo JSON distingue ${caso.titulo}`, async ({
    page,
  }) => {
    await preparar(page);
    await page.goto("/#/inicio");

    const conexiones = new Map();
    const servidor = createServer((peticion, respuesta) => {
      conexiones.set(peticion.method, respuesta);
      respuesta.writeHead(peticion.method === "GET" ? 200 : 201, {
        "Access-Control-Allow-Origin": "*",
        "Content-Type": "application/json",
        "Content-Length": "32",
      });
      respuesta.write('{"id":');
    });
    servidor.listen(0, "127.0.0.1");
    await once(servidor, "listening");

    const url = `http://127.0.0.1:${servidor.address().port}/mensajes`;
    const cancelar = caso.codigo === "cancelada";
    try {
      await page.exposeFunction("cortarRespuesta", (metodo) => {
        conexiones.get(metodo).destroy();
      });
      const errores = await page.evaluate(
        async ({ url, cancelar }) => {
          const { leerJson } = await import("/assets/js/peticiones.js");
          const resultados = [];
          for (const metodo of ["GET", "POST"]) {
            const controlador = new AbortController();
            const respuesta = await fetch(url, {
              method: metodo,
              signal: controlador.signal,
            });
            const lectura = leerJson(
              respuesta,
              { metodo, coleccion: "mensajes" },
              "object-id"
            );
            try {
              if (cancelar) controlador.abort();
              await Promise.all([
                lectura,
                cancelar ? undefined : window.cortarRespuesta(metodo),
              ]);
              resultados.push(null);
            } catch (error) {
              resultados.push({
                codigo: error.codigo,
                esCancelacion: error.esCancelacion,
                metodo: error.metodo,
                coleccion: error.coleccion,
                operacion: error.operacion,
                reintentable: error.reintentable,
                resultadoIncierto: error.resultadoIncierto,
              });
            }
          }
          return resultados;
        },
        { url, cancelar }
      );

      expect(errores).toEqual([
        {
          codigo: caso.codigo,
          esCancelacion: cancelar,
          metodo: "GET",
          coleccion: "mensajes",
          operacion: "lectura",
          reintentable: !cancelar,
          resultadoIncierto: false,
        },
        {
          codigo: caso.codigo,
          esCancelacion: cancelar,
          metodo: "POST",
          coleccion: "mensajes",
          operacion: "escritura",
          reintentable: false,
          resultadoIncierto: true,
        },
      ]);
    } finally {
      servidor.close();
      servidor.closeAllConnections();
    }
  });
}

test("Errores HTTP: clasifica estados sin exponer la URL ni los parámetros", async ({
  page,
}) => {
  await preparar(page);
  let estado = 500;
  await page.route("http://localhost:3000/usuarios**", async (route) => {
    await route.fulfill({ status: estado, body: "{}" });
  });
  await page.goto("/#/inicio");
  for (const [
    status,
    [patron, codigo, reintentable, incierto],
  ] of Object.entries(mensajesPorEstado)) {
    estado = Number(status);
    const error = await page.evaluate(async () => {
      const { obtenerTodos } = await import("/assets/js/almacen.js");
      try {
        await obtenerTodos("usuarios", { email: "secreto@example.test" });
        return null;
      } catch (error) {
        return {
          mensaje: error.message,
          codigo: error.codigo,
          status: error.status,
          reintentable: error.reintentable,
          resultadoIncierto: error.resultadoIncierto,
          textoCompleto: JSON.stringify(error),
        };
      }
    });
    expect(error, status).toMatchObject({
      status: Number(status),
      codigo,
      reintentable,
      resultadoIncierto: incierto,
    });
    expect(error.mensaje, status).toMatch(patron);
    expect(error.textoCompleto, status).not.toContain("secreto@example.test");
    expect(error.textoCompleto, status).not.toContain("localhost");
  }
});

test("Red, JSON inválido y forma inesperada se distinguen de un HTTP", async ({
  page,
}) => {
  await preparar(page);
  let modo = "red";
  await page.route("http://localhost:3000/usuarios**", async (route) => {
    if (modo === "red") return route.abort("failed");
    if (modo === "json") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "esto-no-es-json",
      });
    }
    const cuerpos = {
      forma: "{}",
      "array-nulo": "[null]",
      "array-sin-id": "[{}]",
      "id-falso": '{"id":false}',
      "id-otro": '{"id":"otro"}',
    };
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: cuerpos[modo] ?? "{}",
    });
  });
  await page.goto("/#/inicio");
  const leer = () =>
    page.evaluate(async () => {
      const { obtenerTodos } = await import("/assets/js/almacen.js");
      try {
        await obtenerTodos("usuarios");
        return null;
      } catch (error) {
        return {
          mensaje: error.message,
          codigo: error.codigo,
          status: error.status,
          reintentable: error.reintentable,
        };
      }
    });

  await expect.poll(async () => (await leer()).codigo).toBe("red");
  modo = "json";
  await expect
    .poll(async () => (await leer()).codigo)
    .toBe("respuesta-invalida");
  modo = "forma";
  const forma = await leer();
  expect(forma).toMatchObject({
    codigo: "respuesta-invalida",
    status: 200,
    reintentable: true,
  });
  expect(forma.mensaje).toMatch(/respuesta del servidor no es válida/i);

  const porId = await page.evaluate(async () => {
    const { obtenerPorId } = await import("/assets/js/almacen.js");
    try {
      await obtenerPorId("usuarios", "auditoria");
      return null;
    } catch (error) {
      return { codigo: error.codigo, status: error.status };
    }
  });
  expect(porId).toEqual({ codigo: "respuesta-invalida", status: 200 });

  modo = "array-nulo";
  expect(await leer()).toMatchObject({ codigo: "respuesta-invalida" });
  modo = "array-sin-id";
  expect(await leer()).toMatchObject({ codigo: "respuesta-invalida" });
  for (const modoId of ["id-falso", "id-otro"]) {
    modo = modoId;
    const invalido = await page.evaluate(async () => {
      const { obtenerPorId } = await import("/assets/js/almacen.js");
      try {
        await obtenerPorId("usuarios", "auditoria");
        return null;
      } catch (error) {
        return error.codigo;
      }
    });
    expect(invalido, modoId).toBe("respuesta-invalida");
  }
});

test("Escritura con respuesta perdida: resultado incierto y no reintentable a ciegas", async ({
  page,
}) => {
  await preparar(page);
  await page.route("http://localhost:3000/mensajes", async (route) => {
    if (route.request().method() === "POST") return route.abort("failed");
    await route.fallback();
  });
  await page.goto("/#/inicio");
  const error = await page.evaluate(async () => {
    const { crear } = await import("/assets/js/almacen.js");
    try {
      await crear("mensajes", { mensaje: "ficticio" });
      return null;
    } catch (error) {
      return {
        mensaje: error.message,
        codigo: error.codigo,
        reintentable: error.reintentable,
        resultadoIncierto: error.resultadoIncierto,
      };
    }
  });
  expect(error).toMatchObject({
    codigo: "red",
    reintentable: false,
    resultadoIncierto: true,
  });
  expect(error.mensaje).toMatch(/no se pudo confirmar/i);
});

test("Perfil: un 503 se anuncia como servidor caído y el reintento conserva el foco", async ({
  page,
}) => {
  let fallar = true;
  await preparar(page, {
    falla: (url, peticion) =>
      fallar &&
      peticion.method() === "GET" &&
      url.pathname === "/usuarios/auditoria",
  });
  await page.route(
    "http://localhost:3000/usuarios/auditoria",
    async (route) => {
      if (fallar) return route.fulfill({ status: 503, body: "{}" });
      await route.fallback();
    }
  );
  await page.goto("/#/perfil");
  await expect(
    page.locator('[aria-live="polite"]').filter({
      hasText: "servidor no está disponible",
    })
  ).toBeVisible();
  fallar = false;
  const reintentar = page.getByRole("button", { name: "Reintentar" });
  await reintentar.focus();
  await reintentar.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Mi perfil", exact: true })
  ).toBeFocused();
});

test("Perfil: un 503 con el cuerpo abierto permite reintentar sin esperar su cierre", async ({
  page,
}) => {
  await preparar(page);
  const servidor = createServer((_peticion, respuesta) => {
    respuesta.writeHead(503, {
      "Access-Control-Allow-Origin": "*",
      "Content-Type": "text/plain",
    });
    respuesta.flushHeaders();
    // El servidor no envía el cuerpo ni completa la respuesta.
  });
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");

  const url = `http://127.0.0.1:${servidor.address().port}/usuarios/auditoria`;
  try {
    await page.route(
      "http://localhost:3000/usuarios/auditoria",
      (route) =>
        route.fulfill({
          status: 307,
          headers: { Location: url, "Access-Control-Allow-Origin": "*" },
        }),
      { times: 1 }
    );
    const recibido = page.waitForResponse(
      (respuesta) => respuesta.url() === url && respuesta.status() === 503
    );
    await page.goto("/#/perfil");
    await recibido;

    await expect(
      page.locator('[aria-live="polite"]').filter({
        hasText: "servidor no está disponible",
      })
    ).toBeVisible();
    const reintentar = page.getByRole("button", { name: "Reintentar" });
    await expect(reintentar).toBeEnabled();
    await reintentar.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Mi perfil", exact: true })
    ).toBeFocused();
    await expect(
      page.getByRole("button", { name: "Eliminar cuenta" })
    ).toBeVisible();
    await expect(page.getByText("Cargando…", { exact: true })).toHaveCount(0);
  } finally {
    servidor.close();
    servidor.closeAllConnections();
  }
});

test("Contacto: un 429 avisa de la espera y permite reintentar sin duplicar", async ({
  page,
}) => {
  const db = await preparar(page, { sesion: false });
  let limitar = true;
  let envios = 0;
  await page.route("http://localhost:3000/mensajes", async (route) => {
    if (route.request().method() === "POST") {
      envios++;
      if (limitar) return route.fulfill({ status: 429 });
    }
    await route.fallback();
  });
  await page.goto("/#/contacto");
  const nombre = page.getByLabel("Nombre", { exact: true });
  const correo = page.getByLabel("Correo electrónico");
  const motivo = page.getByLabel("Motivo");
  const mensaje = page.getByRole("textbox", { name: "Mensaje" });
  const enviar = page.getByRole("button", { name: "Enviar mensaje" });
  const estado = page.locator("#estado-contacto");
  const texto = "Mensaje ficticio para reintentar después de esperar.";
  await nombre.fill("Persona ficticia");
  await correo.fill("espera@example.test");
  await motivo.selectOption("otra-consulta");
  await mensaje.fill(texto);
  const cantidadInicial = db.mensajes.length;

  await enviar.press("Enter");
  await expect(estado).toHaveText(
    "Se han enviado demasiadas solicitudes. Espera un momento y vuelve a intentarlo."
  );
  await expect(estado).toHaveAttribute("aria-live", "polite");
  await expect(estado).toBeFocused();
  await expect(nombre).toHaveValue("Persona ficticia");
  await expect(correo).toHaveValue("espera@example.test");
  await expect(motivo).toHaveValue("otra-consulta");
  await expect(mensaje).toHaveValue(texto);
  await expect(mensaje).toBeEditable();
  await expect(enviar).toBeEnabled();
  expect(envios).toBe(1);
  expect(db.mensajes).toHaveLength(cantidadInicial);

  limitar = false;
  await enviar.press("Enter");
  await expect(estado).toHaveText("Tu mensaje se ha guardado correctamente.");
  expect(envios).toBe(2);
  expect(db.mensajes).toHaveLength(cantidadInicial + 1);
  expect(db.mensajes.at(-1)).toMatchObject({
    nombre: "Persona ficticia",
    email: "espera@example.test",
    motivo: "otra-consulta",
    mensaje: texto,
  });
});

test("Contacto: una escritura incierta conserva los campos y avisa antes de reenviar", async ({
  page,
}) => {
  let fallar = true;
  const db = await preparar(page, { sesion: false });
  await page.route("http://localhost:3000/mensajes", async (route) => {
    if (fallar && route.request().method() === "POST") {
      return route.abort("failed");
    }
    await route.fallback();
  });
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Persona ficticia");
  await page.getByLabel("Correo electrónico").fill("persona@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  const mensaje = page.getByRole("textbox", { name: "Mensaje" });
  await mensaje.fill("Mensaje ficticio que debe conservarse.");
  await page.getByRole("button", { name: "Enviar mensaje" }).press("Enter");
  const estado = page.locator("#estado-contacto");
  await expect(estado).toHaveText(/no se pudo confirmar/i);
  await expect(estado).toBeFocused();
  await expect(mensaje).toHaveValue("Mensaje ficticio que debe conservarse.");
  expect(db.mensajes).toHaveLength(1);

  fallar = false;
  await page.getByRole("button", { name: "Enviar mensaje" }).press("Enter");
  await expect(estado).toHaveText("Tu mensaje se ha guardado correctamente.");
  expect(db.mensajes).toHaveLength(2);
});
