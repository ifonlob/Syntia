import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import demo from "../scripts/demostracion.cjs";

const fechaReferencia = "2026-12-30";
const abrir = () => demo.arrancarDemostracion({ puerto: 0, fechaReferencia });
const cerrar = (servidor) =>
  new Promise((resolver, rechazar) => {
    servidor.close((error) => (error ? rechazar(error) : resolver()));
    servidor.closeAllConnections();
  });
const origen = (servidor) => `http://127.0.0.1:${servidor.address().port}`;
const entrarApi = async (base) => {
  const respuesta = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "alba@example.test",
      password: "Demo-Alba-21",
    }),
  });
  expect(respuesta.status).toBe(200);
  return respuesta.headers.get("set-cookie").split(";")[0];
};

test("La demo se restaura al reiniciar y solo publica sus recursos ficticios", async () => {
  const primero = await abrir();
  let semilla;
  try {
    const url = origen(primero);
    const cookie = await entrarApi(url);
    semilla = await (
      await fetch(`${url}/api/db`, { headers: { Cookie: cookie } })
    ).json();
    for (const ruta of [
      "/db.json",
      "/opencode.json",
      "/package.json",
      "/api/usuarios.json",
    ]) {
      expect(
        (await fetch(`${url}${ruta}`, { headers: { Cookie: cookie } })).status
      ).toBe(404);
    }

    const entrada = semilla.entradasDiarias[0];
    expect(semilla.usuarios.some(({ id }) => id === entrada.usuarioId)).toBe(
      true
    );
    expect(
      semilla.entradasDiarias.every(({ fecha }) => fecha <= fechaReferencia)
    ).toBe(true);
    for (const aparicion of semilla.aparicionesSintomas) {
      expect(
        semilla.entradasDiarias.some(({ id }) => id === aparicion.entradaId)
      ).toBe(true);
      expect(
        semilla.definicionesSintomas.some(
          ({ id }) => id === aparicion.definicionSintomaId
        )
      ).toBe(true);
    }
    for (const toma of semilla.tomasMedicacion) {
      expect(
        semilla.entradasDiarias.some(({ id }) => id === toma.entradaId)
      ).toBe(true);
      expect(
        semilla.medicamentos.some(({ id }) => id === toma.medicamentoId)
      ).toBe(true);
    }

    const modificar = await fetch(`${url}/api/entradasDiarias/${entrada.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ notas: "Cambio ficticio temporal" }),
    });
    expect(modificar.status).toBe(200);
    expect((await modificar.json()).notas).toBe("Cambio ficticio temporal");
  } finally {
    await cerrar(primero);
  }
  const reiniciada = await abrir();
  try {
    const cookieReiniciada = await entrarApi(origen(reiniciada));
    expect(
      await (
        await fetch(`${origen(reiniciada)}/api/db`, {
          headers: { Cookie: cookieReiniciada },
        })
      ).json()
    ).toEqual(semilla);
  } finally {
    await cerrar(reiniciada);
  }
});

test("La API de demo rechaza duplicados y referencias huérfanas", async () => {
  const servidor = await demo.arrancarDemostracion({
    puerto: 0,
    fechaReferencia: "2026-12-28",
  });
  const url = `${origen(servidor)}/api`;
  const cookie = await entrarApi(origen(servidor));
  const enviar = (coleccion, dato) =>
    fetch(`${url}/${coleccion}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify(dato),
    });
  try {
    const semanaActual = await (
      await fetch(
        `${url}/entradasDiarias?usuarioId=demo-alba&fecha_gte=2026-12-28`,
        { headers: { Cookie: cookie } }
      )
    ).json();
    expect(semanaActual).toHaveLength(1);
    const previa = await (
      await fetch(
        `${url}/entradasDiarias?usuarioId=demo-alba&fecha_lte=2026-12-27&fecha_gte=2026-12-21`,
        { headers: { Cookie: cookie } }
      )
    ).json();
    expect(previa.length).toBeGreaterThan(0);
    const [entrada] = semanaActual;
    expect(
      (await enviar("entradasDiarias", { ...entrada, id: "duplicada-demo" }))
        .status
    ).toBe(409);
    const toma = { id: "toma-prueba", medicamentoId: "demo-medicamento" };
    expect(
      (await enviar("tomasMedicacion", { ...toma, entradaId: "no-existe" }))
        .status
    ).toBe(409);
    const creada = await enviar("tomasMedicacion", {
      ...toma,
      entradaId: entrada.id,
    });
    expect(creada.status).toBe(201);
    expect(creada.headers.get("Location")).toBe(
      `${url}/tomasMedicacion/${toma.id}`
    );
    expect(
      (
        await fetch(`${url}/entradasDiarias/${entrada.id}`, {
          method: "DELETE",
          headers: { Cookie: cookie },
        })
      ).status
    ).toBe(409);
  } finally {
    await cerrar(servidor);
  }
});

test("La demo no usa otro servicio cuando el puerto está ocupado", async () => {
  let peticiones = 0;
  const ajeno = createServer((_req, res) => {
    peticiones++;
    res.end("Servicio ajeno");
  });
  await new Promise((resolver) => ajeno.listen(0, "127.0.0.1", resolver));
  try {
    await expect(
      demo.arrancarDemostracion({
        puerto: ajeno.address().port,
        fechaReferencia,
      })
    ).rejects.toMatchObject({ code: "EADDRINUSE" });
    expect(peticiones).toBe(0);
  } finally {
    await cerrar(ajeno);
  }
});

test("La página de demo inicia sesión y distingue el historial lleno del vacío", async ({
  page,
}) => {
  const servidor = await demo.arrancarDemostracion({ puerto: 0 });
  const url = origen(servidor);
  const peticionesAjenas = [];
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).origin === url) return route.continue();
    peticionesAjenas.push(route.request().url());
    return route.abort();
  });
  const entrar = async (nombre, correo, password) => {
    await page.goto(`${url}/#/login`);
    await page.getByLabel("Nombre de usuario").fill(nombre);
    await page.getByLabel("Correo electrónico").fill(correo);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Iniciar sesión" }).press("Enter");
    await expect(page).toHaveURL(/#\/inicio$/);
    await page.goto(`${url}/#/historial`);
  };
  try {
    await entrar("Demo Alba", "alba@example.test", "Demo-Alba-21");
    await expect(page.locator("#estado-seccion")).toHaveText("14 registros");
    await expect(page.getByRole("button", { name: "Siguiente" })).toBeEnabled();
    await page.goto(`${url}/#/mensajes`);
    await expect(
      page.getByText("Consulta ficticia de Demo Alba para la demostración.")
    ).toBeVisible();
    await expect(
      page.getByText("Consulta ficticia de Demo Bruno para la demostración.")
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Cerrar sesión" }).press("Enter");
    await entrar("Demo Bruno", "bruno@example.test", "Demo-Bruno-21");
    await expect(page.locator("#estado-seccion")).toHaveText("2 registros");
    await page.goto(`${url}/#/mensajes`);
    await expect(
      page.getByText("Consulta ficticia de Demo Bruno para la demostración.")
    ).toBeVisible();
    await expect(
      page.getByText("Consulta ficticia de Demo Alba para la demostración.")
    ).toHaveCount(0);
    await page.getByRole("button", { name: "Cerrar sesión" }).press("Enter");
    await entrar("Demo Cero", "cero@example.test", "Demo-Cero-21");
    await expect(page.locator("#estado-seccion")).toHaveText(
      "Historial vacío."
    );
    await expect(
      page.getByRole("link", { name: "Crear mi primer registro" })
    ).toBeVisible();
    expect(peticionesAjenas).toEqual([]);
  } finally {
    await cerrar(servidor);
  }
});
