import { request } from "node:http";
import { test, expect } from "@playwright/test";
import demo from "../scripts/demostracion.cjs";

const cuenta = {
  nombreUsuario: "Cuenta ficticia",
  email: "cuenta@example.test",
  password: "Ficticio-21",
  fechaNacimiento: "1990-01-01",
  aceptaCondiciones: true,
};

async function conDemo(comprobar) {
  const servidor = await demo.arrancarDemostracion({ puerto: 0 });
  try {
    await comprobar(`http://127.0.0.1:${servidor.address().port}`, servidor);
  } finally {
    await new Promise((resolver) => {
      servidor.close(resolver);
      servidor.closeAllConnections();
    });
  }
}

const enviar = (origen, ruta, dato, opciones = {}) =>
  fetch(origen + ruta, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dato),
    ...opciones,
  });

test("Auth: el registro crea la cuenta sin exponer la contraseña ni derivados", async () => {
  await conDemo(async (origen, servidor) => {
    const respuesta = await enviar(origen, "/api/auth/registro", cuenta);
    expect(respuesta.status).toBe(201);
    const creada = await respuesta.json();
    expect(creada).toMatchObject({
      nombreUsuario: cuenta.nombreUsuario,
      email: cuenta.email,
    });
    expect(JSON.stringify(creada)).not.toContain(cuenta.password);
    expect(creada).not.toHaveProperty("password");
    expect(creada).not.toHaveProperty("passwordHash");
    expect(creada).not.toHaveProperty("sal");

    const volcado = JSON.stringify(servidor.db.getState());
    expect(volcado).not.toContain(cuenta.password);

    const repetido = await enviar(origen, "/api/auth/registro", cuenta);
    expect(repetido.status).toBe(409);
    expect(await repetido.json()).toEqual({});
  });
});

test("Auth: contraseña incorrecta y correo inexistente reciben la misma respuesta sin sesión", async () => {
  await conDemo(async (origen) => {
    expect((await enviar(origen, "/api/auth/registro", cuenta)).status).toBe(
      201
    );
    for (const intento of [
      { email: cuenta.email, password: "Incorrecta-21" },
      { email: "ausente@example.test", password: "Ficticio-21" },
    ]) {
      const respuesta = await enviar(origen, "/api/auth/login", intento);
      expect(respuesta.status).toBe(401);
      expect(await respuesta.json()).toEqual({});
      expect(respuesta.headers.get("set-cookie") ?? "").not.toContain(
        "syntia_sesion="
      );
    }
  });
});

test("Auth: el login correcto emite cookie HttpOnly y /me devuelve solo la identidad pública", async () => {
  await conDemo(async (origen) => {
    expect((await enviar(origen, "/api/auth/registro", cuenta)).status).toBe(
      201
    );

    const sinSesion = await fetch(`${origen}/api/auth/me`);
    expect(sinSesion.status).toBe(401);

    const login = await enviar(origen, "/api/auth/login", {
      email: cuenta.email,
      password: cuenta.password,
    });
    expect(login.status).toBe(200);
    const cookie = login.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("syntia_sesion=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");

    const yo = await (await login.json()).id;
    const me = await fetch(`${origen}/api/auth/me`, {
      headers: { Cookie: cookie.split(";")[0] },
    });
    expect(me.status).toBe(200);
    const identidad = await me.json();
    expect(identidad.id).toBe(yo);
    expect(identidad.email).toBe(cuenta.email);
    expect(JSON.stringify(identidad)).not.toContain(cuenta.password);
    expect(identidad).not.toHaveProperty("passwordHash");
  });
});

test("Auth: el logout revoca solo esa sesión y limpia la cookie", async () => {
  await conDemo(async (origen) => {
    expect((await enviar(origen, "/api/auth/registro", cuenta)).status).toBe(
      201
    );
    const login = async () =>
      (
        await enviar(origen, "/api/auth/login", {
          email: cuenta.email,
          password: cuenta.password,
        })
      ).headers
        .get("set-cookie")
        .split(";")[0];
    const primera = await login();
    const segunda = await login();
    expect(segunda).not.toBe(primera);

    const sinSesion = await fetch(`${origen}/api/auth/logout`, {
      method: "POST",
    });
    expect(sinSesion.status).toBe(401);

    const salida = await fetch(`${origen}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: primera },
    });
    expect(salida.status).toBe(200);
    expect(await salida.json()).toEqual({});
    expect(salida.headers.get("set-cookie") ?? "").toContain("Max-Age=0");

    const reutilizada = await fetch(`${origen}/api/auth/me`, {
      headers: { Cookie: primera },
    });
    expect(reutilizada.status).toBe(401);

    const otraSesion = await fetch(`${origen}/api/auth/me`, {
      headers: { Cookie: segunda },
    });
    expect(otraSesion.status).toBe(200);
  });
});

async function registrarYEntrar(origen, sufijo) {
  const datos = {
    ...cuenta,
    nombreUsuario: `Cuenta ${sufijo}`,
    email: `cuenta-${sufijo}@example.test`,
  };
  const registro = await enviar(origen, "/api/auth/registro", datos);
  expect(registro.status).toBe(201);
  const id = (await registro.json()).id;
  const login = await enviar(origen, "/api/auth/login", {
    email: datos.email,
    password: datos.password,
  });
  expect(login.status).toBe(200);
  return { id, cookie: login.headers.get("set-cookie").split(";")[0] };
}

test("Autorización: una cuenta no lee ni modifica recursos de otra y el servidor impone el propietario al crear", async () => {
  await conDemo(async (origen, servidor) => {
    const a = await registrarYEntrar(origen, "a");
    const b = await registrarYEntrar(origen, "b");
    const semilla = structuredClone(servidor.db.getState());
    const ajena = semilla.entradasDiarias.find(
      ({ usuarioId }) => usuarioId === "demo-bruno"
    );
    const conCookie = (opciones = {}) => ({
      headers: { "Content-Type": "application/json", Cookie: a.cookie },
      ...opciones,
    });

    expect(
      (await fetch(`${origen}/api/entradasDiarias/${ajena.id}`, conCookie()))
        .status
    ).toBe(403);
    expect(
      (
        await fetch(`${origen}/api/entradasDiarias/${ajena.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Cookie: a.cookie },
          body: JSON.stringify({ notas: "Cambio ajeno" }),
        })
      ).status
    ).toBe(403);
    expect(
      (
        await fetch(`${origen}/api/entradasDiarias/${ajena.id}`, {
          method: "DELETE",
          headers: { Cookie: a.cookie },
        })
      ).status
    ).toBe(403);
    expect(
      (
        await fetch(
          `${origen}/api/entradasDiarias?usuarioId=demo-bruno`,
          conCookie()
        )
      ).status
    ).toBe(403);
    expect(
      (
        await fetch(`${origen}/api/tomasMedicacion`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: a.cookie },
          body: JSON.stringify({
            id: "toma-ajena",
            entradaId: ajena.id,
            medicamentoId: "demo-medicamento",
          }),
        })
      ).status
    ).toBe(403);

    const creada = await fetch(`${origen}/api/entradasDiarias`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: a.cookie },
      body: JSON.stringify({
        id: "entrada-autorizacion",
        usuarioId: b.id,
        fecha: "2020-01-01",
      }),
    });
    expect(creada.status).toBe(201);
    expect((await creada.json()).usuarioId).toBe(a.id);

    const loginBruno = await enviar(origen, "/api/auth/login", {
      email: "bruno@example.test",
      password: "Demo-Bruno-21",
    });
    const intacta = await (
      await fetch(`${origen}/api/entradasDiarias/${ajena.id}`, {
        headers: {
          Cookie: loginBruno.headers.get("set-cookie").split(";")[0],
        },
      })
    ).json();
    expect(intacta.notas).toBe(ajena.notas);
  });
});

test("Autorización: sin cookie o con token inválido no hay acceso a recursos protegidos", async () => {
  await conDemo(async (origen) => {
    for (const [ruta, opciones] of [
      ["/api/entradasDiarias", {}],
      ["/api/usuarios", {}],
      ["/api/db", {}],
      [
        "/api/entradasDiarias",
        { headers: { Cookie: "syntia_sesion=no-reconocida" } },
      ],
    ]) {
      expect((await fetch(origen + ruta, opciones)).status, ruta).toBe(401);
    }
    const escritura = await enviar(
      origen,
      "/api/entradasDiarias",
      { id: "sin-sesion", usuarioId: "demo-alba", fecha: "2020-01-01" },
      { headers: {} }
    );
    expect(escritura.status).toBe(401);

    const anonimo = await enviar(origen, "/api/mensajes", {
      id: "mensaje-anonimo",
      nombre: "Anónimo ficticio",
      email: "anonimo@example.test",
      motivo: "otra-consulta",
      mensaje: "Mensaje ficticio sin sesión para probar el alta pública.",
    });
    expect(anonimo.status).toBe(201);
    expect((await anonimo.json()).usuarioId).toBeUndefined();
  });
});

test("Demo: las cuentas semilla pueden iniciar sesión con su contraseña ficticia", async () => {
  await conDemo(async (origen) => {
    const login = await enviar(origen, "/api/auth/login", {
      email: "alba@example.test",
      password: "Demo-Alba-21",
    });
    expect(login.status).toBe(200);
    expect((await login.json()).id).toBe("demo-alba");
  });
});

test("SPA: el login con contraseña vacía no alcanza el flujo heredado en la demo", async ({
  page,
}) => {
  await conDemo(async (origen) => {
    const usuariosPedidas = [];
    page.on("request", (peticion) => {
      if (peticion.url().includes("/api/usuarios"))
        usuariosPedidas.push(peticion.url());
    });
    await page.goto(`${origen}/#/login`);
    await page.getByLabel("Nombre de usuario").fill("Demo Alba");
    await page.getByLabel("Correo electrónico").fill("alba@example.test");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page.locator("#estado-login")).toContainText("contraseña", {
      timeout: 3000,
    });
    expect(page.url()).toContain("#/login");
    expect(usuariosPedidas).toEqual([]);
    expect(
      await page.evaluate(() => sessionStorage.getItem("usuarioActivo"))
    ).toBeNull();
  });
});

test("Fallback: con cookie inexistente, válida, inválida o revocada, GET /usuarios nunca autentica", async () => {
  await conDemo(async (origen) => {
    const ruta =
      "/api/usuarios?nombreUsuario=Demo+Alba&email=alba%40example.test";
    const login = await enviar(origen, "/api/auth/login", {
      email: "alba@example.test",
      password: "Demo-Alba-21",
    });
    const valida = login.headers.get("set-cookie").split(";")[0];
    for (const [nombre, cookie] of [
      ["sin cookie", undefined],
      ["válida (listado bloqueado)", valida],
      ["inválida", "syntia_sesion=no-reconocida"],
    ]) {
      const respuesta = await fetch(origen + ruta, {
        headers: cookie ? { Cookie: cookie } : {},
      });
      expect(respuesta.status, nombre).toBe(
        nombre.startsWith("válida") ? 403 : 401
      );
      expect(respuesta.headers.get("set-cookie") ?? "", nombre).not.toContain(
        "syntia_sesion="
      );
    }
    const salida = await fetch(`${origen}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: valida },
    });
    expect(salida.status).toBe(200);
    for (const nombre of ["revocada"]) {
      const respuesta = await fetch(origen + ruta, {
        headers: { Cookie: valida },
      });
      expect(respuesta.status, nombre).toBe(401);
      expect(respuesta.headers.get("set-cookie") ?? "", nombre).not.toContain(
        "syntia_sesion="
      );
    }
  });
});

test("CSRF: un Origin ajeno no puede login, logout ni escribir aunque presente la cookie", async () => {
  await conDemo(async (origen) => {
    const loginAjeno = await fetch(`${origen}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({
        email: "alba@example.test",
        password: "Demo-Alba-21",
      }),
    });
    expect(loginAjeno.status).toBe(403);
    expect(loginAjeno.headers.get("set-cookie") ?? "").not.toContain(
      "syntia_sesion="
    );

    const login = await enviar(origen, "/api/auth/login", {
      email: "alba@example.test",
      password: "Demo-Alba-21",
    });
    const cookie = login.headers.get("set-cookie").split(";")[0];

    const escrituraAjena = await fetch(`${origen}/api/entradasDiarias`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        Origin: "https://evil.example",
      },
      body: JSON.stringify({
        id: "csrf-entrada",
        usuarioId: "demo-alba",
        fecha: "2020-01-01",
      }),
    });
    expect(escrituraAjena.status).toBe(403);

    const logoutAjeno = await fetch(`${origen}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookie, Origin: "https://evil.example" },
    });
    expect(logoutAjeno.status).toBe(403);
    const me = await fetch(`${origen}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    expect(me.status).toBe(200);
  });
});

test("Auditoría: /db está cerrado incluso con sesión válida", async () => {
  await conDemo(async (origen) => {
    const { cookie } = await registrarYEntrar(origen, "db");
    const respuesta = await fetch(`${origen}/api/db`, {
      headers: { Cookie: cookie },
    });
    expect(respuesta.status).toBe(403);
    expect(await respuesta.json()).toEqual({});
  });
});

test("Auditoría: el alta anónima de mensajes elimina un usuarioId forjado", async () => {
  await conDemo(async (origen) => {
    const creada = await enviar(origen, "/api/mensajes", {
      id: "mensaje-falsificado",
      usuarioId: "demo-alba",
      nombre: "Anónimo ficticio",
      email: "anonimo@example.test",
      motivo: "otra-consulta",
      mensaje: "Mensaje ficticio sin sesión con propietario forjado.",
    });
    expect(creada.status).toBe(201);
    expect((await creada.json()).usuarioId).toBeUndefined();
    const login = await enviar(origen, "/api/auth/login", {
      email: "alba@example.test",
      password: "Demo-Alba-21",
    });
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const visibles = await (
      await fetch(`${origen}/api/mensajes`, { headers: { Cookie: cookie } })
    ).json();
    expect(visibles.some(({ id }) => id === "mensaje-falsificado")).toBe(false);
  });
});

test("Auditoría: duplicados insensibles a mayúsculas y PATCH propio sin usurpar el correo", async () => {
  await conDemo(async (origen) => {
    const duplicado = await enviar(origen, "/api/auth/registro", {
      ...cuenta,
      nombreUsuario: "Otra persona",
      email: "ALBA@example.test",
    });
    expect(duplicado.status).toBe(409);
    const login = await enviar(origen, "/api/auth/login", {
      email: "alba@example.test",
      password: "Demo-Alba-21",
    });
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const parche = await fetch(`${origen}/api/usuarios/demo-alba`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ email: "bruno@example.test" }),
    });
    expect(parche.status).toBe(409);
  });
});

test("Auditoría: HEAD de lista solo cuenta lo propio y la sesión huérfana deja de valer", async () => {
  await conDemo(async (origen) => {
    const a = await registrarYEntrar(origen, "head");
    const url = `${origen}/api/entradasDiarias`;
    const get = await fetch(url, { headers: { Cookie: a.cookie } });
    const head = await fetch(url, {
      method: "HEAD",
      headers: { Cookie: a.cookie },
    });
    expect(head.status).toBe(200);
    expect(head.headers.get("content-length")).toBe(
      get.headers.get("content-length")
    );

    const borrada = await fetch(`${origen}/api/usuarios/${a.id}`, {
      method: "DELETE",
      headers: { Cookie: a.cookie },
    });
    expect(borrada.status).toBe(200);
    expect(
      (
        await fetch(`${origen}/api/medicamentos`, {
          headers: { Cookie: a.cookie },
        })
      ).status
    ).toBe(401);
    expect(
      (
        await fetch(`${origen}/api/auth/me`, {
          headers: { Cookie: a.cookie },
        })
      ).status
    ).toBe(401);
  });
});

test("Auditoría 2: nombre con espacios, login en mayúsculas y puerto real del origen", async () => {
  await conDemo(async (origen) => {
    const duplicado = await enviar(origen, "/api/auth/registro", {
      ...cuenta,
      nombreUsuario: "Demo Alba ",
      email: "otra2@example.test",
    });
    expect(duplicado.status).toBe(409);

    const loginMayusculas = await enviar(origen, "/api/auth/login", {
      email: "ALBA@example.test",
      password: "Demo-Alba-21",
    });
    expect(loginMayusculas.status).toBe(200);
    const cookie = loginMayusculas.headers.get("set-cookie").split(";")[0];

    const parche = await fetch(`${origen}/api/usuarios/demo-alba`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ nombreUsuario: "Demo Bruno " }),
    });
    expect(parche.status).toBe(409);

    const puerto = new URL(origen).port;
    const falso = await new Promise((resolver, rechazar) => {
      const peticion = request(
        {
          host: "127.0.0.1",
          port: puerto,
          path: "/api/auth/login",
          method: "POST",
          headers: {
            Host: "localhost:9999",
            Origin: "http://localhost:9999",
            "Content-Type": "application/json",
          },
        },
        (respuesta) => {
          respuesta.resume();
          respuesta.on("end", () => resolver(respuesta.statusCode));
        }
      );
      peticion.on("error", rechazar);
      peticion.end(
        JSON.stringify({
          email: "alba@example.test",
          password: "Demo-Alba-21",
        })
      );
    });
    expect(falso).toBe(403);
  });
});

test("Auth: el registro rechaza datos incompletos sin crear la cuenta", async () => {
  await conDemo(async (origen) => {
    for (const dato of [
      { ...cuenta, password: "corta" },
      { ...cuenta, email: "no-es-correo" },
      { ...cuenta, aceptaCondiciones: false },
      { email: cuenta.email },
    ]) {
      const respuesta = await enviar(origen, "/api/auth/registro", dato);
      expect(respuesta.status).toBe(422);
    }
    const loginFallido = await enviar(origen, "/api/auth/login", {
      email: cuenta.email,
      password: cuenta.password,
    });
    expect(loginFallido.status).toBe(401);
  });
});
