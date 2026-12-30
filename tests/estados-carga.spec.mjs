import { expect, test } from "@playwright/test";
import { preparar } from "./datos.mjs";

test("Dos cargas con el mismo aviso tienen finalizadores independientes", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/#/historial");
  const estados = await page.evaluate(async () => {
    const { crearEstadoCarga } = await import("/assets/js/estado-carga.js");
    const aviso = document.createElement("p");
    const zona = document.createElement("section");
    const carga = crearEstadoCarga(aviso, zona);
    const leer = () => [
      aviso.textContent,
      zona.getAttribute("aria-busy"),
      aviso.classList.contains("estado-carga--activo"),
    ];
    const anterior = carga.iniciar("Consultando…");
    const vigente = carga.iniciar("Consultando…");
    anterior();
    const durante = leer();
    aviso.textContent = "Consulta completada.";
    vigente();
    return [durante, leer()];
  });
  expect(estados).toEqual([
    ["Consultando…", "true", true],
    ["Consulta completada.", null, false],
  ]);
});

test("Historial en móvil se recupera de un corte de red con una respuesta inmediata", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await preparar(page, { tema: "dark" });
  const listado = (url) =>
    url.pathname === "/entradasDiarias" && url.searchParams.has("_page");
  let cortar;
  await page.route(listado, async (route) => {
    await new Promise((resolver) => {
      cortar = resolver;
    });
    await route.abort("internetdisconnected");
  });
  await page.goto("/#/historial");
  await expect.poll(() => Boolean(cortar)).toBe(true);
  const estado = page.locator("#estado-seccion");
  await expect(estado).toHaveClass(/estado-carga--activo/);
  await expect(estado).toBeInViewport({ ratio: 1 });
  cortar();
  await expect(estado).toContainText("contactar con el servidor");
  const ocupados = page.locator("[aria-busy=true], .estado-carga--activo");
  await expect(ocupados).toHaveCount(0);
  await page.unroute(listado);
  await page.getByRole("button", { name: "Reintentar" }).press("Enter");
  await expect(estado).toHaveText("2 registros");
  await expect(ocupados).toHaveCount(0);
});

test("Si la gráfica no carga, Evolución conserva la tabla y permite reintentar", async ({
  page,
}) => {
  await preparar(page);
  await page.clock.install();
  const patron = "**/assets/vendor/chart.js/chart.umd.min.js";
  await page.route(patron, () => {});
  const peticion = page.waitForRequest(patron);
  await page.goto("/#/evolucion", { waitUntil: "domcontentloaded" });
  await peticion;
  const estado = page.locator(".evolucion__estado-grafica");
  await expect(estado).toHaveText("Cargando la gráfica…");
  const tabla = page.getByRole("table", { name: /^Detalle diario/ });
  await expect(tabla.getByRole("row")).toHaveCount(8);

  await page.clock.runFor(8_001);
  await expect(estado).toHaveText(/No se pudo cargar la gráfica/);
  await expect(tabla.getByRole("row")).toHaveCount(8);
  await expect(page.locator(".evolucion__visualizacion")).not.toHaveAttribute(
    "aria-busy",
    "true"
  );
  await page.unroute(patron);
  await page.locator(".evolucion__reintentar").press("Enter");
  await expect(
    page.getByRole("img", { name: /^Gráfica semanal/ })
  ).toBeVisible();
});

test("Contacto indica el envío sin duplicarlo y conserva el borrador tras un 503", async ({
  page,
}) => {
  await preparar(page, { sesion: false, tema: "dark" });
  let responder;
  let envios = 0;
  await page.route("http://localhost:3000/mensajes", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    envios++;
    await new Promise((resolver) => {
      responder = resolver;
    });
    await route.fulfill({ status: 503, json: {} });
  });
  await page.goto("/#/contacto");
  await page.getByLabel("Nombre", { exact: true }).fill("Prueba ficticia");
  await page.getByLabel("Correo electrónico").fill("prueba@example.test");
  await page.getByLabel("Motivo").selectOption("otra-consulta");
  const borrador = "Contenido ficticio para probar el envío.";
  await page.getByLabel("Mensaje", { exact: true }).fill(borrador);
  const formulario = page.locator("#formulario-contacto");
  const enviar = page.getByRole("button", { name: "Enviar mensaje" });
  const estado = page.locator("#estado-contacto");

  await enviar.press("Enter");
  await expect.poll(() => envios).toBe(1);
  await expect(estado).toHaveRole("status");
  await expect(estado).toHaveText("Guardando el mensaje…");
  await expect(estado).toBeFocused();
  await expect(
    formulario.locator("fieldset[aria-busy=true]").first()
  ).toBeVisible();
  await expect(enviar).toBeDisabled();
  await formulario.evaluate((nodo) => nodo.requestSubmit());
  expect(envios).toBe(1);
  expect(
    await estado.evaluate((nodo) => {
      const estilo = getComputedStyle(nodo, "::before");
      return { contenido: estilo.content, animacion: estilo.animationName };
    })
  ).toEqual({ contenido: '""', animacion: "none" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(
    await estado.evaluate(
      (nodo) => getComputedStyle(nodo, "::before").animationName
    )
  ).toBe("estado-carga-giro");
  responder();
  await expect(estado).not.toContainText("Guardando el mensaje");
  await expect(formulario.locator("[aria-busy=true]")).toHaveCount(0);
  await expect(page.getByLabel("Mensaje", { exact: true })).toHaveValue(
    borrador
  );
  expect(envios).toBe(1);
});

test("La carga de Mensajes es visible y se limpia al navegar sin esperar la API", async ({
  page,
}) => {
  await preparar(page, { tema: "dark" });
  const patron = "http://localhost:3000/mensajes**";
  await page.route(patron, () => {});
  const consulta = page.waitForRequest(patron);
  await page.goto("/#/mensajes");
  await consulta;

  const estado = page.locator("#estado-ruta");
  await expect(estado).toHaveRole("status");
  await expect(estado).toBeVisible();
  await expect(estado).toContainText("Cargando Mensajes");
  await expect(page.locator("#vista-router")).toHaveAttribute(
    "aria-busy",
    "true"
  );

  await page.getByRole("link", { name: "Síntomas" }).press("Enter");
  await expect(
    page.getByRole("heading", { name: "Catálogo de síntomas" })
  ).toBeFocused();
  await expect(estado).toBeEmpty();
  await expect(page.locator("#vista-router")).not.toHaveAttribute(
    "aria-busy",
    "true"
  );
});

test("Historial anuncia una sola carga y una petición antigua no limpia la nueva", async ({
  page,
}) => {
  await preparar(page);
  const ahora = Date.now();
  await page.clock.install({ time: ahora });
  await page.clock.pauseAt(ahora + 1_000);
  const patron = "http://localhost:3000/entradasDiarias**";
  await page.route(patron, (route) => {
    if (new URL(route.request().url()).searchParams.has("_page")) return;
    return route.fallback();
  });
  const esPrimera = (request) => {
    const url = new URL(request.url());
    return (
      url.pathname === "/entradasDiarias" &&
      url.searchParams.has("_page") &&
      !url.searchParams.has("q")
    );
  };
  const primera = page.waitForRequest(esPrimera);
  await page.goto("/#/historial");
  await primera;

  const estado = page.locator("#estado-seccion");
  const resultados = page.locator("#resultados-historial");
  await expect(estado).toHaveRole("status");
  await expect(estado).toContainText("Cargando");
  await expect(page.locator("#estado-ruta")).toBeEmpty();
  await expect(resultados).toHaveAttribute("aria-busy", "true");
  const buscar = page.getByRole("searchbox", { name: "Buscar registros" });
  const abortada = page.waitForEvent("requestfailed", { predicate: esPrimera });
  await buscar.fill("Nota");
  await abortada;
  await page.unroute(patron);
  let responder;
  await page.route(patron, async (route) => {
    await new Promise((resolver) => {
      responder = resolver;
    });
    await route.fallback();
  });
  await page.clock.runFor(301);
  await expect.poll(() => Boolean(responder)).toBe(true);
  await expect(estado).toContainText("Cargando");
  await expect(resultados).toHaveAttribute("aria-busy", "true");
  responder();
  await expect(
    resultados.locator('[data-entrada-id="entrada-0"]')
  ).toBeVisible();
  await expect(estado).toHaveText("2 registros");
  await expect(resultados).not.toHaveAttribute("aria-busy", "true");
  await expect(buscar).toBeFocused();
});

test("Historial mantiene la lista durante una consulta parcial y limpia el timeout", async ({
  page,
}) => {
  await preparar(page);
  await page.clock.install();
  await page.goto("/#/historial");
  const resultados = page.locator("#resultados-historial");
  const tarjeta = resultados.locator('[data-entrada-id="entrada-0"]');
  await expect(tarjeta).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const posicion = await tarjeta.evaluate((nodo) => nodo.offsetTop);
  const consulta = (url) =>
    url.pathname === "/entradasDiarias" && url.searchParams.get("q") === "Nota";
  await page.route(consulta, () => {});

  const peticion = page.waitForRequest((request) =>
    consulta(new URL(request.url()))
  );
  const buscar = page.getByRole("searchbox", { name: "Buscar registros" });
  await buscar.fill("Nota");
  await page.clock.runFor(301);
  await peticion;
  const estado = page.locator("#estado-seccion");
  await expect(estado).toHaveText("Actualizando el historial…");
  await expect(tarjeta).toBeVisible();
  expect(await tarjeta.evaluate((nodo) => nodo.offsetTop)).toBe(posicion);
  await expect(buscar).toBeFocused();

  await page.clock.runFor(8_001);
  await expect(estado).toContainText("La solicitud tardó demasiado");
  await expect(tarjeta).toBeVisible();
  await expect(estado).toContainText("últimos resultados");
  await expect(resultados).not.toHaveAttribute("aria-busy", "true");
  await page.unroute(consulta);
  await page.getByRole("button", { name: "Reintentar" }).press("Enter");
  await expect(tarjeta).toBeVisible();
  await expect(estado).toHaveText("2 registros");
  await expect(resultados).not.toHaveAttribute("aria-busy", "true");
});

test("Editar perfil deja de indicar carga al cambiar de cuenta con la lectura retenida", async ({
  page,
}) => {
  await preparar(page);
  const patron = "http://localhost:3000/usuarios/auditoria";
  await page.route(patron, () => {});
  const consulta = page.waitForRequest(patron);
  await page.goto("/#/registro?editar=1");
  await consulta;
  const formulario = page.locator("#formulario-registro");
  await expect(
    formulario.locator("fieldset[aria-busy=true]").first()
  ).toBeVisible();
  await page.evaluate(async () => {
    const { iniciarSesion } = await import("/assets/js/sesion.js");
    iniciarSesion({ id: "otra", nombreUsuario: "Otra cuenta ficticia" });
  });
  await expect(page.locator("#estado-registro")).toHaveText(
    "Inicia sesión para editar tu perfil."
  );
  await expect(formulario.locator("[aria-busy=true]")).toHaveCount(0);
});

test("Cambiar la fecha durante un reintento no mueve el foco del campo Fecha", async ({
  page,
}) => {
  await preparar(page, { vacio: true });
  let consultas = 0;
  await page.route("http://localhost:3000/entradasDiarias**", (route) => {
    if (!new URL(route.request().url()).searchParams.has("fecha")) {
      return route.fallback();
    }
    consultas++;
    if (consultas === 1) return route.fulfill({ status: 503 });
    if (consultas === 2) return;
    return route.fallback();
  });
  await page.goto("/#/nuevo-registro");
  await page
    .getByRole("button", { name: "Reintentar búsqueda" })
    .press("Enter");
  await expect.poll(() => consultas).toBe(2);
  const campoFecha = page.getByLabel("Fecha", { exact: true });
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  await campoFecha.fill(ayer.toLocaleDateString("sv-SE"));
  await expect.poll(() => consultas).toBe(3);
  await expect(page.getByLabel("Horas de sueño")).toBeEnabled();
  await expect(campoFecha).toBeFocused();
});

test("Cambiar de cuenta durante una lectura de Inicio no conserva datos ni indicadores ajenos", async ({
  page,
}) => {
  const db = await preparar(page);
  db.entradasDiarias.push({
    id: "entrada-otra",
    usuarioId: "otra",
    fecha: db.entradasDiarias[0].fecha,
    horasSueno: 5,
    nivelEnergia: 2,
    nivelEstres: 4,
    notas: "Registro de la otra cuenta",
  });
  const cuentaOriginal = (url) =>
    url.pathname === "/entradasDiarias" &&
    url.searchParams.get("usuarioId") === "auditoria";
  await page.route(cuentaOriginal, () => {});
  const primera = page.waitForRequest((request) =>
    cuentaOriginal(new URL(request.url()))
  );
  await page.goto("/#/inicio");
  await primera;
  const aviso = page.locator(".tarjeta-entrada__fecha");
  await expect(aviso).toHaveText("Consultando tus registros…");

  await page.evaluate(async () => {
    const { iniciarSesion } = await import("/assets/js/sesion.js");
    iniciarSesion({ id: "otra", nombreUsuario: "Otra cuenta ficticia" });
  });
  await expect(page.locator(".metricas-ultimo__valor").first()).toHaveText(
    "5 h"
  );
  await expect(aviso).not.toContainText("Consultando");
  await expect(page.locator(".metricas-ultimo")).not.toHaveAttribute(
    "aria-busy",
    "true"
  );
});
