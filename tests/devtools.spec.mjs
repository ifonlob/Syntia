import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import demo from "../scripts/demostracion.cjs";

const cerrar = (servidor) =>
  new Promise((resolver) => {
    servidor.close(() => resolver());
    servidor.closeAllConnections();
  });

test("DevTools: consola, Sources, Network y Application sobre la demo", async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date(2026, 11, 30, 12));
  const servidor = await demo.arrancarDemostracion({
    puerto: 0,
    fechaReferencia: "2026-12-28",
  });
  const origen = `http://127.0.0.1:${servidor.address().port}`;
  const evidencia = {
    consola: [],
    red: [],
    sources: null,
    aplicacion: null,
  };
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Debugger.enable");
    const scripts = new Map();
    const peticiones = new Map();
    cdp.on("Debugger.scriptParsed", ({ scriptId, url }) =>
      scripts.set(scriptId, url)
    );
    cdp.on("Network.requestWillBeSent", ({ requestId, request, timestamp }) => {
      if (request.url.startsWith(`${origen}/api`)) {
        peticiones.set(requestId, {
          metodo: request.method,
          url: request.url,
          inicio: timestamp,
        });
      }
    });
    cdp.on("Network.responseReceived", ({ requestId, response, timestamp }) => {
      const peticion = peticiones.get(requestId);
      if (peticion) {
        peticion.estado = response.status;
        peticion.duracionMs = Math.round((timestamp - peticion.inicio) * 1000);
        evidencia.red.push(peticion);
      }
    });
    page.on("console", (mensaje) => {
      if (["error", "warning"].includes(mensaje.type())) {
        evidencia.consola.push({ tipo: mensaje.type(), texto: mensaje.text() });
      }
    });

    const lineas = readFileSync("assets/js/peticiones.js", "utf8").split("\n");
    const indiceLinea = lineas.findIndex((linea) =>
      linea.trimStart().startsWith("const operacion = crearOperacion(")
    );
    expect(indiceLinea).toBeGreaterThan(0);

    const esperarPausa = () =>
      new Promise((resolver) => cdp.once("Debugger.paused", resolver));
    const describirMarco = ({ functionName, location }) => ({
      funcion: functionName || "(anónimo)",
      archivo: scripts.get(location.scriptId)?.split("/").pop(),
      linea: location.lineNumber + 1,
    });
    const capturar = async (nombre) =>
      info.attach(nombre, {
        contentType: "image/png",
        body: await page.screenshot(),
      });
    const leerSesion = async () => {
      const { result } = await cdp.send("Runtime.evaluate", {
        expression:
          "({clave: sessionStorage.getItem('usuarioActivo'), claves: Object.keys(sessionStorage)})",
        returnByValue: true,
      });
      return result.value;
    };
    const urlScript = `${origen}/assets/js/peticiones.js`;
    await page.goto(`${origen}/#/login`);
    const { breakpointId } = await cdp.send("Debugger.setBreakpointByUrl", {
      url: urlScript,
      lineNumber: indiceLinea,
    });
    await page.getByLabel("Nombre de usuario").fill("Demo Alba");
    await page.getByLabel("Correo electrónico").fill("alba@example.test");
    await page.getByLabel("Contraseña").fill("Demo-Alba-21");
    const registrarPausa = async () => {
      const pausa = await esperarPausa();
      const [marco] = pausa.callFrames;
      try {
        expect(pausa.hitBreakpoints).toContain(breakpointId);
        expect(scripts.get(marco.location.scriptId)).toBe(urlScript);
        const { result } = await cdp.send("Debugger.evaluateOnCallFrame", {
          callFrameId: marco.callFrameId,
          expression: "String(url)",
          returnByValue: true,
        });
        await cdp.send("Debugger.removeBreakpoint", { breakpointId });
        const [paso] = await Promise.all([
          esperarPausa(),
          cdp.send("Debugger.stepOver"),
        ]);
        evidencia.sources = {
          ...describirMarco(marco),
          pila: pausa.callFrames.map(describirMarco),
          variableUrl: result.value,
          paso: { ...describirMarco(paso.callFrames[0]), motivo: paso.reason },
        };
      } finally {
        await cdp.send("Debugger.resume");
      }
    };
    await Promise.all([
      registrarPausa(),
      page.getByRole("button", { name: "Iniciar sesión" }).press("Enter"),
    ]);
    await expect(page).toHaveURL(/#\/inicio$/);
    await capturar("inicio-demo");
    evidencia.aplicacion = { sessionStorage: await leerSesion() };

    await page.goto(`${origen}/#/nuevo-registro`);
    await page.getByLabel("Horas de sueño").fill("7");
    await page.getByLabel("Energía (1–10)").fill("6");
    await page.getByLabel("Estrés (1–10)").fill("4");
    const [alta] = await Promise.all([
      page.waitForResponse(
        (respuesta) =>
          respuesta.url() === `${origen}/api/entradasDiarias` &&
          respuesta.request().method() === "POST"
      ),
      page.getByRole("button", { name: "Guardar entrada" }).press("Enter"),
    ]);
    evidencia.escritura = {
      estado: alta.status(),
      payload: alta.request().postDataJSON(),
      respuesta: await alta.json(),
    };

    const patronError = "**/api/entradasDiarias*";
    await page.route(patronError, (route) => route.fulfill({ status: 503 }));
    await page.goto(`${origen}/#/historial`);
    await expect(page.locator("#estado-seccion")).toContainText(
      "El servidor no está disponible"
    );
    await capturar("historial-error-503");
    await page.unroute(patronError);
    await page.getByRole("button", { name: "Reintentar" }).press("Enter");
    await expect(page.locator("#estado-seccion")).toHaveText("15 registros");
    await capturar("historial-recuperado");
    await page.getByRole("button", { name: "Cerrar sesión" }).press("Enter");
    await expect(page).toHaveURL(/#\/login$/);
    evidencia.aplicacion.trasSalir = await leerSesion();
    await info.attach("evidencia-devtools", {
      contentType: "application/json",
      body: `${JSON.stringify(evidencia, null, 2)}\n`,
    });

    expect(evidencia.sources).toMatchObject({
      funcion: "solicitarRespuesta",
      archivo: "peticiones.js",
      linea: indiceLinea + 1,
    });
    expect(evidencia.sources.paso).toMatchObject({
      funcion: "solicitarRespuesta",
      archivo: "peticiones.js",
      linea: indiceLinea + 2,
      motivo: "step",
    });
    expect(evidencia.escritura).toMatchObject({
      estado: 201,
      payload: { usuarioId: "demo-alba", horasSueno: 7 },
      respuesta: { usuarioId: "demo-alba", horasSueno: 7 },
    });
    expect(evidencia.escritura.respuesta).toEqual(evidencia.escritura.payload);
    expect(evidencia.aplicacion.trasSalir).toEqual({ clave: null, claves: [] });
    expect(evidencia.sources.pila.map(({ funcion }) => funcion)).toContain(
      "solicitar"
    );
    expect(evidencia.sources.variableUrl).toContain("/api/entradasDiarias?");
    expect(evidencia.red).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          url: evidencia.sources.variableUrl,
          metodo: "GET",
          estado: 200,
        }),
        expect.objectContaining({
          url: alta.url(),
          metodo: "POST",
          estado: 201,
        }),
      ])
    );
    const consultasHistorial = evidencia.red.filter(({ url }) =>
      new URL(url).searchParams.has("_page")
    );
    expect(consultasHistorial.map(({ estado }) => estado)).toEqual([503, 200]);
    expect(consultasHistorial[1].url).toBe(consultasHistorial[0].url);
    expect(JSON.parse(evidencia.aplicacion.sessionStorage.clave).id).toBe(
      "demo-alba"
    );
    expect(evidencia.consola.some(({ texto }) => texto.includes("503"))).toBe(
      true
    );
  } finally {
    await cerrar(servidor);
  }
});
