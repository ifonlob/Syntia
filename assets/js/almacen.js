import {
  ErrorPeticion,
  leerJson,
  solicitarRespuesta,
  liberarRespuesta,
  validarRespuestaBorrado,
} from "./peticiones.js";

const URL_API =
  globalThis.document?.querySelector('meta[name="syntia-api"]')?.content ===
  "/api"
    ? new URL("/api", window.location.origin).href
    : "http://localhost:3000";

const solicitar = async (
  coleccion,
  metodo,
  { id, dato, parametros } = {},
  opciones = {}
) => {
  const urlColeccion = `${URL_API}/${encodeURIComponent(coleccion)}`;
  const url = new URL(
    id === undefined
      ? urlColeccion
      : `${urlColeccion}/${encodeURIComponent(id)}`
  );
  url.search = new URLSearchParams(parametros).toString();
  // JSON Server 0.17 ignora la igualdad si ninguna fila tiene usuarioId.
  // Excluir los campos ausentes antes de contar y paginar.
  if (coleccion === "entradasDiarias" && url.searchParams.has("usuarioId")) {
    url.searchParams.set("usuarioId_ne", "");
  }
  const opcionesPeticion = { method: metodo };

  if (metodo === "POST" || metodo === "PATCH" || metodo === "PUT") {
    opcionesPeticion.headers = { "Content-Type": "application/json" };
    opcionesPeticion.body = JSON.stringify(dato);
  }

  return solicitarRespuesta(url, opcionesPeticion, {
    metodo,
    coleccion,
    ...opciones,
  });
};

const coincidenCampos = (registro, esperado) =>
  Object.entries(esperado).every(
    ([campo, valor]) =>
      JSON.stringify(registro[campo]) === JSON.stringify(valor)
  );

const confirmarDatosCreacion = (registro, dato, coleccion, status) => {
  if (!coincidenCampos(registro, dato ?? {})) {
    throw new ErrorPeticion("El registro no coincide con el envío original.", {
      codigo: "respuesta-invalida",
      status,
      metodo: "POST",
      coleccion,
      resultadoIncierto: true,
    });
  }
  return registro;
};

export const obtenerTodos = async (coleccion, parametros, opciones) => {
  const respuesta = await solicitar(coleccion, "GET", { parametros }, opciones);
  return leerJson(respuesta, { metodo: "GET", coleccion }, "array");
};

export const obtenerPagina = async (coleccion, parametros, opciones) => {
  const respuesta = await solicitar(coleccion, "GET", { parametros }, opciones);
  const cabeceraTotal = respuesta.headers.get("X-Total-Count");
  const total = Number(cabeceraTotal);

  if (!cabeceraTotal || !Number.isSafeInteger(total) || total < 0) {
    liberarRespuesta(respuesta);
    throw new ErrorPeticion("La respuesta del servidor no es válida.", {
      codigo: "respuesta-invalida",
      status: respuesta.status,
      metodo: "GET",
      coleccion,
      reintentable: true,
    });
  }

  return {
    entradas: await leerJson(respuesta, { metodo: "GET", coleccion }, "array"),
    total,
  };
};

export const obtenerPorId = async (coleccion, id, opciones) => {
  const respuesta = await solicitar(coleccion, "GET", { id }, opciones);
  return leerJson(
    respuesta,
    { metodo: "GET", coleccion, idEsperado: id },
    "object-id"
  );
};

export const crear = async (coleccion, dato, opciones) => {
  const respuesta = await solicitar(coleccion, "POST", { dato }, opciones);
  const creado = await leerJson(
    respuesta,
    { metodo: "POST", coleccion, idEsperado: dato?.id },
    "object-id"
  );
  return confirmarDatosCreacion(creado, dato, coleccion, respuesta.status);
};

export const actualizar = async (coleccion, id, dato, opciones) => {
  const cambios = Object.fromEntries(
    Object.entries(dato ?? {}).filter(
      ([campo, valor]) => campo !== "id" && valor !== undefined
    )
  );
  const respuesta = await solicitar(
    coleccion,
    "PATCH",
    { id, dato: cambios },
    opciones
  );
  const actualizado = await leerJson(
    respuesta,
    { metodo: "PATCH", coleccion, idEsperado: id },
    "object-id"
  );
  if (!coincidenCampos(actualizado, cambios)) {
    throw new ErrorPeticion("La respuesta no confirma los cambios enviados.", {
      codigo: "respuesta-invalida",
      status: respuesta.status,
      metodo: "PATCH",
      coleccion,
      reintentable: true,
    });
  }
  return actualizado;
};

export const borrar = async (coleccion, id, opciones) => {
  const respuesta = await solicitar(coleccion, "DELETE", { id }, opciones);
  await validarRespuestaBorrado(respuesta, coleccion);
  return true;
};

export const obtenerEntradasPorFecha = async (usuarioId, fecha, opciones) => {
  const entradas = await obtenerTodos(
    "entradasDiarias",
    { usuarioId, fecha },
    opciones
  );
  return entradas.filter(
    (entrada) =>
      entrada.fecha === fecha && String(entrada.usuarioId ?? "") === usuarioId
  );
};

export const obtenerEntradasPorPeriodo = async (
  usuarioId,
  desde,
  hasta,
  opciones
) => {
  const candidatas = await obtenerTodos(
    "entradasDiarias",
    {
      usuarioId,
      fecha_gte: desde,
      fecha_lte: hasta,
    },
    opciones
  );
  return candidatas.filter(
    (entrada) =>
      String(entrada.usuarioId ?? "") === String(usuarioId) &&
      typeof entrada.fecha === "string" &&
      entrada.fecha >= desde &&
      entrada.fecha <= hasta
  );
};

export const obtenerAparicionesPorEntradas = async (entradas, opciones) => {
  const grupos = await Promise.all(
    entradas.map((entrada) =>
      obtenerTodos("aparicionesSintomas", { entradaId: entrada.id }, opciones)
    )
  );
  const propias = new Set(entradas.map((entrada) => String(entrada.id)));
  return grupos
    .flat()
    .filter((aparicion) => propias.has(String(aparicion.entradaId ?? "")));
};

// Solo recibe identificadores enviados en este intento; nunca borra por fecha.
export const limpiarIntentoEntrada = async (intento, sesionValida) => {
  const { entradaId, usuarioId, aparicionesIds, tomasIds } = intento;
  const comprobarSesion = () => {
    if (!sesionValida()) throw new Error("La sesión ha cambiado.");
  };
  const comprobarEntrada = async () => {
    comprobarSesion();
    const entrada = await obtenerSiExiste("entradasDiarias", entradaId);
    comprobarSesion();
    if (
      entrada &&
      (entrada.id !== entradaId ||
        String(entrada.usuarioId ?? "") !== usuarioId)
    ) {
      throw new Error("No se pudo confirmar la propiedad de la entrada.");
    }
    return entrada;
  };
  const borrarSiExiste = async (coleccion, id) => {
    comprobarSesion();
    try {
      await borrar(coleccion, id);
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  };

  const limpiarDependientes = async (coleccion, ids) => {
    while (ids.length) {
      comprobarSesion();
      const id = ids[0];
      const registro = await obtenerSiExiste(coleccion, id);
      comprobarSesion();
      if (registro) {
        if (
          registro.id !== id ||
          registro.entradaId !== entradaId ||
          !(await comprobarEntrada())
        ) {
          throw new Error("No se pudo confirmar la propiedad del registro.");
        }
        await borrarSiExiste(coleccion, id);
      } else if (id === intento.idDependienteIncierto) {
        // Es el último POST del alta. Si llega antes del DELETE de la entrada,
        // la API rechazará ese borrado y podremos comprobar este mismo ID.
        break;
      }
      // Si se perdió la respuesta de un DELETE, el reintento comprobará el 404.
      ids.shift();
    }
  };

  await limpiarDependientes("aparicionesSintomas", aparicionesIds);
  await limpiarDependientes("tomasMedicacion", tomasIds);
  if (await comprobarEntrada()) {
    await borrarSiExiste("entradasDiarias", intento.entradaId);
    intento.altaNoConfirmada = false;
  }
};

export const crearEntradaConSintomas = async ({
  entrada,
  sintomas,
  usuarioId,
  sesionValida,
  tomas = [],
}) => {
  const comprobarSesion = () => {
    if (!usuarioId || !sesionValida())
      throw new Error("La sesión ha cambiado.");
  };
  comprobarSesion();
  let existentes;
  try {
    existentes = await obtenerEntradasPorFecha(usuarioId, entrada.fecha);
  } catch (causa) {
    const error = new Error("No se pudo comprobar la fecha.", { cause: causa });
    error.fechaNoComprobada = true;
    if (causa instanceof ErrorPeticion) {
      error.codigo = causa.codigo;
      error.status = causa.status;
      error.metodo = causa.metodo;
      error.coleccion = causa.coleccion;
      error.reintentable = causa.reintentable;
      error.resultadoIncierto = causa.resultadoIncierto;
    }
    throw error;
  }
  comprobarSesion();
  if (existentes.length) {
    const error = new Error("Ya existe una entrada para este día.");
    error.fechaOcupada = true;
    throw error;
  }

  const intento = {
    entradaId: `entrada-${crypto.randomUUID()}`,
    usuarioId,
    aparicionesIds: [],
    tomasIds: [],
  };
  try {
    comprobarSesion();
    const creada = await crear("entradasDiarias", {
      ...entrada,
      usuarioId,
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
    intento.altaNoConfirmada =
      error.resultadoIncierto &&
      error.metodo === "POST" &&
      error.coleccion === "entradasDiarias";
    if (error.resultadoIncierto && error.metodo === "POST") {
      if (error.coleccion === "aparicionesSintomas") {
        intento.idDependienteIncierto = intento.aparicionesIds.at(-1);
      } else if (error.coleccion === "tomasMedicacion") {
        intento.idDependienteIncierto = intento.tomasIds.at(-1);
      }
    }
    try {
      await limpiarIntentoEntrada(intento, sesionValida);
      if (error.status === 409 && error.coleccion === "entradasDiarias") {
        error.fechaOcupada = true;
      }
    } catch (errorLimpieza) {
      error.intentoPendiente = intento;
      error.errorLimpieza = errorLimpieza;
    }
    if (intento.altaNoConfirmada) error.idAltaNoConfirmada = intento.entradaId;
    throw error;
  }
};

const obtenerSiExiste = async (coleccion, id, opciones) => {
  try {
    return await obtenerPorId(coleccion, id, opciones);
  } catch (error) {
    if (error.status !== 404) throw error;
    return null;
  }
};

// Confirma los datos creados; si el ID ya pudo haberse guardado, lo consulta
// antes de reenviar el POST.
export const crearComprobandoId = async (
  coleccion,
  dato,
  comprobarPrevio = false,
  antesDeReenviar,
  opciones
) => {
  let guardado;
  if (comprobarPrevio) {
    try {
      guardado = await obtenerSiExiste(coleccion, dato.id, opciones);
    } catch (error) {
      // Si falla la comprobación, sigue sin saberse si el primer POST se aplicó.
      error.resultadoIncierto = true;
      throw error;
    }
    if (!guardado && antesDeReenviar) {
      try {
        await antesDeReenviar();
      } catch (error) {
        if (error.codigo !== "conflicto") error.resultadoIncierto = true;
        throw error;
      }
    }
  }
  return guardado
    ? confirmarDatosCreacion(guardado, dato, coleccion)
    : crear(coleccion, dato, opciones);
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

// Una pasarela puede responder antes de que el servidor termine la escritura.
const escrituraPuedeLlegarTarde = (error) =>
  error.status === 202 ||
  (["PATCH", "PUT", "DELETE"].includes(error.metodo) &&
    (error.codigo === "red" ||
      error.codigo === "cancelada" ||
      error.codigo === "tiempo-espera" ||
      error.codigo === "respuesta-invalida" ||
      error.status >= 500));

// Conserva las operaciones fallidas y recuerda si una compensación no es definitiva.
export const restaurarIntentoEdicion = async (intento, sesionValida) => {
  const { entradaId, usuarioId, operaciones } = intento;
  const comprobarSesion = () => {
    if (!sesionValida()) throw new Error("La sesión ha cambiado.");
  };
  while (operaciones.length) {
    await comprobarPropiedadEntrada(entradaId, usuarioId, sesionValida);
    comprobarSesion();
    try {
      const confirmada = await operaciones.at(-1)(comprobarSesion);
      if (confirmada === false) intento.escrituraSinConfirmar = true;
    } catch (error) {
      if (escrituraPuedeLlegarTarde(error))
        intento.escrituraSinConfirmar = true;
      throw error;
    }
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
    comprobarSesion();
    await actualizar(coleccion, original.id, anteriores);
    return;
  }
  // PATCH no puede devolver un campo al estado «ausente».
  const actual = await obtenerPorId(coleccion, original.id);
  const faltanCamposAjenos = Object.keys(original).some(
    (campo) => !campos.includes(campo) && !Object.hasOwn(actual, campo)
  );
  if (faltanCamposAjenos) {
    // Un PUT a partir de una lectura incompleta eliminaría esos campos.
    throw new ErrorPeticion(
      "No se puede restaurar con un registro incompleto.",
      {
        codigo: "respuesta-invalida",
        metodo: "GET",
        coleccion,
        reintentable: true,
      }
    );
  }
  for (const campo of campos) {
    delete actual[campo];
  }
  const esperado = { ...actual, ...anteriores };
  comprobarSesion();
  const respuesta = await solicitar(coleccion, "PUT", {
    id: original.id,
    dato: esperado,
  });
  const restaurado = await leerJson(
    respuesta,
    { metodo: "PUT", coleccion, idEsperado: original.id },
    "object-id"
  );
  if (
    Object.keys(restaurado).length !== Object.keys(esperado).length ||
    !coincidenCampos(restaurado, esperado)
  ) {
    throw new ErrorPeticion("La respuesta no confirma la restauración.", {
      codigo: "respuesta-invalida",
      status: respuesta.status,
      metodo: "PUT",
      coleccion,
      reintentable: true,
    });
  }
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
      let altaIncierta = false;
      await ejecutar(
        async () => {
          try {
            return await crear(coleccion, dato);
          } catch (error) {
            altaIncierta = error.resultadoIncierto;
            throw error;
          }
        },
        async () => {
          try {
            await borrar(coleccion, dato.id);
          } catch (error) {
            if (error.status !== 404) throw error;
            // La entrada sigue existiendo: el alta puede llegar después del 404.
            if (altaIncierta) return false;
          }
        }
      );
    }
  }
  for (const original of originales) {
    if (!conservados.has(original.id)) {
      await ejecutar(
        () => borrar(coleccion, original.id),
        (comprobarSesion) =>
          crearComprobandoId(coleccion, original, true, comprobarSesion)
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
    if (causa instanceof ErrorPeticion) {
      error.codigo = causa.codigo;
      error.status = causa.status;
      error.metodo = causa.metodo;
      error.coleccion = causa.coleccion;
      error.reintentable = causa.reintentable;
      error.resultadoIncierto = causa.resultadoIncierto;
    }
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
    const cambios = { ...entrada };
    delete cambios.usuarioId;
    if (intento.operaciones.length || Object.keys(cambios).length) {
      cambios.actualizadoEn = ahora;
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
    if (escrituraPuedeLlegarTarde(error)) intento.escrituraSinConfirmar = true;
    try {
      await restaurarIntentoEdicion(intento, sesionValida);
      error.restauracionNoConfirmada = intento.escrituraSinConfirmar;
    } catch (errorRestauracion) {
      error.intentoPendiente = intento;
      error.errorRestauracion = errorRestauracion;
    }
    throw error;
  }
};
