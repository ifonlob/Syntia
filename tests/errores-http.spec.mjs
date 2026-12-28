import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

const mensajesPorEstado = {
  400: /solicitud no es válida/i,
  401: /sesión no es válida/i,
  403: /permiso/i,
  404: /no se encontró/i,
  409: /conflicto/i,
  422: /datos no son válidos/i,
  429: /demasiadas solicitudes/i,
  500: /servidor devolvió un error/i,
  502: /servidor no está disponible/i,
  503: /servidor no está disponible/i,
};

test("Errores HTTP: clasifica estados sin exponer la URL ni los parámetros", async ({
  page,
}) => {
  await preparar(page);
  let estado = 500;
  await page.route("http://localhost:3000/usuarios**", async (route) => {
    await route.fulfill({ status: estado, body: "{}" });
  });
  await page.goto("/#/inicio");
  for (const [status, patron] of Object.entries(mensajesPorEstado)) {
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
    expect(error, status).toMatchObject({ status: Number(status) });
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
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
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
