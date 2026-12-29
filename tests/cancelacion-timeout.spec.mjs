import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import jsonServer from "json-server";
import { preparar } from "./datos.mjs";
import middlewareRegistros from "../borrado-registros.cjs";

async function servidorControlado(modo) {
  const conexiones = new Map();
  const servidor = createServer((peticion, respuesta) => {
    respuesta.setHeader("Access-Control-Allow-Origin", "*");
    respuesta.setHeader("Access-Control-Allow-Methods", "GET,POST");
    respuesta.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (peticion.method === "OPTIONS") {
      respuesta.writeHead(204).end();
      return;
    }
    conexiones.set(peticion.url, respuesta);
    if (modo === "cabeceras") return;
    if (modo === "cuerpo") {
      respuesta.writeHead(peticion.method === "POST" ? 201 : 200, {
        "Content-Type": "application/json",
        "Content-Length": "32",
      });
      respuesta.write('{"id":');
      return;
    }
    const cuerpo = '{"id":"ok"}';
    respuesta.writeHead(200, {
      "Content-Type": "application/json",
      ...(modo === "sin-total"
        ? {}
        : { "Content-Length": String(Buffer.byteLength(cuerpo)) }),
    });
    respuesta.end(cuerpo);
  });
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  return {
    servidor,
    conexiones,
    url: `http://127.0.0.1:${servidor.address().port}/recurso`,
    cerrar: () => {
      for (const conexion of conexiones.values()) conexion.destroy();
      servidor.closeAllConnections?.();
      servidor.close();
    },
  };
}

for (const modo of ["cabeceras", "cuerpo"]) {
  test(`Timeout durante las ${modo === "cabeceras" ? "cabeceras" : "lectura del cuerpo"} se distingue del error de red`, async ({
    page,
  }) => {
    await preparar(page);
    await page.goto("/#/inicio");
    const servidor = await servidorControlado(modo);
    try {
      const resultado = await page.evaluate(async (url) => {
        const { solicitarRespuesta, leerJson } =
          await import("/assets/js/peticiones.js");
        const contexto = {
          metodo: "GET",
          coleccion: "usuarios",
          timeoutMs: 50,
        };
        try {
          const respuesta = await solicitarRespuesta(url, {}, contexto);
          await leerJson(respuesta, contexto, "object-id");
          return { resuelta: true };
        } catch (error) {
          return {
            codigo: error.codigo,
            esTiempoEspera: error.esTiempoEspera,
            mensaje: error.message,
          };
        }
      }, servidor.url);
      expect(resultado).toEqual({
        codigo: "tiempo-espera",
        esTiempoEspera: true,
        mensaje:
          "La solicitud tardó demasiado. Comprueba la conexión y vuelve a intentarlo.",
      });
    } finally {
      servidor.cerrar();
    }
  });
}

test("Una cancelación voluntaria durante la lectura no se clasifica como timeout", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/inicio");
  const servidor = await servidorControlado("cuerpo");
  try {
    const resultado = await page.evaluate(async (url) => {
      const { solicitarRespuesta, leerJson } =
        await import("/assets/js/peticiones.js");
      const controlador = new AbortController();
      const contexto = {
        metodo: "POST",
        coleccion: "mensajes",
        signal: controlador.signal,
        timeoutMs: 2_000,
      };
      const operacion = (async () => {
        const respuesta = await solicitarRespuesta(
          url,
          { method: "POST", body: "{}" },
          contexto
        );
        return leerJson(respuesta, contexto, "object-id");
      })();
      setTimeout(() => controlador.abort(), 30);
      try {
        await operacion;
        return { resuelta: true };
      } catch (error) {
        return {
          codigo: error.codigo,
          esCancelacion: error.esCancelacion,
          esTiempoEspera: error.esTiempoEspera,
          resultadoIncierto: error.resultadoIncierto,
        };
      }
    }, servidor.url);
    expect(resultado).toEqual({
      codigo: "cancelada",
      esCancelacion: true,
      esTiempoEspera: false,
      resultadoIncierto: true,
    });
  } finally {
    servidor.cerrar();
  }
});

test("El temporizador se libera tras leer una respuesta completa", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/inicio");
  const servidor = await servidorControlado("completa");
  try {
    const resultado = await page.evaluate(async (url) => {
      const originalSetTimeout = window.setTimeout;
      const originalClearTimeout = window.clearTimeout;
      const creados = new Set();
      const limpiados = new Set();
      window.setTimeout = (...argumentos) => {
        const id = originalSetTimeout(...argumentos);
        if (argumentos[1] === 12_345) creados.add(id);
        return id;
      };
      window.clearTimeout = (id) => {
        limpiados.add(id);
        return originalClearTimeout(id);
      };
      try {
        const { obtenerTexto } = await import("/assets/js/peticiones.js");
        const texto = await obtenerTexto(url, { timeoutMs: 12_345 });
        return {
          texto,
          liberado: [...creados].some((id) => limpiados.has(id)),
        };
      } finally {
        window.setTimeout = originalSetTimeout;
        window.clearTimeout = originalClearTimeout;
      }
    }, servidor.url);
    expect(resultado.texto).toBe('{"id":"ok"}');
    expect(resultado.liberado).toBe(true);
  } finally {
    servidor.cerrar();
  }
});

test("Navegar aborta la lectura en curso sin esperar su respuesta", async ({
  page,
}) => {
  await preparar(page);
  let liberar;
  let marcarInicio;
  const enCurso = new Promise((resolve) => (marcarInicio = resolve));
  const puerta = new Promise((resolve) => (liberar = resolve));
  const abortadas = [];
  page.on("requestfailed", (peticion) => {
    if (peticion.url().includes("/entradasDiarias"))
      abortadas.push(peticion.url());
  });
  let bloqueada = false;
  await page.route("http://localhost:3000/entradasDiarias**", async (route) => {
    if (route.request().method() === "GET" && !bloqueada) {
      bloqueada = true;
      marcarInicio();
      await puerta;
    }
    await route.fallback();
  });
  await page.goto("/#/inicio");
  await enCurso;
  await page.getByRole("link", { name: "Síntomas" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Catálogo de síntomas"
  );
  await expect.poll(() => abortadas.length).toBeGreaterThan(0);
  liberar();
});

test("Historial cancela la consulta sustituida y conserva solo la última", async ({
  page,
}) => {
  await preparar(page);
  let liberarPrimera;
  let marcarPrimera;
  const primeraEnCurso = new Promise((resolve) => (marcarPrimera = resolve));
  const puertaPrimera = new Promise((resolve) => (liberarPrimera = resolve));
  const abortadas = [];
  page.on("requestfailed", (peticion) => {
    if (peticion.url().includes("q=")) abortadas.push(peticion.url());
  });
  await page.route("http://localhost:3000/entradasDiarias**", async (route) => {
    const consulta = new URL(route.request().url()).searchParams.get("q");
    if (consulta === "consulta-lenta-ficticia") {
      marcarPrimera();
      await puertaPrimera;
    }
    await route.fallback();
  });
  await page.goto("/#/historial");
  await expect(page.getByText("2 registros")).toBeVisible();
  const buscar = page.getByLabel(/Buscar/);
  await buscar.fill("consulta-lenta-ficticia");
  await primeraEnCurso;
  await buscar.fill("Nota");
  await expect(page.locator('[data-entrada-id="entrada-0"]')).toBeVisible();
  await expect
    .poll(() =>
      abortadas.some((url) => url.includes("consulta-lenta-ficticia"))
    )
    .toBe(true);
  liberarPrimera();
  await expect(page.locator("#estado-seccion")).toContainText("2 registros");
});

test("Evolución cancela la semana sustituida y conserva solo la última", async ({
  page,
}) => {
  await preparar(page);
  const clave = (fecha) => fecha.toLocaleDateString("sv-SE");
  const hoy = new Date();
  const lunes = new Date(hoy);
  lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
  const lunesActual = clave(lunes);
  let liberarPrimera;
  let marcarPrimera;
  const primeraEnCurso = new Promise((resolve) => (marcarPrimera = resolve));
  const puertaPrimera = new Promise((resolve) => (liberarPrimera = resolve));
  const abortadas = [];
  page.on("requestfailed", (peticion) => {
    if (peticion.url().includes("/entradasDiarias"))
      abortadas.push(peticion.url());
  });
  await page.route("http://localhost:3000/entradasDiarias**", async (route) => {
    const desde = new URL(route.request().url()).searchParams.get("fecha_gte");
    if (desde && desde !== lunesActual) {
      marcarPrimera();
      await puertaPrimera;
    }
    await route.fallback();
  });
  await page.goto("/#/evolucion");
  await expect(page.locator(".evolucion__tabla tbody tr")).toHaveCount(7);
  const rangoActual = await page.locator("#evolucion-rango").textContent();
  await page
    .getByRole("button", { name: "Anterior: semana anterior" })
    .press("Enter");
  await primeraEnCurso;
  await page
    .getByRole("button", { name: "Siguiente: semana siguiente" })
    .press("Enter");
  await expect(page.locator(".evolucion__tabla tbody tr")).toHaveCount(7);
  await expect.poll(() => abortadas.length).toBeGreaterThan(0);
  liberarPrimera();
  await expect(page.locator("#evolucion-rango")).toHaveText(rangoActual);
});

test("Nueva entrada cancela la búsqueda de fecha sustituida", async ({
  page,
}) => {
  await preparar(page, { vacio: true });
  const fecha = (dias) => {
    const dia = new Date();
    dia.setDate(dia.getDate() - dias);
    return dia.toLocaleDateString("sv-SE");
  };
  let liberarPrimera;
  let marcarPrimera;
  const primeraEnCurso = new Promise((resolve) => (marcarPrimera = resolve));
  const puertaPrimera = new Promise((resolve) => (liberarPrimera = resolve));
  const abortadas = [];
  page.on("requestfailed", (peticion) => {
    if (peticion.url().includes("/entradasDiarias"))
      abortadas.push(peticion.url());
  });
  await page.route("http://localhost:3000/entradasDiarias**", async (route) => {
    const consulta = new URL(route.request().url()).searchParams.get("fecha");
    if (consulta === fecha(0)) {
      marcarPrimera();
      await puertaPrimera;
    }
    await route.fallback();
  });
  await page.goto("/#/nuevo-registro");
  await primeraEnCurso;
  const campoFecha = page.getByLabel("Fecha", { exact: true });
  await campoFecha.fill(fecha(1));
  await campoFecha.press("Tab");
  await expect(page.getByLabel("Horas de sueño")).toBeEnabled();
  await expect.poll(() => abortadas.length).toBeGreaterThan(0);
  liberarPrimera();
});

for (const metodo of ["POST", "PATCH", "PUT", "DELETE"]) {
  test(`Un timeout en ${metodo} se distingue y solo el POST queda incierto en el transporte`, async ({
    page,
  }) => {
    await preparar(page);
    await page.goto("/#/inicio");
    const servidor = await servidorControlado(
      metodo === "POST" ? "cuerpo" : "cabeceras"
    );
    try {
      const resultado = await page.evaluate(
        async ({ url, metodo }) => {
          const { leerJson, solicitarRespuesta } =
            await import("/assets/js/peticiones.js");
          const contexto = { metodo, coleccion: "mensajes", timeoutMs: 40 };
          try {
            const respuesta = await solicitarRespuesta(
              url,
              { method: metodo, body: metodo === "DELETE" ? undefined : "{}" },
              contexto
            );
            if (metodo !== "DELETE")
              await leerJson(respuesta, contexto, "object-id");
            return { resuelta: true };
          } catch (error) {
            return {
              codigo: error.codigo,
              esTiempoEspera: error.esTiempoEspera,
              resultadoIncierto: error.resultadoIncierto,
              reintentable: error.reintentable,
            };
          }
        },
        { url: servidor.url, metodo }
      );
      expect(resultado).toEqual({
        codigo: "tiempo-espera",
        esTiempoEspera: true,
        resultadoIncierto: metodo === "POST",
        reintentable: metodo !== "POST",
      });
    } finally {
      servidor.cerrar();
    }
  });
}

test("Una cabecera de paginación inválida libera el temporizador", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/inicio");
  await page.route("http://localhost:3000/usuarios**", (route) =>
    route.fulfill({ json: [] })
  );
  const resultado = await page.evaluate(async () => {
    const originalSetTimeout = window.setTimeout;
    const originalClearTimeout = window.clearTimeout;
    const creados = new Set();
    const limpiados = new Set();
    window.setTimeout = (...argumentos) => {
      const id = originalSetTimeout(...argumentos);
      if (argumentos[1] === 12_346) creados.add(id);
      return id;
    };
    window.clearTimeout = (id) => {
      limpiados.add(id);
      return originalClearTimeout(id);
    };
    try {
      const { obtenerPagina } = await import("/assets/js/almacen.js");
      try {
        await obtenerPagina("usuarios", undefined, { timeoutMs: 12_346 });
        return { resuelta: true };
      } catch (error) {
        return {
          codigo: error.codigo,
          liberado: [...creados].some((id) => limpiados.has(id)),
        };
      }
    } finally {
      window.setTimeout = originalSetTimeout;
      window.clearTimeout = originalClearTimeout;
    }
  });
  expect(resultado).toEqual({ codigo: "respuesta-invalida", liberado: true });
});

test("Desmontar Nueva entrada aborta su búsqueda de fecha", async ({
  page,
}) => {
  await preparar(page, { vacio: true });
  let liberar;
  let marcarInicio;
  const enCurso = new Promise((resolve) => (marcarInicio = resolve));
  const puerta = new Promise((resolve) => (liberar = resolve));
  let bloqueada = false;
  const abortadas = [];
  page.on("requestfailed", (peticion) => {
    if (peticion.url().includes("/entradasDiarias"))
      abortadas.push(peticion.url());
  });
  await page.route("http://localhost:3000/entradasDiarias**", async (route) => {
    if (route.request().method() === "GET" && !bloqueada) {
      bloqueada = true;
      marcarInicio();
      await puerta;
    }
    await route.fallback();
  });
  await page.goto("/#/nuevo-registro");
  await enCurso;
  await page.getByRole("link", { name: "Inicio" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Inicio");
  await expect.poll(() => abortadas.length).toBeGreaterThan(0);
  liberar();
});

test("Historial conserva el foco al no poder cambiar de página", async ({
  page,
}) => {
  const db = await preparar(page);
  for (let i = 0; i < 11; i++) {
    db.entradasDiarias.push({
      id: `entrada-extra-${i}`,
      usuarioId: "auditoria",
      fecha: "2020-01-01",
      horasSueno: 8,
      nivelEnergia: 7,
      nivelEstres: 3,
    });
  }
  await page.route("http://localhost:3000/entradasDiarias**", async (route) => {
    const consulta = new URL(route.request().url()).searchParams;
    if (consulta.get("_page") === "2") return route.fulfill({ status: 503 });
    await route.fallback();
  });
  await page.goto("/#/historial");
  await expect(page.getByText("13 registros")).toBeVisible();
  const siguiente = page.getByRole("button", { name: "Siguiente" });
  await siguiente.press("Enter");
  await expect(page.locator("#estado-seccion")).toContainText(
    "conserva la última página"
  );
  await expect(page.locator("#indicador-pagina-historial")).toBeFocused();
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
    url: `http://127.0.0.1:${servidor.address().port}`,
  };
}

test("Un timeout en un POST no cancela la escritura que el servidor recibe después", async ({
  page,
}) => {
  const db = await preparar(page, { vacio: true });
  const { servidor, url } = await servirRegistrosFicticios(db);
  let liberar;
  const puerta = new Promise((resolve) => (liberar = resolve));
  try {
    await page.route("http://localhost:3000/**", async (route) => {
      const peticion = route.request();
      const destino = new URL(peticion.url());
      if (peticion.method() === "POST" && destino.pathname === "/mensajes") {
        await puerta;
      }
      const respuesta = await fetch(
        new URL(destino.pathname + destino.search, url),
        {
          method: peticion.method(),
          headers:
            peticion.method() === "POST"
              ? { "Content-Type": "application/json" }
              : {},
          body: peticion.method() === "POST" ? peticion.postData() : undefined,
        }
      );
      await route.fulfill({
        status: respuesta.status,
        headers: Object.fromEntries(respuesta.headers),
        body: await respuesta.text(),
      });
    });
    await page.goto("/#/inicio");
    const resultado = await page.evaluate(async () => {
      const { crear } = await import("/assets/js/almacen.js");
      try {
        await crear(
          "mensajes",
          {
            id: "mensaje-tardio",
            mensaje: "Mensaje ficticio tardío.",
          },
          { timeoutMs: 50 }
        );
        return { resuelta: true };
      } catch (error) {
        return {
          codigo: error.codigo,
          esTiempoEspera: error.esTiempoEspera,
          resultadoIncierto: error.resultadoIncierto,
        };
      }
    });
    expect(resultado).toEqual({
      codigo: "tiempo-espera",
      esTiempoEspera: true,
      resultadoIncierto: true,
    });
    liberar();
    await expect
      .poll(async () => {
        const filas = await (await fetch(`${url}/mensajes`)).json();
        return filas.map(({ id }) => id);
      })
      .toEqual(["mensaje-tardio"]);
  } finally {
    liberar();
    servidor.close();
    servidor.closeAllConnections();
  }
});
