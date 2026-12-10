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
