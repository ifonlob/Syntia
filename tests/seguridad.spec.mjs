import { test, expect } from "@playwright/test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { resolve } from "node:path";
import paquete from "../package.json" with { type: "json" };
import demo from "../scripts/demostracion.cjs";
import { preparar } from "./datos.mjs";

const texto = `Peña & O'Neil «<b>día</b>»`;

test("Demo: los errores de recursos son genéricos y no filtran rutas ni trazas", async () => {
  await conDemo(async (origen) => {
    for (const ruta of ["/assets/%2e%2e%2fdb.json", "/ruta-inexistente"]) {
      const respuesta = await fetch(origen + ruta);
      const cuerpo = await respuesta.text();
      expect(respuesta.status, ruta).toBeGreaterThanOrEqual(400);
      expect(respuesta.status, ruta).toBeLessThan(500);
      expect(respuesta.headers.get("content-type"), ruta).toContain(
        "application/json"
      );
      expect(JSON.parse(cuerpo), ruta).toEqual({});
      expect(cuerpo, ruta).not.toContain("node_modules");
      expect(cuerpo, ruta).not.toMatch(/\n\s+at\s/);
      expect(cuerpo, ruta).not.toContain("/tmp/opencode");
    }
    const valido = await fetch(`${origen}/assets/css/styles.css`);
    expect(valido.status).toBe(200);
  });
});

test("Sesión: los mensajes sin propietario no corresponden a un ID textual", async ({
  page,
}) => {
  const db = await preparar(page, { sesion: false });
  await page.goto("/#/login");
  await page.evaluate(() =>
    sessionStorage.setItem(
      "usuarioActivo",
      JSON.stringify({ id: "undefined", nombreUsuario: "Ana" })
    )
  );
  const anonimo = { ...db.mensajes[0] };
  delete anonimo.usuarioId;
  await page.route("http://localhost:3000/mensajes*", (route) =>
    route.fulfill({
      json: [
        anonimo,
        {
          ...anonimo,
          id: "propio",
          usuarioId: "undefined",
          mensaje: "Consulta propia",
        },
      ],
    })
  );
  await page.goto("/#/mensajes");
  await expect(page.getByText("Consulta propia")).toBeVisible();
  await expect(page.locator(".tarjeta-mensaje")).toHaveCount(1, {
    timeout: 1500,
  });
});

test("Registro: la contraseña solo viaja al endpoint de registro, sin cookie ni Referer, y no queda almacenada", async ({
  page,
}) => {
  await conDemo(async (origen, servidor) => {
    await page.goto(`${origen}/#/registro`);
    await page.evaluate(() => {
      document.cookie = "prueba=ficticia; path=/; SameSite=Lax";
    });
    await page.getByLabel("Nombre de usuario").fill("Cuenta demo");
    await page.getByLabel("Correo electrónico").fill("prueba@example.test");
    const marcador = "Ficticio-21";
    await page.getByLabel("Contraseña", { exact: true }).fill(marcador);
    await page.getByLabel("Repetir contraseña").fill(marcador);
    await page.getByLabel("Fecha de nacimiento").fill("1990-01-01");
    await page.getByRole("checkbox", { name: /He leído y acepto/ }).check();
    const enviada = page.waitForRequest((r) => r.method() === "POST");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    const peticion = await enviada;
    expect(peticion.url()).toContain("/auth/registro");
    expect(await peticion.headerValue("cookie")).toBeNull();
    expect(await peticion.headerValue("referer")).toBeNull();
    expect(peticion.postData()).toContain(marcador);
    await expect(page.locator("#estado-registro")).toContainText(
      "cuenta se ha creado correctamente"
    );
    const identidad = await page.evaluate(async () => {
      const respuesta = await fetch("/api/auth/me");
      return respuesta.ok ? await respuesta.json() : null;
    });
    expect(identidad.email).toBe("prueba@example.test");
    const volcado = JSON.stringify(servidor.db.getState());
    expect(volcado).not.toContain(marcador);
    expect(
      await page.evaluate(() =>
        JSON.stringify([localStorage, sessionStorage, document.cookie])
      )
    ).not.toContain(marcador);
  });
});

test("Unidad: identificadores y horas distinguen tipos y valores límite", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.goto("/#/login");
  const resultado = await page.evaluate(async () => {
    const { esIdValido, validarHoraToma } =
      await import("/assets/js/validacion.js");
    return {
      ids: [
        42,
        "42",
        "¡Á & B!",
        "x".repeat(128),
        "y".repeat(129),
        1.5,
        NaN,
        null,
        {},
        [],
        false,
        " ",
        "\ud800",
      ].map(esIdValido),
      horas: ["00:00", "23:59", "24:00", "23:60"].map(
        (hora) => validarHoraToma(hora) === null
      ),
    };
  });
  expect(resultado.ids).toEqual([
    true,
    true,
    true,
    true,
    false,
    false,
    false,
    false,
    false,
    false,
    false,
    false,
    false,
  ]);
  expect(resultado.horas).toEqual([true, true, false, false]);
});

test("Integridad: referencias válidas, sin duplicados ni borrado de la cuenta con entradas", async () => {
  await conDemo(async (origen, servidor) => {
    const url = `${origen}/api`;
    const estado = async () => structuredClone(servidor.db.getState());
    const base = await estado();
    const enviar = (ruta, dato, method = "POST") =>
      fetch(url + "/" + ruta, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dato),
      });
    for (const [coleccion, referencia] of [
      ["entradasDiarias", "usuarioId"],
      ["mensajes", "usuarioId"],
      ["tratamientos", "medicamentoId"],
      ["aparicionesSintomas", "definicionSintomaId"],
      ["tomasMedicacion", "medicamentoId"],
    ]) {
      const dato = {
        ...base[coleccion][0],
        id: "prueba-" + coleccion,
        [referencia]: "ausente",
      };
      if (coleccion === "entradasDiarias") dato.fecha = "2020-01-01";
      const respuesta = await enviar(coleccion, dato);
      if (referencia === "usuarioId") {
        // Con sesión, el servidor impone el propietario y no el del cuerpo.
        expect.soft(respuesta.status, coleccion).toBe(201);
        expect.soft((await respuesta.json()).usuarioId).toBe("demo-alba");
        await enviar(coleccion + "/prueba-" + coleccion, undefined, "DELETE");
      } else {
        expect.soft(respuesta.status, coleccion).toBe(409);
      }
    }
    expect
      .soft(
        (await enviar("usuarios/" + base.usuarios[0].id, undefined, "DELETE"))
          .status
      )
      .toBe(409);
    expect
      .soft(
        (
          await enviar(
            "medicamentos/" + base.medicamentos[0].id,
            undefined,
            "DELETE"
          )
        ).status
      )
      .toBe(405);
    expect
      .soft((await enviar("medicamentos", base.medicamentos[0])).status)
      .toBe(409);
    expect(await estado()).toEqual(base);
  });
});

test("API: el error de sintaxis es JSON genérico y no devuelve el contenido recibido", async () => {
  await conDemo(async (origen) => {
    const respuesta = await fetch(`${origen}/api/mensajes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"mensaje":"marcador ficticio"',
    });
    expect(respuesta.status).toBe(400);
    expect(respuesta.headers.get("content-type")).toContain("application/json");
    expect(await respuesta.json()).toEqual({});
  });
});

test("DOM: un mensaje guardado conserva caracteres y etiquetas como texto tras recargar", async ({
  page,
}) => {
  await conDemo(async (origen) => {
    await page.goto(`${origen}/#/contacto`);
    await page.evaluate(async () => {
      const { iniciarSesion } = await import("/assets/js/sesion.js");
      await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alba@example.test",
          password: "Demo-Alba-21",
        }),
      });
      iniciarSesion({ id: "demo-alba", nombreUsuario: "Demo Alba" });
    });
    await page.locator("#nombre-contacto").fill("María O'Neil");
    await page.locator("#correo-contacto").fill("maria+demo@example.test");
    await page.locator("select[name=motivo]").selectOption("otra-consulta");
    await page.locator("textarea[name=mensaje]").fill(texto);
    const guardado = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" && r.url().endsWith("/api/mensajes")
    );
    await page.locator("#formulario-contacto button[type=submit]").click();
    expect((await guardado).status()).toBe(201);
    await page.goto(`${origen}/#/mensajes`);
    await page.reload();
    const mensaje = page
      .locator(".tarjeta-mensaje__texto")
      .filter({ hasText: texto });
    await expect(mensaje).toHaveText(texto);
    await expect(mensaje.locator("*")).toHaveCount(0);
    await expect(page.getByText("María O'Neil", { exact: true })).toBeVisible();
  });
});

test("DOM: búsqueda, nota, nombre del catálogo y ruta desconocida mantienen el contexto", async ({
  page,
}) => {
  const db = await preparar(page);
  db.entradasDiarias[0].notas = texto;
  db.definicionesSintomas[0].nombre = texto;
  await page.goto("/#/historial");
  await page.getByRole("searchbox").fill(texto);
  const consulta = page.waitForRequest((r) =>
    new URL(r.url()).searchParams.has("q")
  );
  await page.getByRole("searchbox").press("Enter");
  const parametros = new URL((await consulta).url()).searchParams;
  expect(parametros.getAll("q")).toEqual([texto]);
  await page
    .getByRole("button", { name: /^Ver detalles del registro del/ })
    .first()
    .click();
  await expect(page.getByText(texto, { exact: true }).first()).toBeVisible();
  await page.goto("/#/sintomas");
  await expect(page.getByRole("heading", { name: texto })).toBeVisible();
  await page.goto("/#/" + encodeURIComponent(texto));
  await expect(page.locator("main")).not.toContainText(texto);
  await expect(page.locator("main b")).toHaveCount(0);
});

test("La CLI de desarrollo restringe CORS también en la solicitud previa", async () => {
  const info = test.info();
  const reserva = createServer().listen(0, "127.0.0.1");
  await once(reserva, "listening");
  const { port } = reserva.address();
  await new Promise((resolve) => reserva.close(resolve));
  const db = info.outputPath("db.json");
  await writeFile(db, JSON.stringify({ usuarios: [] }));
  const argumentos = paquete.scripts.api
    .split(" ")
    .slice(1)
    .map((a) => (a.endsWith(".cjs") ? resolve(a) : a));
  const cli = spawn(
    resolve("node_modules/.bin/json-server"),
    [...argumentos, "--port", String(port)],
    { cwd: info.outputDir, stdio: "ignore" }
  );
  const url = `http://127.0.0.1:${port}/usuarios`;
  try {
    await expect
      .poll(async () => {
        try {
          return (await fetch(url)).status;
        } catch {
          return 0;
        }
      })
      .toBe(200);
    for (const method of ["GET", "OPTIONS"]) {
      const local = "http://localhost:5500";
      const permitida = await fetch(url, {
        method,
        headers: { Origin: local },
      });
      expect(permitida.ok).toBe(true);
      expect(permitida.headers.get("Access-Control-Allow-Origin")).toBe(local);
      expect
        .soft(permitida.headers.has("Access-Control-Allow-Credentials"))
        .toBe(false);
      const otra = await fetch(url, { method, headers: { Origin: "null" } });
      expect.soft(otra.status).toBe(403);
      expect.soft(otra.headers.has("Access-Control-Allow-Origin")).toBe(false);
    }
    const rota = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{",
    });
    expect(rota.status).toBe(400);
    expect(await rota.json()).toEqual({});
  } finally {
    if (cli.exitCode === null) {
      const fin = once(cli, "exit");
      cli.kill();
      await fin;
    }
  }
});

test("API: el alta conserva exactamente el ID o rechaza el dato sin cambiarlo", async () => {
  await conDemo(async (origen) => {
    const url = `${origen}/api/medicamentos`;
    const antes = await (await fetch(url)).json();
    const alta = async (id) =>
      fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...antes[0], id }),
      });
    expect.soft((await alta(0)).status).toBe(422);
    expect.soft(await (await fetch(url)).json()).toEqual(antes);
    const id = "ejemplo / A & B";
    const respuesta = await alta(id);
    expect(respuesta.status).toBe(201);
    expect(respuesta.headers.get("location")).toBe(
      `${url}/${encodeURIComponent(id)}`
    );
    expect(
      (await (await fetch(`${url}/${encodeURIComponent(id)}`)).json()).id
    ).toBe(id);
  });
});

test("Contrato: altas y edición válidas, restauración por PUT y borrado exacto", async () => {
  await conDemo(async (origen, servidor) => {
    const url = `${origen}/api`;
    const base = structuredClone(servidor.db.getState());
    const enviar = (ruta, dato, method = "POST") =>
      fetch(url + "/" + ruta, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dato),
      });
    for (const [coleccion, filas] of Object.entries(base)) {
      const dato = { ...filas[0], id: "alta-" + coleccion };
      if (coleccion === "entradasDiarias") dato.fecha = "2020-01-02";
      if (coleccion === "usuarios") {
        const respuesta = await enviar("auth/registro", {
          ...dato,
          nombreUsuario: "Otra cuenta ficticia",
          email: "otra@example.test",
          password: "Ficticio-21",
        });
        expect(respuesta.status, coleccion).toBe(201);
        expect(await respuesta.json()).toMatchObject({
          nombreUsuario: "Otra cuenta ficticia",
          email: "otra@example.test",
        });
        continue;
      }
      const respuesta = await enviar(coleccion, dato);
      expect(respuesta.status, coleccion).toBe(201);
      expect(await respuesta.json()).toEqual(dato);
    }
    const entrada = base.entradasDiarias[0];
    const ruta = "entradasDiarias/" + entrada.id;
    expect((await enviar(ruta, { notas: texto }, "PATCH")).status).toBe(200);
    expect((await enviar(ruta, entrada, "PUT")).status).toBe(200);
    expect(await (await fetch(`${url}/${ruta}`)).json()).toEqual(entrada);
    expect(
      (await enviar("mensajes/alta-mensajes", undefined, "DELETE")).status
    ).toBe(200);
    expect(await (await fetch(`${url}/mensajes`)).json()).toEqual(
      base.mensajes.filter(({ usuarioId }) => usuarioId === "demo-alba")
    );
  });
});

test("Lectura: un nombre del catálogo requiere texto antes de normalizar", async ({
  page,
}) => {
  const db = await preparar(page);
  db.definicionesSintomas[0].nombre = { valor: "Ejemplo" };
  await page.goto("/#/sintomas");
  await expect(page.locator(".aviso-error__titulo")).toBeVisible({
    timeout: 2000,
  });
});

test("API: las ocho colecciones exigen estructura básica y rechazan datos incompletos", async () => {
  await conDemo(async (origen, servidor) => {
    const url = `${origen}/api`;
    const semilla = structuredClone(servidor.db.getState());
    expect(Object.keys(semilla)).toHaveLength(8);
    for (const coleccion of Object.keys(semilla)) {
      const respuesta = await fetch(`${url}/${coleccion}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "incompleto" }),
      });
      expect
        .soft(coleccion === "usuarios" ? [403] : [409, 422], coleccion)
        .toContain(respuesta.status);
    }
  });
});

async function conDemo(comprobar) {
  const servidor = await demo.arrancarDemostracion({ puerto: 0 });
  const origenPrueba = `http://127.0.0.1:${servidor.address().port}`;
  const acceso = await fetch(`${origenPrueba}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "alba@example.test",
      password: "Demo-Alba-21",
    }),
  });
  const cookieDemo = acceso.headers.get("set-cookie").split(";")[0];
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = (entrada, init = {}) => {
    const destino = String(entrada?.url ?? entrada);
    if (!destino.startsWith(`${origenPrueba}/api`))
      return fetchOriginal(entrada, init);
    const cabeceras = new Headers(
      init.headers ??
        (typeof entrada === "string" ? undefined : entrada.headers)
    );
    if (!cabeceras.has("cookie")) cabeceras.set("cookie", cookieDemo);
    return fetchOriginal(entrada, { ...init, headers: cabeceras });
  };
  try {
    await comprobar(origenPrueba, servidor);
  } finally {
    globalThis.fetch = fetchOriginal;
    await new Promise((resolver) => {
      servidor.close(resolver);
      servidor.closeAllConnections();
    });
  }
}

test("Validación: frecuencia acotada antes de generar los controles", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/medicacion");
  const errores = await page.evaluate(async () => {
    const { validarVecesAlDia } = await import("/assets/js/validacion.js");
    return ["1", "96", "97", "1.5", "0"].map((v) =>
      Boolean(validarVecesAlDia(v))
    );
  });
  expect(errores).toEqual([false, false, true, true, true]);
  const veces = page.getByLabel("Veces al día");
  await veces.fill("97");
  await veces.press("Tab");
  await expect(veces).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("input[type=time]")).toHaveCount(0);
  await veces.fill("2");
  await expect(page.locator("input[type=time]")).toHaveCount(2);
});

test("Lectura: una pauta de la API debe tener frecuencia y horas coherentes", async ({
  page,
}) => {
  const db = await preparar(page);
  await page.goto("/#/perfil");
  const leer = () =>
    page.evaluate(async () => {
      const { obtenerTodos } = await import("/assets/js/almacen.js");
      try {
        return (await obtenerTodos("tratamientos")).length;
      } catch (error) {
        return error.codigo;
      }
    });
  expect(await leer()).toBe(1);
  for (const cambio of [
    { vecesAlDia: 97 },
    { vecesAlDia: "1" },
    { horas: "09:00" },
    { horas: ["26:80"] },
    { horas: ["09:00", "10:00"] },
  ]) {
    db.tratamientos[0] = {
      ...db.tratamientos[0],
      vecesAlDia: 1,
      horas: ["09:00"],
      ...cambio,
    };
    expect.soft(await leer()).toBe("respuesta-invalida");
  }
});

test("Identidad: JSON con un propietario no escalar no se convierte en una cuenta", async ({
  page,
}) => {
  const db = await preparar(page);
  db.mensajes[0].usuarioId = ["auditoria"];
  await page.goto("/#/mensajes");
  await expect(page.locator("main")).not.toContainText(db.mensajes[0].mensaje);
  await expect(page.locator(".aviso-error__titulo")).toBeVisible({
    timeout: 2000,
  });
});

test("Sesión: se descartan nombres no textuales e identificadores no aptos para una ruta", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.goto("/#/login");
  const resultados = await page.evaluate(async () => {
    const { obtenerSesion } = await import("/assets/js/sesion.js");
    return [
      { id: ".", nombreUsuario: "Ana" },
      { id: "u", nombreUsuario: [] },
      { id: "u", nombreUsuario: "Ana" },
    ].map((cuenta) => {
      sessionStorage.setItem("usuarioActivo", JSON.stringify(cuenta));
      const actual = obtenerSesion();
      return [
        actual?.id ?? null,
        sessionStorage.getItem("usuarioActivo") !== null,
      ];
    });
  });
  expect(resultados).toEqual([
    [null, false],
    [null, false],
    ["u", true],
  ]);
});

test("Almacén: el ID identifica una fila antes de construir la URL", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/perfil");
  const resultados = await page.evaluate(async () => {
    const { obtenerPorId } = await import("/assets/js/almacen.js");
    const anterior = window.fetch;
    const rutas = [];
    window.fetch = async (url) => {
      rutas.push(String(url));
      return Response.json({ id: "a-1" });
    };
    try {
      for (const id of [".", "..", [], undefined, "a-1"]) {
        try {
          await obtenerPorId("usuarios", id);
        } catch (e) {
          if (e.codigo !== "respuesta-invalida") throw e;
        }
      }
      return rutas;
    } finally {
      window.fetch = anterior;
    }
  });
  expect(resultados).toEqual(["http://localhost:3000/usuarios/a-1"]);
});

test("Contacto: una cuenta llamada invitado no carga la cookie anónima", async ({
  page,
}) => {
  await preparar(page, { sesion: false });
  await page.goto("/#/login");
  await page.evaluate(() => {
    document.cookie = `syntia_contacto_invitado=${encodeURIComponent(JSON.stringify({ nombre: "Ejemplo", email: "demo@example.test" }))}; path=/`;
    sessionStorage.setItem(
      "usuarioActivo",
      JSON.stringify({ id: "invitado", nombreUsuario: "Ana" })
    );
  });
  await page.goto("/#/contacto");
  await expect(page.locator("#nombre-contacto")).toHaveValue("", {
    timeout: 1500,
  });
  await expect(page.locator("#correo-contacto")).toHaveValue("");
});

test("Demo: política del documento y recursos locales compatibles con la SPA", async ({
  page,
}) => {
  await conDemo(async (origen) => {
    const errores = [];
    page.on("pageerror", (error) => errores.push(error.message));
    page.on("console", (m) => {
      if (m.type() === "error") errores.push(m.text());
    });
    const respuesta = await page.goto(`${origen}/#/login`);
    const h = respuesta.headers();
    expect
      .soft(h["content-security-policy"])
      .toContain("frame-ancestors 'none'");
    expect.soft(h["content-security-policy"]).toContain("connect-src 'self'");
    expect.soft(h["x-content-type-options"]).toBe("nosniff");
    expect.soft(h["referrer-policy"]).toBe("no-referrer");
    const nonce = await page
      .locator("script[type=module]")
      .evaluate((nodo) => nodo.nonce);
    expect(nonce).not.toBe("");
    expect(h["content-security-policy"]).toContain(`'nonce-${nonce}'`);
    const otra = await fetch(origen);
    expect(otra.headers.get("content-security-policy")).not.toContain(nonce);
    await page.getByLabel("Nombre de usuario").fill("Demo Alba");
    await page.getByLabel("Correo electrónico").fill("alba@example.test");
    await page.getByLabel("Contraseña").fill("Demo-Alba-21");
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await expect(page).toHaveURL(/#\/inicio$/);
    await page.goto(`${origen}/#/evolucion`);
    await expect(
      page.getByRole("img", { name: /^Gráfica semanal/ })
    ).toBeVisible();
    expect(errores).toEqual([]);
  });
});

test("API local: origen de navegador y formato JSON explícitos", async () => {
  await conDemo(async (origen) => {
    const url = `${origen}/api/entradasDiarias`;
    expect((await fetch(url, { headers: { Origin: origen } })).status).toBe(
      200
    );
    expect
      .soft((await fetch(url, { headers: { Origin: "null" } })).status)
      .toBe(403);
    expect
      .soft(
        (await fetch(url, { method: "POST", body: "dato ficticio" })).status
      )
      .toBe(415);
    expect.soft((await fetch(`${url}?callback=prueba`)).status).toBe(400);
  });
});

test("API local: rechazar campos fuera del contrato y conservar datos originales", async () => {
  await conDemo(async (origen, servidor) => {
    const url = `${origen}/api`;
    const escribir = (ruta, dato, method = "POST") =>
      fetch(url + ruta, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dato),
      });
    const estado = async () => structuredClone(servidor.db.getState());
    const base = await estado();
    const registro = base.entradasDiarias[0];
    for (const [ruta, dato, metodo, esperado = 422] of [
      // Con sesión, `usuarios` se rechaza por autorización antes que por el contrato.
      [
        "/usuarios",
        { ...base.usuarios[0], id: "nueva", password: "marcador-ficticio" },
        "POST",
        403,
      ],
      ["/mensajes", { ...base.mensajes[0], id: "extra", campoAjeno: true }],
      [
        "/mensajes",
        { ...base.mensajes[0], id: "tipo", mensaje: { texto: "ficticio" } },
      ],
      [
        "/tratamientos",
        { ...base.tratamientos[0], id: "pauta", vecesAlDia: 97 },
      ],
      ["/entradasDiarias/" + registro.id, { usuarioId: "demo-bruno" }, "PATCH"],
      ["/entradasDiarias/" + registro.id, { nivelEnergia: 11 }, "PATCH"],
    ])
      expect.soft((await escribir(ruta, dato, metodo)).status).toBe(esperado);
    expect(await estado()).toEqual(base);
    expect(
      (
        await escribir("/mensajes", {
          ...base.mensajes[0],
          id: "nuevo",
          mensaje: texto,
        })
      ).status
    ).toBe(201);
    expect((await estado()).mensajes.at(-1).mensaje).toBe(texto);
  });
});
