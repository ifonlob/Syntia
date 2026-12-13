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

// Reconstruye el trabajo pendiente en cada intento; no usa identificadores como autorización.
export const eliminarCuenta = async (usuarioId, sesionValida) => {
  const usuarioIdCadena = String(usuarioId ?? "");
  let activa = true;

  const crearError = (mensaje, marca) => {
    const error = new Error(mensaje);
    error[marca] = true;
    return error;
  };
  const comprobarSesion = () => {
    if (!activa || typeof sesionValida !== "function" || !sesionValida()) {
      activa = false;
      throw crearError("La sesión ha cambiado.", "sesionCambiada");
    }
  };
  const borrarSiExiste = async (coleccion, id) => {
    comprobarSesion();
    try {
      await borrar(coleccion, id);
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  };
  const comprobarCuenta = async () => {
    comprobarSesion();
    const cuenta = await obtenerSiExiste("usuarios", usuarioIdCadena);
    comprobarSesion();
    if (!cuenta || String(cuenta.id) !== usuarioIdCadena) {
      throw crearError("La cuenta ya no existe.", "cuentaInexistente");
    }
  };
  const obtenerEntradasPropias = async () => {
    comprobarSesion();
    const candidatas = await obtenerTodos("entradasDiarias", {
      usuarioId: usuarioIdCadena,
    });
    comprobarSesion();
    return candidatas.filter(
      (entrada) =>
        entrada && String(entrada.usuarioId ?? "") === usuarioIdCadena
    );
  };
  const comprobarEntradaPropia = async (entradaId) => {
    comprobarSesion();
    const entrada = await obtenerSiExiste("entradasDiarias", entradaId);
    comprobarSesion();
    if (
      !entrada ||
      String(entrada.id) !== String(entradaId) ||
      String(entrada.usuarioId ?? "") !== usuarioIdCadena
    ) {
      throw crearError(
        "No se pudo confirmar la propiedad de la entrada.",
        "propiedadPerdida"
      );
    }
    return entrada;
  };
  const obtenerDependientes = async (coleccion, entradaId) => {
    comprobarSesion();
    const candidatas = await obtenerTodos(coleccion, { entradaId });
    comprobarSesion();
    return candidatas.filter(
      (registro) =>
        registro && String(registro.entradaId ?? "") === String(entradaId)
    );
  };
  const comprobarDependiente = async (coleccion, registroId, entradaId) => {
    comprobarSesion();
    const registro = await obtenerSiExiste(coleccion, registroId);
    comprobarSesion();
    if (!registro) return null;
    if (
      String(registro.id) !== String(registroId) ||
      String(registro.entradaId ?? "") !== String(entradaId)
    ) {
      throw crearError(
        "No se pudo confirmar la propiedad del registro.",
        "propiedadPerdida"
      );
    }
    await comprobarEntradaPropia(entradaId);
    await comprobarCuenta();
    comprobarSesion();
    return registro;
  };

  if (!usuarioIdCadena) {
    throw crearError("La cuenta ya no existe.", "cuentaInexistente");
  }

  await comprobarCuenta();
  const entradas = await obtenerEntradasPropias();

  for (const entrada of entradas) {
    for (const coleccion of ["aparicionesSintomas", "tomasMedicacion"]) {
      const dependientes = await obtenerDependientes(coleccion, entrada.id);
      for (const dependiente of dependientes) {
        const registro = await comprobarDependiente(
          coleccion,
          dependiente.id,
          entrada.id
        );
        if (registro) await borrarSiExiste(coleccion, registro.id);
      }
    }

    await comprobarEntradaPropia(entrada.id);
    await comprobarCuenta();
    for (const coleccion of ["aparicionesSintomas", "tomasMedicacion"]) {
      if ((await obtenerDependientes(coleccion, entrada.id)).length) {
        throw crearError(
          "Todavía quedan registros dependientes.",
          "quedanRegistrosPropios"
        );
      }
    }
    await borrarSiExiste("entradasDiarias", entrada.id);
  }

  if ((await obtenerEntradasPropias()).length) {
    throw crearError(
      "Todavía quedan entradas propias.",
      "quedanRegistrosPropios"
    );
  }

  // Desde aquí, este intento ya comprobó hijos y entradas; solo falta la cuenta.
  comprobarSesion();
  const cuentaFinal = await obtenerSiExiste("usuarios", usuarioIdCadena);
  comprobarSesion();
  if (!cuentaFinal || String(cuentaFinal.id) !== usuarioIdCadena) {
    return true;
  }

  try {
    comprobarSesion();
    await borrar("usuarios", usuarioIdCadena);
    return true;
  } catch (error) {
    // Una respuesta perdida puede ocultar un borrado ya aplicado.
    let confirmado;
    try {
      confirmado =
        (await obtenerEntradasPropias()).length === 0 &&
        !(await obtenerSiExiste("usuarios", usuarioIdCadena));
      comprobarSesion();
    } catch (errorVerificacion) {
      if (errorVerificacion.sesionCambiada) throw errorVerificacion;
      confirmado = false;
    }
    if (confirmado) return true;
    throw error;
  }
};

// Conserva las operaciones pendientes si falla una restauración.
export const restaurarIntentoEdicion = async (intento) => {
  while (intento.length) {
    await intento.at(-1)();
    intento.pop();
  }
};

const restaurarCampos = async (coleccion, original, campos) => {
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
          () => restaurarCampos(coleccion, original, [campoEditable])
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
        async () => {
          if (!(await obtenerSiExiste(coleccion, original.id))) {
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
  sesionValida,
}) => {
  const intento = [];
  const comprobarSesion = () => {
    if (!sesionValida()) throw new Error("La sesión ha cambiado.");
  };
  const ejecutar = async (operacion, deshacer) => {
    comprobarSesion();
    // La respuesta puede perderse después de que la API aplique el cambio.
    intento.push(deshacer);
    return operacion();
  };
  const ahora = new Date().toISOString();
  const protegidos = new Set(idsProtegidos.map(String));
  const entradaId = entradaOriginal.id;

  try {
    comprobarSesion();
    await obtenerPorId("entradasDiarias", entradaId);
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
    if (intento.length || Object.keys(entrada).length) {
      const cambios = { ...entrada, actualizadoEn: ahora };
      actualizada = await ejecutar(
        () => actualizar("entradasDiarias", entradaId, cambios),
        () =>
          restaurarCampos(
            "entradasDiarias",
            entradaOriginal,
            Object.keys(cambios)
          )
      );
    }
    comprobarSesion();
    return actualizada;
  } catch (error) {
    try {
      await restaurarIntentoEdicion(intento);
    } catch (errorRestauracion) {
      error.intentoPendiente = intento;
      error.errorRestauracion = errorRestauracion;
    }
    throw error;
  }
};
