export const MENSAJE_RESULTADO_INCIERTO =
  "No se pudo confirmar si la operación se completó. Recarga la página y comprueba el estado antes de volver a enviarla.";

export const MENSAJE_COMPROBAR_ENVIO =
  "No se pudo confirmar el resultado. Comprueba el envío con el mismo botón. Se conservarán los datos del intento hasta resolverlo.";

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
  if (codigo === "red") return metodo !== "POST";
  if (codigo === "respuesta-invalida") return metodo !== "POST";
  if (status >= 500) return metodo !== "POST";
  return codigo === "demasiadas-solicitudes";
};

const esResultadoIncierto = (metodo, codigo, status) =>
  esEscritura(metodo) &&
  metodo === "POST" &&
  (codigo === "red" || codigo === "respuesta-invalida" || status >= 500);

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

export const clasificarErrorPeticion = (
  error,
  { metodo = "GET", coleccion = null } = {}
) => {
  if (error instanceof ErrorPeticion) return error;
  const operacion = esEscritura(metodo) ? "escritura" : "lectura";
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

const errorRespuestaInvalida = (respuesta, { metodo, coleccion }) =>
  new ErrorPeticion(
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

export const solicitarRespuesta = async (
  url,
  opciones = {},
  { metodo = "GET", coleccion = null } = {}
) => {
  let respuesta;
  try {
    respuesta = await fetch(
      url,
      esEscritura(metodo) ? { ...opciones, redirect: "manual" } : opciones
    );
  } catch (error) {
    throw clasificarErrorPeticion(error, { metodo, coleccion });
  }
  if (
    respuesta.type === "opaqueredirect" ||
    (respuesta.ok &&
      estadosEscritura[metodo] &&
      !estadosEscritura[metodo].includes(respuesta.status))
  ) {
    void respuesta.body?.cancel().catch(() => {});
    throw errorRespuestaInvalida(respuesta, { metodo, coleccion });
  }
  if (!respuesta.ok) {
    // El estado ya es definitivo; el descarte del cuerpo no debe retrasarlo.
    void respuesta.body?.cancel().catch(() => {});
    throw errorHttp(respuesta, { metodo, coleccion });
  }
  return respuesta;
};

export const leerJson = async (respuesta, contexto, forma) => {
  let texto;
  try {
    texto = await respuesta.text();
  } catch (error) {
    throw clasificarErrorPeticion(error, contexto);
  }

  let dato;
  try {
    dato = JSON.parse(texto);
  } catch {
    throw errorRespuestaInvalida(respuesta, contexto);
  }
  const esObjeto = (valor) =>
    valor !== null && typeof valor === "object" && !Array.isArray(valor);
  const esIdValido = (id) =>
    (typeof id === "string" && id !== "") || typeof id === "number";
  const valida =
    forma === "array"
      ? Array.isArray(dato) &&
        dato.every((item) => esObjeto(item) && esIdValido(item.id))
      : forma === "object-id"
        ? esObjeto(dato) &&
          esIdValido(dato.id) &&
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
  if (respuesta.status === 204) return;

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

export const obtenerTexto = async (url, { signal } = {}) => {
  const respuesta = await solicitarRespuesta(
    url,
    { signal },
    { metodo: "GET" }
  );
  try {
    return await respuesta.text();
  } catch (error) {
    throw clasificarErrorPeticion(error, { metodo: "GET" });
  }
};

export const mensajeError = (error, porDefecto) =>
  error instanceof ErrorPeticion ? error.message : porDefecto;
