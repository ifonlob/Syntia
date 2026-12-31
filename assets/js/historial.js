"use strict";

import { mostrarAviso } from "./aviso.js";
import { obtenerPagina, obtenerTodos } from "./almacen.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { crearEstadoVacio } from "./estado-vacio.js";
import { EVENTO_SESION, obtenerSesion } from "./sesion.js";
import { ErrorPeticion, mensajeError } from "./peticiones.js";
import { cargarHistorial } from "./ui.js";
import { esFechaValida } from "./validacion.js";

export const montarHistorial = async (contenedor, { signal } = {}) => {
  if (!contenedor || signal?.aborted) return;
  const estadoSeccion = document.createElement("p");
  estadoSeccion.id = "estado-seccion";

  const cabecera = document.createElement("header");
  cabecera.classList.add("seccion-introduccion__cabecera");

  const icono = document.createElement("span");
  icono.classList.add(
    "seccion-introduccion__icono",
    "seccion-introduccion__icono--calendario"
  );
  icono.setAttribute("aria-hidden", "true");

  const titulo = document.createElement("h1");
  titulo.classList.add("seccion-introduccion__titulo");
  titulo.textContent = "Historial de registros";

  const subtitulo = document.createElement("p");
  subtitulo.classList.add("seccion-introduccion__subtitulo");
  subtitulo.textContent = "Consulta tus registros de salud y bienestar";

  const acciones = document.createElement("div");
  acciones.classList.add("seccion-introduccion__acciones");

  const enlaceNuevoRegistro = document.createElement("a");
  enlaceNuevoRegistro.classList.add("boton", "boton--principal");
  enlaceNuevoRegistro.href = "#/nuevo-registro";
  enlaceNuevoRegistro.textContent = "Nuevo registro";
  acciones.append(enlaceNuevoRegistro);

  cabecera.append(icono, titulo, subtitulo, acciones);

  const formulario = document.createElement("form");
  formulario.id = "filtros-historial";
  formulario.classList.add("historial__filtros");
  formulario.setAttribute("role", "search");
  formulario.setAttribute("aria-label", "Historial");

  const campoTexto = document.createElement("input");
  campoTexto.type = "search";
  campoTexto.name = "texto";
  campoTexto.placeholder = "Ej.: cansancio";

  const campoDesde = document.createElement("input");
  campoDesde.type = "date";
  campoDesde.name = "desde";

  const campoHasta = document.createElement("input");
  campoHasta.type = "date";
  campoHasta.name = "hasta";

  const campoOrden = document.createElement("select");
  campoOrden.name = "orden";

  const opcionRecientes = document.createElement("option");
  opcionRecientes.value = "desc";
  opcionRecientes.textContent = "Más recientes primero";

  const opcionAntiguas = document.createElement("option");
  opcionAntiguas.value = "asc";
  opcionAntiguas.textContent = "Más antiguas primero";

  campoOrden.append(opcionRecientes, opcionAntiguas);

  const anadirCampo = (textoEtiqueta, campo) => {
    const etiqueta = document.createElement("label");
    etiqueta.textContent = textoEtiqueta;
    etiqueta.append(campo);
    formulario.append(etiqueta);
  };

  anadirCampo("Buscar registros", campoTexto);
  anadirCampo("Desde", campoDesde);
  anadirCampo("Hasta", campoHasta);
  anadirCampo("Ordenar por fecha", campoOrden);

  const resultados = document.createElement("div");
  resultados.id = "resultados-historial";
  const cargaListado = crearEstadoCarga(estadoSeccion, resultados, { signal });
  const estadoDetalle = document.createElement("p");

  const paginacion = document.createElement("nav");
  paginacion.classList.add("historial__paginacion");
  paginacion.setAttribute("aria-label", "Paginación del historial");
  paginacion.hidden = true;

  const crearBotonPagina = (texto) => {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.classList.add("boton", "boton--principal");
    boton.textContent = texto;
    return boton;
  };

  const botonAnterior = crearBotonPagina("Anterior");
  const botonSiguiente = crearBotonPagina("Siguiente");
  const botonReintentar = crearBotonPagina("Reintentar");
  botonReintentar.hidden = true;
  const indicadorPagina = document.createElement("span");
  indicadorPagina.id = "indicador-pagina-historial";
  indicadorPagina.tabIndex = -1;
  indicadorPagina.setAttribute("aria-live", "polite");
  paginacion.append(botonAnterior, indicadorPagina, botonSiguiente);
  contenedor.replaceChildren(
    estadoSeccion,
    cabecera,
    formulario,
    estadoDetalle,
    resultados,
    paginacion,
    botonReintentar
  );

  const dialogo = document.querySelector("#dialogo-detalles");
  const botonCerrar = document.querySelector("#cerrar-dialogo-detalles");
  const contenidoDialogo = dialogo.querySelector("#contenido-detalles");
  const cargaDetalle = crearEstadoCarga(estadoDetalle, contenidoDialogo, {
    signal,
  });
  botonCerrar.addEventListener("click", () => dialogo.close(), { signal });
  dialogo.addEventListener(
    "keydown",
    (evento) => {
      if (evento.key !== "Tab") return;
      if (evento.shiftKey && document.activeElement === botonCerrar) {
        evento.preventDefault();
        contenidoDialogo.focus();
      } else if (
        !evento.shiftKey &&
        document.activeElement === contenidoDialogo
      ) {
        evento.preventDefault();
        botonCerrar.focus();
      }
    },
    { signal }
  );

  let catalogos;
  let usuarioId;
  let ultimaPeticion = 0;
  let ultimoDetalle = 0;
  let controladorBusqueda;
  let temporizadorBusqueda;
  const entradasPorPagina = 10;
  let paginaActual = 1;
  let totalPaginas = 0;

  const perteneceAlUsuario = (entrada, propietario) =>
    Boolean(propietario) && String(entrada.usuarioId ?? "") === propietario;

  const sesionVigente = (propietario) =>
    Boolean(propietario) && obtenerSesion()?.id === propietario;

  signal?.addEventListener(
    "abort",
    () => {
      controladorBusqueda?.abort();
      clearTimeout(temporizadorBusqueda);
      if (dialogo.open) dialogo.close();
      dialogo
        .querySelectorAll(
          "#fecha-detalle, .dialogo-detalles__valor, .dialogo-detalles__lista, #nota-personal-detalle"
        )
        .forEach((elemento) => elemento.replaceChildren());
    },
    { once: true }
  );

  const comprobarDetalle = async (entrada, propietario, boton) => {
    const detalle = ++ultimoDetalle;
    const sigueVisible = () =>
      !signal?.aborted &&
      boton.isConnected &&
      detalle === ultimoDetalle &&
      sesionVigente(propietario);
    if (!sigueVisible() || !perteneceAlUsuario(entrada, propietario)) {
      return false;
    }

    const terminarCarga = cargaDetalle.iniciar("Comprobando el detalle…");
    try {
      const [actual] = await obtenerTodos(
        "entradasDiarias",
        {
          id: entrada.id,
          usuarioId: propietario,
        },
        { signal }
      );
      if (!sigueVisible()) return false;
      if (
        actual &&
        String(actual.id) === String(entrada.id) &&
        perteneceAlUsuario(actual, propietario)
      ) {
        return true;
      }

      mostrarAviso(
        estadoDetalle,
        "error",
        "Esta entrada ya no está disponible en tu historial."
      );
      return false;
    } catch (error) {
      if (sigueVisible()) {
        console.error("No se pudo comprobar la entrada:", error);
        mostrarAviso(
          estadoDetalle,
          "error",
          "No se pudo abrir el detalle. Vuelve a pulsar Ver detalles para reintentar."
        );
      }
      return false;
    } finally {
      terminarCarga();
    }
  };

  const actualizarControles = () => {
    if (totalPaginas === 0 && paginacion.contains(document.activeElement)) {
      campoTexto.focus();
    }
    paginacion.hidden = totalPaginas === 0;
    indicadorPagina.textContent = paginacion.hidden
      ? ""
      : `Página ${paginaActual} de ${totalPaginas}`;
    botonAnterior.disabled = paginaActual <= 1;
    botonSiguiente.disabled = paginaActual >= totalPaginas;
  };

  const actualizarListado = async (
    peticion,
    paginaSolicitada,
    cambioPagina
  ) => {
    const propietario = usuarioId;
    const peticionVigente = () =>
      !signal?.aborted &&
      peticion === ultimaPeticion &&
      sesionVigente(propietario);
    if (!peticionVigente()) return;

    const texto = campoTexto.value.trim();
    const desde = campoDesde.value;
    const hasta = campoHasta.value;

    if (desde && hasta && desde > hasta) {
      cargaListado.limpiar();
      resultados.replaceChildren();
      totalPaginas = 0;
      actualizarControles();
      mostrarAviso(
        estadoSeccion,
        "error",
        "La fecha 'Desde' debe ser anterior o igual a la fecha 'Hasta'."
      );
      return;
    }

    const parametros = new URLSearchParams({
      usuarioId: propietario,
      _sort: "fecha,id",
      _order: `${campoOrden.value},asc`,
      _page: String(paginaSolicitada),
      _limit: String(entradasPorPagina),
    });
    if (texto) parametros.set("q", texto);
    if (desde) parametros.set("fecha_gte", desde);
    if (hasta) parametros.set("fecha_lte", hasta);

    const terminarCarga = cargaListado.iniciar(
      resultados.hasChildNodes() ? "Actualizando el historial…" : "Cargando…"
    );

    try {
      const { entradas, total } = await obtenerPagina(
        "entradasDiarias",
        parametros,
        { signal: controladorBusqueda.signal }
      );
      if (!peticionVigente()) return;

      const paginasDisponibles = Math.ceil(total / entradasPorPagina);
      const esperadas = Math.max(
        0,
        Math.min(
          entradasPorPagina,
          total - (paginaSolicitada - 1) * entradasPorPagina
        )
      );
      if (
        entradas.length !== esperadas ||
        entradas.some(({ fecha }) => !esFechaValida(fecha))
      ) {
        throw new ErrorPeticion("La respuesta del servidor no es válida.", {
          codigo: "respuesta-invalida",
        });
      }
      if (paginasDisponibles > 0 && paginaSolicitada > paginasDisponibles) {
        return actualizarListado(peticion, 1, cambioPagina);
      }

      if (
        entradas.some((entrada) => !perteneceAlUsuario(entrada, propietario))
      ) {
        throw new Error("La API devolvió entradas ajenas al usuario activo.");
      }

      let detalle = [[], [], [], []];
      if (entradas.length) {
        const porEntradas = new URLSearchParams();
        entradas.forEach(({ id }) => porEntradas.append("entradaId", id));

        catalogos ??= Promise.all([
          obtenerTodos("definicionesSintomas", undefined, { signal }),
          obtenerTodos("medicamentos", undefined, { signal }),
        ]).catch((error) => {
          catalogos = undefined;
          throw error;
        });

        const [[definiciones, medicamentos], apariciones, tomas] =
          await Promise.all([
            catalogos,
            obtenerTodos("aparicionesSintomas", porEntradas, {
              signal: controladorBusqueda.signal,
            }),
            obtenerTodos("tomasMedicacion", porEntradas, {
              signal: controladorBusqueda.signal,
            }),
          ]);
        if (!peticionVigente()) return;
        detalle = [definiciones, apariciones, medicamentos, tomas];
      }

      paginaActual = total === 0 ? 1 : paginaSolicitada;
      totalPaginas = paginasDisponibles;
      if (resultados.contains(document.activeElement)) campoTexto.focus();
      const hayFiltros = Boolean(texto || desde || hasta);
      if (entradas.length) {
        cargarHistorial(entradas, detalle, (entrada, boton) =>
          comprobarDetalle(entrada, propietario, boton)
        );
      } else {
        const accion = hayFiltros
          ? crearBotonPagina("Limpiar filtros")
          : enlaceNuevoRegistro.cloneNode();
        if (hayFiltros) {
          accion.addEventListener(
            "click",
            () => {
              formulario.reset();
              campoTexto.focus();
              void programarActualizacion(0);
            },
            { signal, once: true }
          );
        } else {
          accion.textContent = "Crear mi primer registro";
        }
        resultados.replaceChildren(
          crearEstadoVacio(
            hayFiltros
              ? "No hay registros que coincidan con los criterios elegidos."
              : "Todavía no hay registros diarios.",
            { accion }
          )
        );
      }
      actualizarControles();
      terminarCarga();
      mostrarAviso(
        estadoSeccion,
        "info",
        total === 0
          ? hayFiltros
            ? "Sin coincidencias."
            : "Historial vacío."
          : total === 1
            ? "1 registro"
            : `${total} registros`
      );
    } catch (error) {
      if (!peticionVigente()) return;

      terminarCarga();
      console.error("No se pudo cargar el historial:", error);
      if (cambioPagina) {
        mostrarAviso(
          estadoSeccion,
          "error",
          `No se pudo cambiar de página. Se conserva la última página cargada. ${mensajeError(error, "Vuelve a intentarlo.")}`
        );
      } else {
        const mensaje = mensajeError(
          error,
          "No se pudo cargar el historial. Vuelve a intentarlo."
        );
        mostrarAviso(
          estadoSeccion,
          "error",
          resultados.hasChildNodes()
            ? `${mensaje} Se muestran los últimos resultados cargados.`
            : mensaje
        );
      }
      actualizarControles();
      if (!cambioPagina) {
        botonAnterior.disabled = true;
        botonSiguiente.disabled = true;
      }
      botonReintentar.onclick = () => {
        titulo.tabIndex = -1;
        titulo.focus();
        return programarActualizacion(0, paginaSolicitada, cambioPagina);
      };
      botonReintentar.hidden = false;
    }
  };

  const programarActualizacion = (
    retardo,
    paginaSolicitada = 1,
    cambioPagina = false
  ) => {
    ultimoDetalle++;
    cargaDetalle.limpiar();
    estadoDetalle.textContent = "";
    controladorBusqueda?.abort();
    controladorBusqueda = new AbortController();
    clearTimeout(temporizadorBusqueda);
    if (signal?.aborted) return;
    const peticion = ++ultimaPeticion;
    if (resultados.firstElementChild?.classList.contains("estado-vacio")) {
      if (resultados.contains(document.activeElement)) campoTexto.focus();
      resultados.replaceChildren();
    }
    botonReintentar.hidden = true;
    if (
      document.activeElement === botonAnterior ||
      document.activeElement === botonSiguiente
    ) {
      indicadorPagina.focus();
    }
    botonAnterior.disabled = true;
    botonSiguiente.disabled = true;

    if (retardo === 0) {
      return actualizarListado(peticion, paginaSolicitada, cambioPagina);
    }

    temporizadorBusqueda = setTimeout(
      () => actualizarListado(peticion, paginaSolicitada, cambioPagina),
      retardo
    );
  };

  const actualizarSesion = () => {
    const propietario = obtenerSesion()?.id ?? null;
    if (propietario === usuarioId) return;
    usuarioId = propietario;
    ultimoDetalle++;
    cargaListado.limpiar();
    cargaDetalle.limpiar();
    estadoDetalle.textContent = "";
    controladorBusqueda?.abort();
    clearTimeout(temporizadorBusqueda);
    ultimaPeticion++;

    const focoAnterior = document.activeElement;
    const recuperarFoco =
      dialogo.contains(focoAnterior) || resultados.contains(focoAnterior);
    if (dialogo.open) dialogo.close();
    if (propietario && recuperarFoco) campoTexto.focus();
    dialogo
      .querySelectorAll(
        "#fecha-detalle, .dialogo-detalles__valor, .dialogo-detalles__lista, #nota-personal-detalle"
      )
      .forEach((elemento) => elemento.replaceChildren());
    resultados.replaceChildren();
    formulario.reset();
    formulario.hidden = !propietario;
    botonReintentar.hidden = true;
    botonReintentar.onclick = null;
    paginaActual = 1;
    totalPaginas = 0;
    actualizarControles();

    if (!propietario) {
      mostrarAviso(
        estadoSeccion,
        "warning",
        "Inicia sesión para consultar tu historial."
      );
      return;
    }
    return programarActualizacion(0);
  };

  botonAnterior.addEventListener(
    "click",
    () => programarActualizacion(0, paginaActual - 1, true),
    { signal }
  );
  botonSiguiente.addEventListener(
    "click",
    () => programarActualizacion(0, paginaActual + 1, true),
    { signal }
  );

  campoTexto.addEventListener("input", () => programarActualizacion(300), {
    signal,
  });
  formulario.addEventListener(
    "change",
    (evento) => {
      if (evento.target !== campoTexto) programarActualizacion(0);
    },
    { signal }
  );
  formulario.addEventListener(
    "submit",
    (evento) => {
      evento.preventDefault();
      programarActualizacion(0);
    },
    { signal }
  );

  document.addEventListener(EVENTO_SESION, actualizarSesion, { signal });
  await actualizarSesion();
};
