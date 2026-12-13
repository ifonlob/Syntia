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

  if (metodo === "POST" || metodo === "PATCH" || metodo === "PUT") {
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

const obtenerSiExiste = async (coleccion, id) => {
  try {
    return await obtenerPorId(coleccion, id);
  } catch (error) {
    if (error.status !== 404) throw error;
    return null;
  }
};

const comprobarPropiedadEntrada = async (
  entradaId,
  usuarioId,
  sesionValida
) => {
  const comprobarSesion = () => {
    if (!sesionValida()) throw new Error("La sesión ha cambiado.");
  };
  comprobarSesion();
  const entradas = await obtenerTodos("entradasDiarias", {
    id: entradaId,
    usuarioId,
  });
  comprobarSesion();
  if (
    !entradas.some(
      (entrada) =>
        String(entrada.id) === String(entradaId) &&
        String(entrada.usuarioId ?? "") === usuarioId
    )
  ) {
    const error = new Error("La entrada ya no pertenece al usuario activo.");
    error.propiedadPerdida = true;
    throw error;
  }
};

// Solo se retira del diario una operación cuya restauración ha concluido.
export const restaurarIntentoEdicion = async (intento, sesionValida) => {
  const { entradaId, usuarioId, operaciones } = intento;
  const comprobarSesion = () => {
    if (!sesionValida()) throw new Error("La sesión ha cambiado.");
  };
  while (operaciones.length) {
    await comprobarPropiedadEntrada(entradaId, usuarioId, sesionValida);
    comprobarSesion();
    await operaciones.at(-1)(comprobarSesion);
    operaciones.pop();
  }
};

const restaurarCampos = async (
  coleccion,
  original,
  campos,
  comprobarSesion
) => {
  const anteriores = Object.fromEntries(
    campos
      .filter((campo) => Object.hasOwn(original, campo))
      .map((campo) => [campo, original[campo]])
  );
  if (Object.keys(anteriores).length === campos.length) {
    await actualizar(coleccion, original.id, anteriores);
    return;
  }
  // PATCH no puede devolver un campo al estado «ausente».
  const actual = await obtenerPorId(coleccion, original.id);
  comprobarSesion();
  for (const campo of campos) {
    delete actual[campo];
  }
  await solicitar(coleccion, "PUT", {
    id: original.id,
    dato: { ...actual, ...anteriores },
  });
};

const aplicarDiferencias = async ({
  coleccion,
  originales,
  registros,
  campoEditable,
  crearRegistro,
  ejecutar,
}) => {
  const conservados = new Set();
  for (const registro of registros) {
    const original = originales.find((dato) => dato.id === registro.idOriginal);
    if (original) {
      conservados.add(original.id);
      if (original[campoEditable] !== registro[campoEditable]) {
        await ejecutar(
          () =>
            actualizar(coleccion, original.id, {
              [campoEditable]: registro[campoEditable],
            }),
          (comprobarSesion) =>
            restaurarCampos(
              coleccion,
              original,
              [campoEditable],
              comprobarSesion
            )
        );
      }
    } else {
      const dato = crearRegistro(registro);
      await ejecutar(
        () => crear(coleccion, dato),
        async () => {
          try {
            await borrar(coleccion, dato.id);
          } catch (error) {
            if (error.status !== 404) throw error;
          }
        }
      );
    }
  }
  for (const original of originales) {
    if (!conservados.has(original.id)) {
      await ejecutar(
        () => borrar(coleccion, original.id),
        async (comprobarSesion) => {
          if (!(await obtenerSiExiste(coleccion, original.id))) {
            comprobarSesion();
            await crear(coleccion, original);
          }
        }
      );
    }
  }
};

export const guardarEdicionEntrada = async ({
  entradaOriginal,
  aparicionesOriginales = [],
  idsProtegidos = [],
  entrada,
  sintomas,
  tomasOriginales = [],
  tomas = [],
  usuarioId,
  sesionValida,
}) => {
  const entradaId = entradaOriginal.id;
  const intento = { entradaId, usuarioId, operaciones: [] };
  const comprobarSesion = () => {
    if (!sesionValida()) throw new Error("La sesión ha cambiado.");
  };
  const ejecutar = async (operacion, deshacer) => {
    comprobarSesion();
    // La respuesta puede perderse después de que la API aplique el cambio.
    intento.operaciones.push(deshacer);
    return operacion();
  };
  const ahora = new Date().toISOString();
  const protegidos = new Set(idsProtegidos.map(String));
  try {
    await comprobarPropiedadEntrada(entradaId, usuarioId, sesionValida);
  } catch (causa) {
    const error = new Error(
      "No se pudo confirmar la propiedad de la entrada.",
      {
        cause: causa,
      }
    );
    error.propiedadNoConfirmada = true;
    error.propiedadPerdida = causa.propiedadPerdida;
    throw error;
  }

  try {
    await aplicarDiferencias({
      coleccion: "aparicionesSintomas",
      originales: aparicionesOriginales.filter(
        (aparicion) => !protegidos.has(String(aparicion.id))
      ),
      registros: sintomas.map((sintoma) => ({
        ...sintoma,
        idOriginal: sintoma.aparicionId,
      })),
      campoEditable: "intensidad",
      crearRegistro: (sintoma) => ({
        id: `aparicion-${crypto.randomUUID()}`,
        entradaId,
        definicionSintomaId: sintoma.id,
        nombreRegistrado: sintoma.nombre,
        intensidad: sintoma.intensidad,
        creadoEn: ahora,
      }),
      ejecutar,
    });
    await aplicarDiferencias({
      coleccion: "tomasMedicacion",
      originales: tomasOriginales,
      registros: tomas,
      campoEditable: "hora",
      crearRegistro: (toma) => ({
        medicamentoId: toma.medicamentoId,
        nombreMedicamentoRegistrado: toma.nombreMedicamentoRegistrado,
        dosisTexto: toma.dosisTexto,
        hora: toma.hora,
        id: `toma-${crypto.randomUUID()}`,
        entradaId,
        estado: "tomada",
        creadoEn: ahora,
      }),
      ejecutar,
    });
    let actualizada = entradaOriginal;
    if (intento.operaciones.length || Object.keys(entrada).length) {
      const cambios = { ...entrada, actualizadoEn: ahora };
      actualizada = await ejecutar(
        () => actualizar("entradasDiarias", entradaId, cambios),
        (comprobarSesion) =>
          restaurarCampos(
            "entradasDiarias",
            entradaOriginal,
            Object.keys(cambios),
            comprobarSesion
          )
      );
    }
    comprobarSesion();
    return actualizada;
  } catch (error) {
    try {
      await restaurarIntentoEdicion(intento, sesionValida);
    } catch (errorRestauracion) {
      error.intentoPendiente = intento;
      error.errorRestauracion = errorRestauracion;
    }
    throw error;
  }
};
