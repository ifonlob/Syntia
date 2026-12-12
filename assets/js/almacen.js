const URL_API = "http://localhost:3000";

const solicitar = async (coleccion, metodo, { id, dato, parametros } = {}) => {
  const urlColeccion = `${URL_API}/${encodeURIComponent(coleccion)}`;
  const url = new URL(
    id === undefined
      ? urlColeccion
      : `${urlColeccion}/${encodeURIComponent(id)}`
  );
  url.search = new URLSearchParams(parametros).toString();
  const opciones = { method: metodo };

  if (metodo === "POST" || metodo === "PATCH") {
    opciones.headers = { "Content-Type": "application/json" };
    opciones.body = JSON.stringify(dato);
  }

  const respuesta = await fetch(url, opciones);

  if (!respuesta.ok) {
    const error = new Error(`Error ${respuesta.status} en ${metodo} ${url}`);
    error.status = respuesta.status;
    throw error;
  }

  return respuesta;
};

export const obtenerTodos = async (coleccion, parametros) => {
  const respuesta = await solicitar(coleccion, "GET", { parametros });
  return respuesta.json();
};

export const obtenerPagina = async (coleccion, parametros) => {
  const respuesta = await solicitar(coleccion, "GET", { parametros });
  const cabeceraTotal = respuesta.headers.get("X-Total-Count");
  const total = Number(cabeceraTotal);

  if (!cabeceraTotal || !Number.isSafeInteger(total) || total < 0) {
    throw new Error("La API no devolvió un total de registros válido.");
  }

  return { entradas: await respuesta.json(), total };
};

export const obtenerPorId = async (coleccion, id) => {
  const respuesta = await solicitar(coleccion, "GET", { id });
  return respuesta.json();
};

export const crear = async (coleccion, dato) => {
  const respuesta = await solicitar(coleccion, "POST", { dato });
  return respuesta.json();
};

export const actualizar = async (coleccion, id, dato) => {
  const cambios = { ...dato };
  delete cambios.id;
  const respuesta = await solicitar(coleccion, "PATCH", { id, dato: cambios });
  return respuesta.json();
};

export const borrar = async (coleccion, id) => {
  const respuesta = await solicitar(coleccion, "DELETE", { id });

  if (
    respuesta.status !== 204 &&
    respuesta.headers.get("Content-Type")?.includes("application/json")
  ) {
    await respuesta.json();
  }

  return true;
};

// Solo recibe identificadores propios de un intento; nunca busca datos por fecha.
export const limpiarIntentoEntrada = async (intento) => {
  const borrarSiExiste = async (coleccion, id) => {
    try {
      await borrar(coleccion, id);
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  };

  for (const id of intento.aparicionesIds) {
    await borrarSiExiste("aparicionesSintomas", id);
  }
  for (const id of intento.tomasIds ?? []) {
    await borrarSiExiste("tomasMedicacion", id);
  }
  // Si falla el borrado de un hijo, se conserva la entrada para no dejarlo huérfano.
  if (intento.entradaIntentada) {
    await borrarSiExiste("entradasDiarias", intento.entradaId);
  }
};

export const crearEntradaConSintomas = async (
  entrada,
  sintomas,
  sesionValida,
  tomas = []
) => {
  const intento = {
    entradaId: `entrada-${crypto.randomUUID()}`,
    entradaIntentada: false,
    aparicionesIds: [],
    tomasIds: [],
  };
  const comprobarSesion = () => {
    if (!sesionValida()) throw new Error("La sesión ha cambiado.");
  };

  try {
    comprobarSesion();
    intento.entradaIntentada = true;
    const creada = await crear("entradasDiarias", {
      ...entrada,
      id: intento.entradaId,
    });

    for (const sintoma of sintomas) {
      comprobarSesion();
      const id = `aparicion-${crypto.randomUUID()}`;
      // Se registra antes del POST: su respuesta podría perderse tras guardar.
      intento.aparicionesIds.push(id);
      await crear("aparicionesSintomas", {
        id,
        entradaId: intento.entradaId,
        definicionSintomaId: sintoma.id,
        nombreRegistrado: sintoma.nombre,
        intensidad: sintoma.intensidad,
        creadoEn: entrada.creadoEn,
      });
    }
    for (const toma of tomas) {
      comprobarSesion();
      const id = `toma-${crypto.randomUUID()}`;
      intento.tomasIds.push(id);
      await crear("tomasMedicacion", {
        id,
        entradaId: intento.entradaId,
        medicamentoId: toma.medicamentoId,
        nombreMedicamentoRegistrado: toma.nombreMedicamentoRegistrado,
        dosisTexto: toma.dosisTexto,
        hora: toma.hora,
        estado: "tomada",
        creadoEn: entrada.creadoEn,
      });
    }
    comprobarSesion();
    return creada;
  } catch (error) {
    try {
      await limpiarIntentoEntrada(intento);
    } catch (errorLimpieza) {
      error.intentoPendiente = intento;
      error.errorLimpieza = errorLimpieza;
    }
    throw error;
  }
};
