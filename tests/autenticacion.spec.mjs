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
    await comprobar(`http://127.0.0.1:${servidor.address().port}`);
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
  await conDemo(async (origen) => {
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

    const volcado = await (await fetch(`${origen}/api/db`)).text();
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
    const usuarios = await (await fetch(`${origen}/api/usuarios`)).json();
    expect(usuarios.some(({ email }) => email === cuenta.email)).toBe(false);
  });
});
