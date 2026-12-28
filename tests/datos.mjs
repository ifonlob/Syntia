const usuario = {
  id: "auditoria",
  nombreUsuario: "prueba",
  email: "prueba@example.test",
  fechaNacimiento: "1990-01-01",
  aceptaCondiciones: true,
};

export async function preparar(
  page,
  { tema = "light", sesion = true, vacio = false, falla } = {}
) {
  const cuenta = { ...usuario };
  const ahora = new Date();
  const fecha = (dias) => {
    const dia = new Date(ahora);
    dia.setDate(dia.getDate() - dias);
    return dia.toLocaleDateString("sv-SE");
  };
  const db = {
    usuarios: [cuenta],
    entradasDiarias: [0, 1].map((dia) => ({
      id: `entrada-${dia}`,
      usuarioId: usuario.id,
      fecha: fecha(dia),
      horasSueno: 8,
      nivelEnergia: 7,
      nivelEstres: 3,
      notas: "Nota ficticia",
    })),
    definicionesSintomas: [
      { id: "s1", nombre: "Fatiga", categoria: "general" },
    ],
    aparicionesSintomas: [
      {
        id: "a1",
        entradaId: "entrada-0",
        definicionSintomaId: "s1",
        nombreRegistrado: "Fatiga",
        intensidad: 4,
        creadoEn: ahora.toISOString(),
      },
    ],
    medicamentos: [
      { id: "m1", nombre: "Ejemplo", dosisPrescritaTexto: "1 unidad" },
    ],
    tratamientos: [
      {
        id: "t1",
        medicamentoId: "m1",
        vecesAlDia: 1,
        horas: ["09:00"],
        fechaInicio: "2020-01-01",
        fechaFin: null,
      },
    ],
    tomasMedicacion: [],
    mensajes: [
      {
        id: "msg",
        usuarioId: usuario.id,
        nombre: "Prueba",
        email: usuario.email,
        motivo: "otro",
        mensaje: "Mensaje ficticio de la prueba de accesibilidad.",
        creadoEn: ahora.toISOString(),
      },
    ],
  };
  if (vacio) {
    for (const coleccion of Object.keys(db)) {
      if (coleccion !== "usuarios") db[coleccion] = [];
    }
  }
  await page.emulateMedia({ colorScheme: tema });
  await page.addInitScript(
    (cuenta) => {
      if (cuenta && !sessionStorage.getItem("prueba-inicializada")) {
        sessionStorage.setItem("usuarioActivo", JSON.stringify(cuenta));
        sessionStorage.setItem("prueba-inicializada", "1");
      }
    },
    sesion ? cuenta : null
  );
  await page.route("http://localhost:3000/**", async (route) => {
    const peticion = route.request();
    const url = new URL(peticion.url());
    const [, coleccion, id] = url.pathname.split("/");
    const filas = db[coleccion];
    if (!filas) return route.fulfill({ status: 404 });
    if (falla?.(url, peticion)) return route.fulfill({ status: 503 });
    const indice = filas.findIndex((fila) => String(fila.id) === id);
    if (peticion.method() === "POST") {
      const dato = peticion.postDataJSON();
      if (
        dato.id !== undefined &&
        filas.some((fila) => String(fila.id) === String(dato.id))
      ) {
        return route.fulfill({
          status: 500,
          body: "Error: Insert failed, duplicate id",
        });
      }
      const fila = { id: crypto.randomUUID(), ...dato };
      filas.push(fila);
      return route.fulfill({ status: 201, json: fila });
    }
    if (peticion.method() === "DELETE" && indice >= 0) {
      filas.splice(indice, 1);
      return route.fulfill({ json: {} });
    }
    if (peticion.method() === "PATCH" && indice >= 0) {
      Object.assign(filas[indice], peticion.postDataJSON());
      return route.fulfill({ json: filas[indice] });
    }
    if (peticion.method() === "PUT" && indice >= 0) {
      filas[indice] = { ...peticion.postDataJSON(), id: filas[indice].id };
      return route.fulfill({ json: filas[indice] });
    }
    if (id) {
      return indice >= 0
        ? route.fulfill({ json: filas[indice] })
        : route.fulfill({ status: 404 });
    }
    const coincidencias = filas.filter((fila) =>
      [...new Set(url.searchParams.keys())].every((clave) => {
        const valor = url.searchParams.get(clave);
        if (clave.endsWith("_ne"))
          return String(fila[clave.slice(0, -3)] ?? "") !== valor;
        if (clave.endsWith("_gte")) return fila[clave.slice(0, -4)] >= valor;
        if (clave.endsWith("_lte")) return fila[clave.slice(0, -4)] <= valor;
        if (clave.startsWith("_")) return true;
        if (clave === "q") return JSON.stringify(fila).includes(valor);
        return url.searchParams.getAll(clave).includes(String(fila[clave]));
      })
    );
    const camposOrden = (url.searchParams.get("_sort") ?? "")
      .split(",")
      .filter(Boolean);
    const ordenes = (url.searchParams.get("_order") ?? "")
      .split(",")
      .filter(Boolean);
    coincidencias.sort((a, b) => {
      for (const [indiceCampo, campo] of camposOrden.entries()) {
        const comparacion = String(a[campo] ?? "").localeCompare(
          String(b[campo] ?? ""),
          "es",
          { numeric: true }
        );
        if (comparacion !== 0) {
          return ordenes[indiceCampo] === "desc" ? -comparacion : comparacion;
        }
      }
      return 0;
    });
    const limite =
      Number(url.searchParams.get("_limit")) || coincidencias.length;
    const desplazamiento =
      (Number(url.searchParams.get("_page") || 1) - 1) * limite;
    return route.fulfill({
      headers: {
        "X-Total-Count": String(coincidencias.length),
        "Access-Control-Expose-Headers": "X-Total-Count",
      },
      json: coincidencias.slice(desplazamiento, desplazamiento + limite),
    });
  });
  return db;
}
