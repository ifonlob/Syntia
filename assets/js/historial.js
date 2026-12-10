"use strict";

import { obtenerPagina, obtenerTodos } from "./almacen.js";
import { cargarHistorial } from "./ui.js";

export const inicializarHistorial = async (estadoSeccion) => {
  const contenedor = document.querySelector(".contenido-seccion");

  const cabecera = document.createElement("header");
  cabecera.classList.add("seccion-introduccion__cabecera");

  const icono = document.createElement("span");
  icono.classList.add(
    "seccion-introduccion__icono",
    "seccion-introduccion__icono--calendario"
  );
  icono.setAttribute("aria-hidden", "true");

  const titulo = document.createElement("h2");
  titulo.classList.add("seccion-introduccion__titulo");
  titulo.textContent = "Historial de registros";

  const subtitulo = document.createElement("p");
  subtitulo.classList.add("seccion-introduccion__subtitulo");
  subtitulo.textContent = "Consulta tus registros de salud y bienestar";

  const acciones = document.createElement("div");
  acciones.classList.add("seccion-introduccion__acciones");

  const enlaceNuevoRegistro = document.createElement("a");
  enlaceNuevoRegistro.classList.add("boton", "boton--principal");
  enlaceNuevoRegistro.href = "seccion.html?seccion=nuevo-registro";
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
  const indicadorPagina = document.createElement("span");
  indicadorPagina.setAttribute("aria-live", "polite");
  paginacion.append(botonAnterior, indicadorPagina, botonSiguiente);
  contenedor.replaceChildren(cabecera, formulario, resultados, paginacion);

  const dialogo = document.querySelector("#dialogo-detalles");
  const botonCerrar = document.querySelector("#cerrar-dialogo-detalles");
  botonCerrar.addEventListener("click", () => dialogo.close());

  let datosDetalle;
  let ultimaPeticion = 0;
  let temporizadorBusqueda;
  const entradasPorPagina = 10;
  let paginaActual = 1;
  let totalPaginas = 0;

  const actualizarControles = () => {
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
    const texto = campoTexto.value.trim();
    const desde = campoDesde.value;
    const hasta = campoHasta.value;

    if (desde && hasta && desde > hasta) {
      resultados.replaceChildren();
      totalPaginas = 0;
      actualizarControles();
      estadoSeccion.textContent =
        "La fecha 'Desde' debe ser anterior o igual a la fecha 'Hasta'.";
      return;
    }

    const parametros = new URLSearchParams({
      _sort: "fecha,id",
      _order: `${campoOrden.value},asc`,
      _page: String(paginaSolicitada),
      _limit: String(entradasPorPagina),
    });
    if (texto) parametros.set("q", texto);
    if (desde) parametros.set("fecha_gte", desde);
    if (hasta) parametros.set("fecha_lte", hasta);

    estadoSeccion.textContent = "Cargando…";

    try {
      datosDetalle ??= Promise.all([
        obtenerTodos("definicionesSintomas"),
        obtenerTodos("aparicionesSintomas"),
        obtenerTodos("medicamentos"),
        obtenerTodos("tomasMedicacion"),
      ]).catch((error) => {
        datosDetalle = undefined;
        throw error;
      });

      const [{ entradas, total }, detalle] = await Promise.all([
        obtenerPagina("entradasDiarias", parametros),
        datosDetalle,
      ]);

      if (peticion !== ultimaPeticion) return;

      const paginasDisponibles = Math.ceil(total / entradasPorPagina);
      if (paginasDisponibles > 0 && paginaSolicitada > paginasDisponibles) {
        return actualizarListado(peticion, 1, cambioPagina);
      }

      paginaActual = total === 0 ? 1 : paginaSolicitada;
      totalPaginas = paginasDisponibles;
      cargarHistorial(entradas, detalle, Boolean(texto || desde || hasta));
      actualizarControles();
      estadoSeccion.textContent =
        total === 1 ? "1 registro" : `${total} registros`;
    } catch (error) {
      if (peticion !== ultimaPeticion) return;

      console.error("No se pudo cargar el historial:", error);
      if (cambioPagina) {
        estadoSeccion.textContent =
          "No se pudo cambiar de página. Se conserva la última página cargada. Vuelve a intentarlo.";
      } else {
        resultados.replaceChildren();
        totalPaginas = 0;
        estadoSeccion.textContent =
          "No se pudo cargar el historial. Comprueba que el servidor esté disponible y vuelve a intentarlo.";
      }
      actualizarControles();
    }
  };

  const programarActualizacion = (
    retardo,
    paginaSolicitada = 1,
    cambioPagina = false
  ) => {
    clearTimeout(temporizadorBusqueda);
    const peticion = ++ultimaPeticion;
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

  botonAnterior.addEventListener("click", () =>
    programarActualizacion(0, paginaActual - 1, true)
  );
  botonSiguiente.addEventListener("click", () =>
    programarActualizacion(0, paginaActual + 1, true)
  );

  campoTexto.addEventListener("input", () => programarActualizacion(300));
  formulario.addEventListener("change", (evento) => {
    if (evento.target !== campoTexto) programarActualizacion(0);
  });
  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    programarActualizacion(0);
  });

  await programarActualizacion(0);
};
