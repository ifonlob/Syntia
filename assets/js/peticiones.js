import { esIdValido, MAX_HORAS_PAUTA, validarHoraToma } from "./validacion.js";

export const MENSAJE_RESULTADO_INCIERTO =
  "No se pudo confirmar si la operación se completó. Recarga la página y comprueba el estado antes de volver a enviarla.";

export const MENSAJE_COMPROBAR_ENVIO =
  "No se pudo confirmar el resultado. Comprueba el envío con el mismo botón. Se conservarán los datos del intento hasta resolverlo.";

export const MENSAJE_TIEMPO_ESPERADO =
  "La solicitud tardó demasiado. Comprueba la conexión y vuelve a intentarlo.";

// La API es local y las lecturas completas tardan mucho menos; el plazo
// cubre cabeceras y lectura del cuerpo, y cada llamada puede acortarlo.
export const TIEMPO_ESPERADO_MS = 8_000;

const mensajesHttp = {
  400: "La solicitud no es válida.",
  401: "Tu sesión no es válida. Inicia sesión de nuevo.",
  403: "No tienes permiso para realizar esta acción.",
  404: "No se encontró la información solicitada.",
  409: "Ya existe un registro en conflicto con la operación.",
  422: "Los datos no son válidos.",
  429: "Se han enviado demasiadas solicitudes. Espera un momento y vuelve a intentarlo.",
  500: "El servidor devolvió un error. Vuelve a intentarlo.",
  502: "El servidor no está disponible en este momento. Vuelve a intentarlo.",
  503: "El servidor no está disponible en este momento. Vuelve a intentarlo.",
};

const codigosHttp = {
  400: "solicitud-invalida",
  401: "sesion-invalida",
  403: "sin-permiso",
  404: "no-encontrado",
  409: "conflicto",
  422: "datos-invalidos",
  429: "demasiadas-solicitudes",
  500: "error-servidor",
  502: "servidor-no-disponible",
  503: "servidor-no-disponible",
};

const esEscritura = (metodo) => metodo !== "GET";

const estadosEscritura = {
  POST: [201],
  PATCH: [200],
  PUT: [200],
  DELETE: [200, 204],
};

const esReintentable = (metodo, codigo, status) => {
  if (codigo === "red" || codigo === "tiempo-espera") return metodo !== "POST";
  if (codigo === "respuesta-invalida") return metodo !== "POST";
  if (status >= 500) return metodo !== "POST";
  return codigo === "demasiadas-solicitudes";
};

const esResultadoIncierto = (metodo, codigo, status) =>
  esEscritura(metodo) &&
  metodo === "POST" &&
  (codigo === "red" ||
    codigo === "tiempo-espera" ||
    codigo === "respuesta-invalida" ||
    status >= 500);

export class ErrorPeticion extends Error {
  constructor(mensaje, opciones = {}) {
    const {
      codigo = "desconocido",
      status = null,
      metodo = "GET",
      coleccion = null,
      operacion = esEscritura(metodo) ? "escritura" : "lectura",
      reintentable = false,
      resultadoIncierto = false,
      cause,
    } = opciones;
    super(mensaje, cause === undefined ? undefined : { cause });
    this.name = "ErrorPeticion";
    this.codigo = codigo;
    this.status = status;
    this.metodo = metodo;
    this.coleccion = coleccion;
    this.operacion = operacion;
    this.reintentable = reintentable;
    this.resultadoIncierto = resultadoIncierto;
    this.esAusencia = status === 404;
    this.esCancelacion = codigo === "cancelada";
    this.esTiempoEspera = codigo === "tiempo-espera";
    this.esServidor = status >= 500;
  }
}

const mensajeHttp = (status, metodo) => {
  if (status === 404 && esEscritura(metodo)) {
    return "No se encontró el registro que se iba a modificar.";
  }
  if (mensajesHttp[status]) return mensajesHttp[status];
  if (status >= 500) return mensajesHttp[500];
  if (status >= 400) return "La solicitud no se pudo completar.";
  return "La respuesta del servidor no es válida.";
};

const errorHttp = (respuesta, { metodo, coleccion }) => {
  const status = respuesta.status;
  const codigo =
    codigosHttp[status] ?? (status >= 500 ? "error-servidor" : "error-cliente");
  return new ErrorPeticion(mensajeHttp(status, metodo), {
    codigo,
    status,
    metodo,
    coleccion,
    reintentable: esReintentable(metodo, codigo, status),
    resultadoIncierto: esResultadoIncierto(metodo, codigo, status),
  });
};

const errorTiempoEspera = (contexto, cause) => {
  const { metodo = "GET", coleccion = null } = contexto;
  const resultadoIncierto = esResultadoIncierto(metodo, "tiempo-espera", null);
  return new ErrorPeticion(
    resultadoIncierto ? MENSAJE_RESULTADO_INCIERTO : MENSAJE_TIEMPO_ESPERADO,
    {
      codigo: "tiempo-espera",
      metodo,
      coleccion,
      reintentable: esReintentable(metodo, "tiempo-espera", null),
      resultadoIncierto,
      cause,
    }
  );
};

const operacionesRespuesta = new WeakMap();

const finalizarOperacion = (operacion) => {
  if (!operacion || operacion.finalizada) return;
  operacion.finalizada = true;
  if (operacion.temporizador !== null) clearTimeout(operacion.temporizador);
  operacion.signalExterna?.removeEventListener("abort", operacion.revocar);
};

const finalizarRespuesta = (respuesta) => {
  const operacion = operacionesRespuesta.get(respuesta);
  finalizarOperacion(operacion);
  return operacion;
};

export const liberarRespuesta = (respuesta) => {
  finalizarRespuesta(respuesta);
  void respuesta.body?.cancel().catch(() => {});
};

const crearOperacion = ({ signal, timeoutMs }) => {
  const controlador = new AbortController();
  const operacion = {
    controlador,
    temporizador: null,
    timedOut: false,
    finalizada: false,
    signalExterna: signal ?? null,
    revocar: null,
  };
  operacion.revocar = () => controlador.abort(signal?.reason);
  if (signal?.aborted) controlador.abort(signal.reason);
  else signal?.addEventListener("abort", operacion.revocar, { once: true });
  const plazo =
    timeoutMs === null ? null : Number(timeoutMs ?? TIEMPO_ESPERADO_MS);
  if (Number.isFinite(plazo) && plazo > 0) {
    operacion.temporizador = setTimeout(() => {
      operacion.timedOut = true;
      controlador.abort(
        new DOMException("Tiempo de espera agotado", "TimeoutError")
      );
    }, plazo);
  }
  return operacion;
};

export const clasificarErrorPeticion = (
  error,
  { metodo = "GET", coleccion = null } = {}
) => {
  if (error instanceof ErrorPeticion) return error;
  const operacion = esEscritura(metodo) ? "escritura" : "lectura";
  if (error?.name === "TimeoutError") {
    return errorTiempoEspera({ metodo, coleccion }, error);
  }
  if (error?.name === "AbortError") {
    return new ErrorPeticion("La operación se canceló.", {
      codigo: "cancelada",
      metodo,
      coleccion,
      operacion,
      resultadoIncierto: esEscritura(metodo) && metodo === "POST",
      cause: error,
    });
  }
  const resultadoIncierto = esResultadoIncierto(metodo, "red", null);
  return new ErrorPeticion(
    resultadoIncierto
      ? MENSAJE_RESULTADO_INCIERTO
      : operacion === "lectura"
        ? "No se pudo contactar con el servidor. Comprueba que está disponible y vuelve a intentarlo."
        : "No se pudo completar la operación porque no se pudo contactar con el servidor. Vuelve a intentarlo.",
    {
      codigo: "red",
      metodo,
      coleccion,
      operacion,
      reintentable: esReintentable(metodo, "red", null),
      resultadoIncierto,
      cause: error,
    }
  );
};

const errorRespuestaInvalida = (respuesta, { metodo, coleccion }) => {
  finalizarRespuesta(respuesta);
  return new ErrorPeticion(
    esResultadoIncierto(metodo, "respuesta-invalida", respuesta.status)
      ? MENSAJE_RESULTADO_INCIERTO
      : "La respuesta del servidor no es válida.",
    {
      codigo: "respuesta-invalida",
      status: respuesta.status,
      metodo,
      coleccion,
      reintentable: esReintentable(
        metodo,
        "respuesta-invalida",
        respuesta.status
      ),
      resultadoIncierto: esResultadoIncierto(
        metodo,
        "respuesta-invalida",
        respuesta.status
      ),
    }
  );
};

export const solicitarRespuesta = async (
  url,
  opciones = {},
  {
    metodo = "GET",
    coleccion = null,
    signal = opciones.signal,
    timeoutMs = opciones.timeoutMs,
  } = {}
) => {
  const operacion = crearOperacion({ signal, timeoutMs });
  const contexto = { metodo, coleccion };
  let respuesta;
  try {
    respuesta = await fetch(url, {
      ...opciones,
      redirect: esEscritura(metodo) ? "manual" : opciones.redirect,
      credentials: opciones.credentials ?? "same-origin",
      referrerPolicy: "no-referrer",
      signal: operacion.controlador.signal,
    });
  } catch (error) {
    finalizarOperacion(operacion);
    throw operacion.timedOut
      ? errorTiempoEspera(contexto, error)
      : clasificarErrorPeticion(error, contexto);
  }
  if (operacion.controlador.signal.aborted) {
    const error = operacion.controlador.signal.reason;
    finalizarOperacion(operacion);
    throw operacion.timedOut
      ? errorTiempoEspera(contexto, error)
      : clasificarErrorPeticion(error, contexto);
  }
  operacionesRespuesta.set(respuesta, operacion);
  if (
    respuesta.type === "opaqueredirect" ||
    (respuesta.ok &&
      estadosEscritura[metodo] &&
      !estadosEscritura[metodo].includes(respuesta.status))
  ) {
    void respuesta.body?.cancel().catch(() => {});
    throw errorRespuestaInvalida(respuesta, contexto);
  }
  if (!respuesta.ok) {
    // El estado ya es definitivo; el descarte del cuerpo no debe retrasarlo.
    finalizarOperacion(operacion);
    void respuesta.body?.cancel().catch(() => {});
    throw errorHttp(respuesta, contexto);
  }
  return respuesta;
};

const registroValido = (dato, coleccion) => {
  if (!dato || typeof dato !== "object" || !esIdValido(dato.id)) return false;
  for (const clave of [
    "usuarioId",
    "entradaId",
    "medicamentoId",
    "definicionSintomaId",
  ]) {
    if (
      dato[clave] !== null &&
      dato[clave] !== undefined &&
      !esIdValido(dato[clave])
    )
      return false;
  }
  for (const clave of [
    "nombreUsuario",
    "nombre",
    "categoria",
    "descripcion",
    "mensaje",
    "notas",
    "email",
    "creadoEn",
    "actualizadoEn",
    "fecha",
    "fechaNacimiento",
    "fechaInicio",
    "fechaFin",
    "dosisTexto",
    "dosisPrescritaTexto",
    "nombreRegistrado",
    "nombreMedicamentoRegistrado",
    "telefono",
    "motivo",
    "hora",
    "estado",
  ]) {
    const valor = dato[clave];
    if (
      valor !== undefined &&
      valor !== null &&
      (typeof valor !== "string" || valor.length > 10000)
    )
      return false;
  }
  if (coleccion === "definicionesSintomas" && typeof dato.nombre !== "string")
    return false;
  if (coleccion !== "tratamientos") return true;
  return (
    Number.isInteger(dato.vecesAlDia) &&
    dato.vecesAlDia >= 1 &&
    dato.vecesAlDia <= MAX_HORAS_PAUTA &&
    Array.isArray(dato.horas) &&
    dato.horas.length === dato.vecesAlDia &&
    dato.horas.every(
      (hora) => typeof hora === "string" && !validarHoraToma(hora)
    )
  );
};

export const leerJson = async (respuesta, contexto, forma) => {
  const operacion = operacionesRespuesta.get(respuesta);
  let texto;
  try {
    texto = await respuesta.text();
  } catch (error) {
    finalizarOperacion(operacion);
    throw operacion?.timedOut
      ? errorTiempoEspera(contexto, error)
      : clasificarErrorPeticion(error, contexto);
  }
  finalizarOperacion(operacion);
  if (operacion?.timedOut) {
    throw errorTiempoEspera(contexto, operacion.controlador.signal.reason);
  }

  let dato;
  try {
    dato = JSON.parse(texto);
  } catch {
    throw errorRespuestaInvalida(respuesta, contexto);
  }
  const esObjeto = (valor) =>
    valor !== null && typeof valor === "object" && !Array.isArray(valor);
  const valida =
    forma === "array"
      ? Array.isArray(dato) &&
        dato.every((item) => registroValido(item, contexto.coleccion))
      : forma === "object-id"
        ? registroValido(dato, contexto.coleccion) &&
          (contexto.idEsperado === undefined ||
            String(dato.id) === String(contexto.idEsperado))
        : forma === "object"
          ? esObjeto(dato)
          : true;
  if (!valida) {
    throw errorRespuestaInvalida(respuesta, contexto);
  }
  return dato;
};

export const validarRespuestaBorrado = async (respuesta, coleccion) => {
  if (respuesta.status === 204) {
    finalizarRespuesta(respuesta);
    return;
  }

  const contexto = { metodo: "DELETE", coleccion };
  const tipo = respuesta.headers.get("Content-Type")?.split(";")[0];
  if (
    respuesta.status !== 200 ||
    tipo?.trim().toLowerCase() !== "application/json"
  ) {
    throw errorRespuestaInvalida(respuesta, contexto);
  }
  const dato = await leerJson(respuesta, contexto, "object");
  if (Object.keys(dato).length !== 0) {
    throw errorRespuestaInvalida(respuesta, contexto);
  }
};

export const obtenerTexto = async (url, { signal, timeoutMs } = {}) => {
  const contexto = { metodo: "GET", signal, timeoutMs };
  const respuesta = await solicitarRespuesta(url, {}, contexto);
  const operacion = operacionesRespuesta.get(respuesta);
  let texto;
  try {
    texto = await respuesta.text();
  } catch (error) {
    finalizarOperacion(operacion);
    throw operacion?.timedOut
      ? errorTiempoEspera(contexto, error)
      : clasificarErrorPeticion(error, contexto);
  }
  finalizarOperacion(operacion);
  if (operacion?.timedOut) {
    throw errorTiempoEspera(contexto, operacion.controlador.signal.reason);
  }
  return texto;
};

// PATCH y DELETE no usan el diario de altas, pero perder la conexión
// tampoco permite asegurar que el servidor descartara la escritura.
export const escrituraPuedeLlegarTarde = ({ metodo, codigo, status }) =>
  status === 202 ||
  (["PATCH", "DELETE", "PUT"].includes(metodo) &&
    (["red", "cancelada", "tiempo-espera", "respuesta-invalida"].includes(
      codigo
    ) ||
      status >= 500));

export const avisoEscrituraPendiente = (error) => {
  if (error.codigo === "respuesta-invalida") return error.message;
  const causa =
    error.status === 503 || error.status === 502
      ? "El servidor no está disponible en este momento. "
      : "";
  return causa + MENSAJE_RESULTADO_INCIERTO;
};

export const mensajeError = (error, porDefecto) =>
  error instanceof ErrorPeticion ? error.message : porDefecto;
