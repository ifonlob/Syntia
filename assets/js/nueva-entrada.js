import {
  crearEntradaConSintomas,
  guardarEdicionEntrada,
  limpiarIntentoEntrada,
  obtenerTodos,
  restaurarIntentoEdicion,
} from "./almacen.js";
import { cargarMedicacion, cargarSintomas } from "./ui.js";
import { EVENTO_SESION, obtenerSesion } from "./sesion.js";
import {
  obtenerFechaHoy,
  validarFechaEntrada,
  validarHorasSueno,
  validarHoraToma,
  validarIntensidadSintoma,
  validarNivelDiario,
  validarTomaDuplicada,
} from "./validacion.js";

export const inicializarNuevaEntrada = async (verHistorial) => {
  const contenedor = document.querySelector(".contenido-seccion");
  if (!contenedor) return;

  const titulo = document.createElement("h2");
  titulo.classList.add("seccion-introduccion__titulo");
  titulo.textContent = "Nueva entrada diaria";

  const avisoSesion = document.createElement("p");
  avisoSesion.classList.add("estado-vacio", "aviso-sesion-entrada");
  avisoSesion.append(
    "Para guardar una entrada, inicia sesión y vuelve a abrir esta sección. "
  );
  const enlaceSesion = document.createElement("a");
  enlaceSesion.href = "./login.html";
  enlaceSesion.textContent = "Iniciar sesión";
  avisoSesion.append(enlaceSesion);
  contenedor.replaceChildren(titulo, avisoSesion);

  const sesionInicial = obtenerSesion();
  if (!sesionInicial) return;

  avisoSesion.hidden = true;
  const [catalogo, tratamientos, medicamentos] = await Promise.all([
    obtenerTodos("definicionesSintomas"),
    obtenerTodos("tratamientos"),
    obtenerTodos("medicamentos"),
  ]);
  if (obtenerSesion()?.id !== sesionInicial.id) {
    avisoSesion.hidden = false;
    return;
  }

  const formulario = document.createElement("form");
  formulario.classList.add("formulario-entrada");
  formulario.method = "post";
  formulario.noValidate = true;
  // Plantilla estática: ningún dato del usuario o de la API se interpola en HTML.
  formulario.innerHTML = `
    <fieldset class="formulario-entrada__grupo">
      <legend class="formulario-entrada__leyenda">Cómo ha ido tu día</legend>
      <div class="campo-entrada campo-entrada--fecha">
        <label for="entrada-fecha">Fecha</label>
        <input id="entrada-fecha" name="fecha" type="date" required
          aria-invalid="false" aria-describedby="error-entrada-fecha">
        <p id="error-entrada-fecha" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada">
        <label for="entrada-horasSueno">Horas de sueño</label>
        <input id="entrada-horasSueno" name="horasSueno" type="number"
          min="0" max="24" step="any" required
          aria-invalid="false" aria-describedby="error-entrada-horasSueno">
        <p id="error-entrada-horasSueno" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada">
        <label for="entrada-nivelEnergia">Energía (1–10)</label>
        <input id="entrada-nivelEnergia" name="nivelEnergia" type="number"
          min="1" max="10" step="1" required
          aria-invalid="false" aria-describedby="error-entrada-nivelEnergia">
        <p id="error-entrada-nivelEnergia" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada">
        <label for="entrada-nivelEstres">Estrés (1–10)</label>
        <input id="entrada-nivelEstres" name="nivelEstres" type="number"
          min="1" max="10" step="1" required
          aria-invalid="false" aria-describedby="error-entrada-nivelEstres">
        <p id="error-entrada-nivelEstres" class="campo-entrada__error"></p>
      </div>
      <div class="campo-entrada campo-entrada--ancho">
        <label for="entrada-notas">Nota personal (opcional)</label>
        <textarea id="entrada-notas" name="notas" rows="4"></textarea>
      </div>
      <section class="entrada-sintomas campo-entrada campo-entrada--ancho">
        <h3>Síntomas del día</h3>
        <label for="entrada-sintoma">Añadir un síntoma (opcional)</label>
        <select id="entrada-sintoma" aria-describedby="ayuda-entrada-sintomas"></select>
        <p id="ayuda-entrada-sintomas">
          Selecciona un síntoma e indica su intensidad de 0 a 10.
          Puedes quitarlo antes de guardar.
        </p>
        <p class="entrada-sintomas__estado" role="status"></p>
        <ul class="entrada-sintomas__lista"></ul>
        <p class="entrada-sintomas__historicos" hidden></p>
      </section>
      <section class="entrada-medicacion campo-entrada campo-entrada--ancho">
        <h3>Tomas de tratamientos</h3>
        <p>Revisa las horas y confirma solo las tomas realizadas.
          Sin confirmar significa únicamente «sin tomas registradas».</p>
        <p class="entrada-medicacion__estado" role="status"></p>
        <ul class="entrada-medicacion__lista"></ul>
      </section>
      <section class="entrada-medicacion-puntual campo-entrada campo-entrada--ancho">
        <h3>Medicación puntual</h3>
        <label for="entrada-medicamento-puntual">Añadir un medicamento puntual (opcional)</label>
        <select id="entrada-medicamento-puntual" aria-describedby="ayuda-entrada-medicamento-puntual"></select>
        <p id="ayuda-entrada-medicamento-puntual">
          Los medicamentos con tratamiento vigente en la fecha aparecen
          en la sección anterior. Aquí solo se guardan las tomas confirmadas.
        </p>
        <p class="entrada-medicacion-puntual__estado" role="status"></p>
        <ul class="entrada-medicacion-puntual__lista entrada-medicacion__lista"></ul>
      </section>
      <section class="entrada-medicacion-historica campo-entrada campo-entrada--ancho"
        aria-labelledby="entrada-medicacion-historica-titulo" hidden>
        <h3 id="entrada-medicacion-historica-titulo">Tomas históricas (solo lectura)</h3>
        <p>Estas tomas conservan los datos con los que se registraron.</p>
        <ul class="entrada-resumen__lista"></ul>
      </section>
    </fieldset>
    <button class="boton boton--principal formulario-entrada__enviar" type="submit">
      Guardar entrada
    </button>
    <p class="formulario-entrada__estado" role="status"></p>
  `;
  const grupo = formulario.querySelector("fieldset");
  const camposBase = [...formulario.querySelectorAll("input")];
  const fecha = formulario.querySelector('[name="fecha"]');
  const horasSueno = formulario.querySelector('[name="horasSueno"]');
  const nivelEnergia = formulario.querySelector('[name="nivelEnergia"]');
  const nivelEstres = formulario.querySelector('[name="nivelEstres"]');
  const notas = formulario.querySelector('[name="notas"]');
  const botonGuardar = formulario.querySelector('button[type="submit"]');
  const estado = formulario.querySelector(".formulario-entrada__estado");
  const selectorSintomas = formulario.querySelector("#entrada-sintoma");
  const listaSintomas = formulario.querySelector(".entrada-sintomas__lista");
  const avisoSintomas = formulario.querySelector(".entrada-sintomas__estado");
  const seleccionados = new Map();
  const listaMedicacion = formulario.querySelector(
    ".entrada-medicacion__lista"
  );
  const avisoMedicacion = formulario.querySelector(
    ".entrada-medicacion__estado"
  );
  const selectorPuntual = formulario.querySelector(
    "#entrada-medicamento-puntual"
  );
  const listaPuntual = formulario.querySelector(
    ".entrada-medicacion-puntual__lista"
  );
  const avisoPuntual = formulario.querySelector(
    ".entrada-medicacion-puntual__estado"
  );
  const medicacionHistorica = formulario.querySelector(
    ".entrada-medicacion-historica"
  );
  const historicosSintomas = formulario.querySelector(
    ".entrada-sintomas__historicos"
  );
  const tarjetasPuntuales = new Map();
  let tomasPendientes = [];
  let medicacionModificada = false;
  let contadorSintomas = 0;
  const obtenerCampos = () => [
    ...camposBase,
    ...[...seleccionados.values()].map((item) => item.campo),
    ...tomasPendientes
      .filter((toma) => toma.confirmacion.checked)
      .map((toma) => toma.campo),
  ];
  const botonHistorial = document.createElement("button");
  botonHistorial.classList.add("boton", "boton--principal");
  botonHistorial.type = "button";
  botonHistorial.textContent = "Ver Historial";
  botonHistorial.hidden = true;
  const botonLimpiar = document.createElement("button");
  botonLimpiar.type = "button";
  botonLimpiar.classList.add("boton", "boton--principal");
  botonLimpiar.textContent = "Reintentar limpieza";
  botonLimpiar.hidden = true;
  const botonCancelarEdicion = document.createElement("button");
  botonCancelarEdicion.type = "button";
  botonCancelarEdicion.classList.add("boton", "boton--principal");
  botonCancelarEdicion.textContent = "Cancelar edición";
  botonCancelarEdicion.hidden = true;
  const botonRestaurar = document.createElement("button");
  botonRestaurar.type = "button";
  botonRestaurar.classList.add("boton", "boton--principal");
  botonRestaurar.textContent = "Reintentar restauración";
  botonRestaurar.hidden = true;
  formulario.append(
    botonHistorial,
    botonCancelarEdicion,
    botonRestaurar,
    botonLimpiar
  );

  const resumen = document.createElement("section");
  resumen.classList.add("entrada-resumen");
  resumen.hidden = true;
  resumen.setAttribute("aria-labelledby", "entrada-resumen-titulo");
  const tituloResumen = document.createElement("h3");
  tituloResumen.id = "entrada-resumen-titulo";
  tituloResumen.textContent = "Entrada existente";
  const avisoResumen = document.createElement("p");
  avisoResumen.classList.add("entrada-resumen__aviso");
  avisoResumen.setAttribute("role", "status");
  const datosResumen = document.createElement("ul");
  datosResumen.classList.add("entrada-resumen__datos");
  const tituloSintomasResumen = document.createElement("h4");
  tituloSintomasResumen.textContent = "Síntomas registrados";
  const listaSintomasResumen = document.createElement("ul");
  listaSintomasResumen.classList.add("entrada-resumen__lista");
  const tituloMedicacionResumen = document.createElement("h4");
  tituloMedicacionResumen.textContent = "Medicación registrada";
  const listaMedicacionResumen = document.createElement("ul");
  listaMedicacionResumen.classList.add("entrada-resumen__lista");
  const botonEditarResumen = document.createElement("button");
  botonEditarResumen.type = "button";
  botonEditarResumen.classList.add("boton", "boton--principal");
  botonEditarResumen.textContent = "Editar entrada";
  const botonReintentarBusqueda = document.createElement("button");
  botonReintentarBusqueda.type = "button";
  botonReintentarBusqueda.classList.add("boton", "boton--principal");
  botonReintentarBusqueda.textContent = "Reintentar búsqueda";
  botonReintentarBusqueda.hidden = true;
  const accionesResumen = document.createElement("div");
  accionesResumen.classList.add("entrada-resumen__acciones");
  accionesResumen.append(botonEditarResumen, botonReintentarBusqueda);
  resumen.append(
    tituloResumen,
    avisoResumen,
    datosResumen,
    tituloSintomasResumen,
    listaSintomasResumen,
    tituloMedicacionResumen,
    listaMedicacionResumen,
    accionesResumen
  );
  contenedor.append(resumen, formulario);

  fecha.value = obtenerFechaHoy();
  fecha.max = obtenerFechaHoy();
  let fechaAplicada = fecha.value;
  const tocados = new Set();
  let enviando = false;
  let guardado = false;
  let fechaDuplicada = null;
  let limpiezaPendiente = null;
  let editando = false;
  let entradaExistente = null;
  let originalesEdicion = null;
  let estadoOriginalFormulario = null;
  let secuenciaBusqueda = 0;
  let buscando = false;
  let estadoBusqueda = "pendiente";
  let fechaComprobada = null;
  let restauracionPendiente = null;

  const sesionValida = () => obtenerSesion()?.id === sesionInicial.id;

  const obtenerTomasConfirmadas = () =>
    tomasPendientes
      .filter((toma) => toma.confirmacion.checked)
      .map(({ medicamento, campo, idOriginal }) => ({
        idOriginal,
        medicamentoId: medicamento.id,
        nombreMedicamentoRegistrado: medicamento.nombre,
        dosisTexto: medicamento.dosisPrescritaTexto,
        hora: campo.value,
      }));

  const obtenerError = (campo) => {
    switch (campo.name) {
      case "fecha":
        return (
          validarFechaEntrada(campo.value) ||
          (campo.value === fechaDuplicada
            ? "Ya existe una entrada para ese día."
            : null)
        );
      case "horasSueno":
        return validarHorasSueno(campo.value);
      case "intensidad":
        return validarIntensidadSintoma(campo.value);
      case "horaToma": {
        const toma = tomasPendientes.find((item) => item.campo === campo);
        return (
          validarHoraToma(campo.value) ||
          validarTomaDuplicada(toma.medicamento.id, campo.value, [
            ...obtenerTomasConfirmadas(),
            ...(originalesEdicion?.tomasProtegidas ?? []).filter(
              (toma) => toma.estado === "tomada"
            ),
          ])
        );
      }
      default:
        return validarNivelDiario(campo.value);
    }
  };

  const mostrarError = (campo) => {
    const error = obtenerError(campo);
    formulario.querySelector(`#error-${campo.id}`).textContent = error ?? "";
    campo.setAttribute("aria-invalid", String(Boolean(error)));
    return error;
  };

  const actualizarSesion = () => {
    const valida = sesionValida();
    avisoSesion.hidden = valida;
    grupo.disabled =
      !valida ||
      enviando ||
      guardado ||
      Boolean(limpiezaPendiente) ||
      Boolean(restauracionPendiente);
    const bloquearContenido =
      buscando ||
      estadoBusqueda === "multiple" ||
      Boolean(entradaExistente && !editando);
    [...grupo.children].forEach((elemento) => {
      if (
        elemento.tagName === "LEGEND" ||
        elemento.classList.contains("campo-entrada--fecha")
      ) {
        elemento.inert = false;
      } else {
        elemento.inert = bloquearContenido;
      }
    });
    fecha.disabled =
      !valida ||
      enviando ||
      guardado ||
      Boolean(limpiezaPendiente) ||
      Boolean(restauracionPendiente) ||
      editando;
    botonGuardar.disabled =
      !valida ||
      enviando ||
      guardado ||
      Boolean(limpiezaPendiente) ||
      Boolean(restauracionPendiente) ||
      buscando ||
      estadoBusqueda !== "ok" ||
      fecha.value !== fechaAplicada ||
      fecha.value !== fechaComprobada ||
      obtenerCampos().some(obtenerError);
    botonLimpiar.hidden = !limpiezaPendiente;
    botonLimpiar.disabled = enviando || !limpiezaPendiente;
    botonCancelarEdicion.hidden = !editando || guardado;
    botonCancelarEdicion.disabled =
      enviando || Boolean(restauracionPendiente) || !editando;
    botonRestaurar.hidden = !restauracionPendiente;
    botonRestaurar.disabled = enviando || !restauracionPendiente;
    botonEditarResumen.disabled =
      !valida ||
      enviando ||
      guardado ||
      Boolean(restauracionPendiente) ||
      buscando ||
      estadoBusqueda !== "ok" ||
      !entradaExistente;
    botonReintentarBusqueda.hidden = estadoBusqueda !== "error";
    botonReintentarBusqueda.disabled =
      !valida || enviando || guardado || buscando || editando;
    if (listaMedicacion.childElementCount) {
      const confirmadas = tomasPendientes.filter(
        (toma) => toma.origen === "tratamiento" && toma.confirmacion.checked
      ).length;
      avisoMedicacion.textContent =
        `Tratamientos vigentes el ${fechaAplicada}. ` +
        `Tomas confirmadas: ${confirmadas}.`;
    }
  };

  const mostrarEstado = (mensaje, error = false) => {
    estado.textContent = mensaje;
    estado.dataset.error = String(error);
  };

  const actualizarErroresTomas = () => {
    tomasPendientes.forEach(({ campo, confirmacion }) => {
      if (confirmacion.checked) mostrarError(campo);
    });
  };

  const mostrarResumen = () => {
    if (!entradaExistente) return;
    const { entrada, apariciones, tomas } = entradaExistente;
    tituloResumen.textContent = "Entrada existente";
    avisoResumen.textContent =
      "Ya existe una entrada para este día. Puedes editarla o elegir otra fecha.";
    datosResumen.replaceChildren(
      ...[
        `Fecha: ${entrada.fecha}`,
        `Horas de sueño: ${entrada.horasSueno}`,
        `Energía: ${entrada.nivelEnergia}/10`,
        `Estrés: ${entrada.nivelEstres}/10`,
        `Nota personal: ${entrada.notas || "Sin nota"}`,
      ].map((texto) => {
        const elemento = document.createElement("li");
        elemento.textContent = texto;
        return elemento;
      })
    );
    cargarSintomas(entrada, catalogo, apariciones, listaSintomasResumen);
    cargarMedicacion(entrada, medicamentos, tomas, listaMedicacionResumen);
    botonEditarResumen.hidden = false;
    resumen.hidden = false;
    botonHistorial.hidden = false;
  };

  const mostrarResumenBuscando = () => {
    tituloResumen.textContent = "Comprobando la fecha";
    avisoResumen.textContent =
      "Comprobando si existe una entrada para este día…";
    datosResumen.replaceChildren();
    listaSintomasResumen.replaceChildren();
    listaMedicacionResumen.replaceChildren();
    botonEditarResumen.hidden = true;
    resumen.hidden = false;
    botonHistorial.hidden = true;
  };

  const mostrarResumenError = () => {
    tituloResumen.textContent = "No se pudo comprobar la fecha";
    avisoResumen.textContent =
      "No se ha podido comprobar si existe una entrada para este día. " +
      "Tus datos se conservan y el guardado está bloqueado hasta comprobarlo.";
    datosResumen.replaceChildren();
    listaSintomasResumen.replaceChildren();
    listaMedicacionResumen.replaceChildren();
    botonEditarResumen.hidden = true;
    resumen.hidden = false;
    botonHistorial.hidden = false;
  };

  const mostrarResumenMultiple = () => {
    tituloResumen.textContent = "Varias entradas para este día";
    avisoResumen.textContent =
      "Hay más de una entrada para esta fecha. No se creará ni editará ninguna desde este formulario.";
    datosResumen.replaceChildren();
    listaSintomasResumen.replaceChildren();
    listaMedicacionResumen.replaceChildren();
    botonEditarResumen.hidden = true;
    resumen.hidden = false;
    botonHistorial.hidden = false;
  };

  const buscarEntradaExistente = async () => {
    if (
      editando ||
      guardado ||
      enviando ||
      limpiezaPendiente ||
      restauracionPendiente
    ) {
      return false;
    }
    const fechaValor = fecha.value;
    if (validarFechaEntrada(fechaValor)) {
      secuenciaBusqueda++;
      buscando = false;
      estadoBusqueda = "invalida";
      fechaComprobada = null;
      entradaExistente = null;
      resumen.hidden = true;
      actualizarSesion();
      return false;
    }

    const secuencia = ++secuenciaBusqueda;
    buscando = true;
    estadoBusqueda = "buscando";
    fechaComprobada = null;
    entradaExistente = null;
    fechaDuplicada = null;
    mostrarResumenBuscando();
    actualizarSesion();

    try {
      const existentes = await obtenerTodos("entradasDiarias", {
        fecha: fechaValor,
      });
      if (
        secuencia !== secuenciaBusqueda ||
        fecha.value !== fechaValor ||
        !sesionValida()
      ) {
        return false;
      }
      if (existentes.length === 0) {
        buscando = false;
        estadoBusqueda = "ok";
        fechaComprobada = fechaValor;
        resumen.hidden = true;
        botonHistorial.hidden = true;
        actualizarSesion();
        return true;
      }
      if (existentes.length > 1) {
        buscando = false;
        estadoBusqueda = "multiple";
        fechaComprobada = fechaValor;
        mostrarResumenMultiple();
        actualizarSesion();
        return false;
      }

      const entrada = existentes[0];
      const [apariciones, tomas] = await Promise.all([
        obtenerTodos("aparicionesSintomas", { entradaId: entrada.id }),
        obtenerTodos("tomasMedicacion", { entradaId: entrada.id }),
      ]);
      if (
        secuencia !== secuenciaBusqueda ||
        fecha.value !== fechaValor ||
        !sesionValida()
      ) {
        return false;
      }
      entradaExistente = {
        entrada: structuredClone(entrada),
        apariciones: structuredClone(apariciones),
        tomas: structuredClone(tomas),
      };
      buscando = false;
      estadoBusqueda = "ok";
      fechaComprobada = fechaValor;
      mostrarResumen();
      actualizarSesion();
      return false;
    } catch (error) {
      if (
        secuencia !== secuenciaBusqueda ||
        fecha.value !== fechaValor ||
        !sesionValida()
      ) {
        actualizarSesion();
        return false;
      }
      console.error("No se pudo comprobar la entrada existente:", error);
      buscando = false;
      estadoBusqueda = "error";
      fechaComprobada = null;
      entradaExistente = null;
      mostrarResumenError();
      mostrarEstado(
        "No se ha podido comprobar si existe una entrada para este día. " +
          "El guardado está bloqueado hasta comprobarlo.",
        true
      );
      actualizarSesion();
      return false;
    }
  };

  const asegurarFechaComprobada = async ({ forzar = false } = {}) => {
    if (editando) return true;
    if (validarFechaEntrada(fecha.value)) {
      secuenciaBusqueda++;
      buscando = false;
      estadoBusqueda = "invalida";
      fechaComprobada = null;
      entradaExistente = null;
      resumen.hidden = true;
      mostrarError(fecha);
      actualizarSesion();
      return false;
    }
    if (fecha.value !== fechaAplicada) {
      if (
        medicacionModificada &&
        !window.confirm(
          "Cambiar la fecha descartará los datos de medicación pendientes. " +
            "Se conservarán los síntomas y los demás campos. ¿Quieres cambiar la fecha?"
        )
      ) {
        fecha.value = fechaAplicada;
        mostrarError(fecha);
        actualizarSesion();
        return false;
      }
      fechaAplicada = fecha.value;
      fechaComprobada = null;
      estadoBusqueda = "pendiente";
      entradaExistente = null;
      cargarTratamientos();
    }
    if (!forzar && estadoBusqueda === "ok" && fechaComprobada === fecha.value) {
      return !entradaExistente;
    }
    return buscarEntradaExistente();
  };

  const crearToma = (
    tarjeta,
    medicamento,
    indiceTratamiento,
    indice,
    hora = "",
    origen = "tratamiento"
  ) => {
    const fila = document.createElement("div");
    fila.classList.add("entrada-medicacion__toma");
    const campo = document.createElement("input");
    campo.type = "time";
    campo.name = "horaToma";
    campo.id = `entrada-toma-${indiceTratamiento}-${indice}`;
    campo.value = hora;
    campo.setAttribute("aria-invalid", "false");
    const etiqueta = document.createElement("label");
    etiqueta.htmlFor = campo.id;
    etiqueta.textContent = `Hora de ${medicamento.nombre}, toma ${indice + 1}`;
    const error = document.createElement("p");
    error.id = `error-${campo.id}`;
    error.classList.add("campo-entrada__error");
    campo.setAttribute("aria-describedby", error.id);
    const contenedorHora = document.createElement("div");
    contenedorHora.classList.add("campo-entrada");
    contenedorHora.append(etiqueta, campo, error);
    const confirmacion = document.createElement("input");
    confirmacion.type = "checkbox";
    confirmacion.id = `confirmar-${campo.id}`;
    const etiquetaConfirmacion = document.createElement("label");
    etiquetaConfirmacion.classList.add("entrada-medicacion__confirmacion");
    etiquetaConfirmacion.htmlFor = confirmacion.id;
    etiquetaConfirmacion.append(
      confirmacion,
      `Confirmo la toma ${indice + 1} de ${medicamento.nombre}`
    );
    campo.addEventListener("input", () => {
      medicacionModificada = true;
      actualizarErroresTomas();
    });
    confirmacion.addEventListener("change", () => {
      medicacionModificada = true;
      campo.required = confirmacion.checked;
      if (!confirmacion.checked) {
        tocados.delete(campo);
        error.textContent = "";
        campo.setAttribute("aria-invalid", "false");
      }
      actualizarErroresTomas();
      actualizarSesion();
    });
    fila.append(contenedorHora, etiquetaConfirmacion);
    tarjeta.insertBefore(
      fila,
      tarjeta.querySelector(":scope > .entrada-medicacion__acciones") ??
        tarjeta.querySelector(":scope > button")
    );
    const toma = { medicamento, campo, confirmacion, origen, idOriginal: null };
    tomasPendientes.push(toma);
    return toma;
  };

  const precargarToma = (fila, original) => {
    fila.idOriginal = original.id;
    fila.confirmacion.checked = true;
    fila.campo.required = true;
    const aviso = document.createElement("p");
    aviso.textContent = `Toma registrada · Dosis: ${original.dosisTexto ?? "Sin dosis especificada"}`;
    fila.campo.closest(".entrada-medicacion__toma").prepend(aviso);
  };

  const obtenerTratamientosVigentes = () =>
    tratamientos.filter(
      (tratamiento) =>
        tratamiento.fechaInicio <= fechaAplicada &&
        (!tratamiento.fechaFin || fechaAplicada <= tratamiento.fechaFin)
    );

  const actualizarSelectorPuntual = () => {
    const medicamentosVigentes = new Set(
      obtenerTratamientosVigentes().map((tratamiento) =>
        String(tratamiento.medicamentoId)
      )
    );
    const disponibles = medicamentos.filter(
      (medicamento) =>
        !medicamentosVigentes.has(String(medicamento.id)) &&
        !tarjetasPuntuales.has(String(medicamento.id))
    );
    selectorPuntual.replaceChildren(
      new Option(
        disponibles.length
          ? "Selecciona un medicamento"
          : "No hay medicamentos puntuales disponibles",
        ""
      ),
      ...disponibles.map(
        (medicamento) =>
          new Option(
            `${medicamento.nombre} — ${medicamento.dosisPrescritaTexto}`,
            String(medicamento.id)
          )
      )
    );
    selectorPuntual.disabled = disponibles.length === 0;
  };

  const crearTarjetaPuntual = (medicamento, originales = []) => {
    const id = String(medicamento.id);
    if (tarjetasPuntuales.has(id)) return null;

    const tarjeta = document.createElement("li");
    tarjeta.classList.add(
      "entrada-medicacion__tratamiento",
      "entrada-medicacion-puntual__tarjeta"
    );
    const nombre = document.createElement("h4");
    nombre.textContent = medicamento.nombre;
    const dosis = document.createElement("p");
    dosis.textContent = `Dosis: ${medicamento.dosisPrescritaTexto}`;
    const acciones = document.createElement("div");
    acciones.classList.add("entrada-medicacion__acciones");
    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.classList.add("boton", "boton--principal");
    quitar.textContent = "Quitar";
    quitar.setAttribute("aria-label", `Quitar ${medicamento.nombre}`);
    const botonAnadir = document.createElement("button");
    botonAnadir.type = "button";
    botonAnadir.classList.add("boton", "boton--principal");
    botonAnadir.textContent = "Añadir toma";
    botonAnadir.setAttribute(
      "aria-label",
      `Añadir toma de ${medicamento.nombre}`
    );
    acciones.append(quitar, botonAnadir);
    tarjeta.append(nombre, dosis, acciones);
    listaPuntual.append(tarjeta);
    tarjetasPuntuales.set(id, { medicamento, tarjeta });

    let siguienteIndice = 0;
    const grupoTomas = `puntual-${medicamentos.indexOf(medicamento)}`;
    const agregarToma = (hora) =>
      crearToma(
        tarjeta,
        medicamento,
        grupoTomas,
        siguienteIndice++,
        hora,
        "puntual"
      );
    if (originales.length) {
      originales.forEach((toma) => precargarToma(agregarToma(toma.hora), toma));
    } else {
      agregarToma();
    }
    botonAnadir.addEventListener("click", () => {
      if (!sesionValida() || enviando || guardado || limpiezaPendiente) return;
      const { campo } = agregarToma();
      medicacionModificada = true;
      actualizarSesion();
      campo.focus();
    });
    quitar.addEventListener("click", () => {
      if (!sesionValida() || enviando || guardado || limpiezaPendiente) return;
      tomasPendientes
        .filter(
          (toma) =>
            toma.origen === "puntual" && String(toma.medicamento.id) === id
        )
        .forEach(({ campo }) => tocados.delete(campo));
      tomasPendientes = tomasPendientes.filter(
        (toma) =>
          !(toma.origen === "puntual" && String(toma.medicamento.id) === id)
      );
      tarjetasPuntuales.delete(id);
      tarjeta.remove();
      medicacionModificada = true;
      actualizarSelectorPuntual();
      actualizarErroresTomas();
      actualizarSesion();
      avisoPuntual.textContent = `${medicamento.nombre} quitado de la entrada.`;
      selectorPuntual.focus();
    });
    return tarjeta;
  };

  const cargarTratamientos = (tomasOriginales = []) => {
    tomasPendientes.forEach(({ campo }) => tocados.delete(campo));
    tomasPendientes = [];
    tarjetasPuntuales.clear();
    medicacionModificada = false;
    listaMedicacion.replaceChildren();
    listaPuntual.replaceChildren();
    avisoPuntual.textContent = "Sin medicamentos puntuales añadidos.";
    const vigentes = obtenerTratamientosVigentes();
    avisoMedicacion.textContent = vigentes.length
      ? `Tratamientos vigentes el ${fechaAplicada}. Ninguna toma confirmada.`
      : "No hay tratamientos vigentes para esta fecha.";

    const agregarPorMedicamento = new Map();
    vigentes.forEach((tratamiento, indiceTratamiento) => {
      const medicamento = medicamentos.find(
        (item) => item.id === tratamiento.medicamentoId
      );
      const tarjeta = document.createElement("li");
      tarjeta.classList.add("entrada-medicacion__tratamiento");
      const nombre = document.createElement("h4");
      nombre.textContent = medicamento?.nombre ?? "Medicamento no disponible";
      const dosis = document.createElement("p");
      dosis.textContent = medicamento
        ? `Dosis: ${medicamento.dosisPrescritaTexto}`
        : "No se pueden registrar tomas sin el medicamento asociado.";
      tarjeta.append(nombre, dosis);
      listaMedicacion.append(tarjeta);
      if (!medicamento) return;

      const horas = tratamiento.horas ?? [];
      const cantidad = Math.max(horas.length, tratamiento.vecesAlDia);
      for (let indice = 0; indice < cantidad; indice++) {
        crearToma(
          tarjeta,
          medicamento,
          indiceTratamiento,
          indice,
          horas[indice] ?? ""
        );
      }
      let siguienteIndice = cantidad;
      const agregarToma = (hora) =>
        crearToma(
          tarjeta,
          medicamento,
          indiceTratamiento,
          siguienteIndice++,
          hora
        );
      if (!agregarPorMedicamento.has(medicamento.id)) {
        agregarPorMedicamento.set(medicamento.id, agregarToma);
      }
      const botonAnadir = document.createElement("button");
      botonAnadir.type = "button";
      botonAnadir.classList.add("boton", "boton--principal");
      botonAnadir.textContent = "Añadir toma";
      botonAnadir.setAttribute(
        "aria-label",
        `Añadir toma de ${medicamento.nombre}`
      );
      botonAnadir.addEventListener("click", () => {
        if (!sesionValida() || enviando || guardado || limpiezaPendiente)
          return;
        const { campo } = agregarToma();
        medicacionModificada = true;
        actualizarSesion();
        campo.focus();
      });
      tarjeta.append(botonAnadir);
    });

    // Primero se asignan las coincidencias, incluso si hay varios tratamientos.
    const sinCoincidencia = tomasOriginales.filter((original) => {
      const fila = tomasPendientes.find(
        (toma) =>
          toma.idOriginal === null &&
          toma.medicamento.id === original.medicamentoId &&
          toma.campo.value === original.hora
      );
      if (fila) precargarToma(fila, original);
      return !fila;
    });
    for (const [medicamentoId, agregarToma] of agregarPorMedicamento) {
      sinCoincidencia
        .filter((toma) => toma.medicamentoId === medicamentoId)
        .forEach((toma) => precargarToma(agregarToma(toma.hora), toma));
    }
    for (const medicamento of medicamentos) {
      if (agregarPorMedicamento.has(medicamento.id)) continue;
      const puntuales = sinCoincidencia.filter(
        (toma) => toma.medicamentoId === medicamento.id
      );
      if (puntuales.length) crearTarjetaPuntual(medicamento, puntuales);
    }
    actualizarSelectorPuntual();
  };

  fecha.addEventListener("change", () => {
    if (
      !enviando &&
      !guardado &&
      !limpiezaPendiente &&
      !restauracionPendiente &&
      !editando
    ) {
      void asegurarFechaComprobada();
    }
  });

  selectorPuntual.addEventListener("change", () => {
    if (!sesionValida() || enviando || guardado || limpiezaPendiente) return;
    const medicamento = medicamentos.find(
      (item) => String(item.id) === selectorPuntual.value
    );
    if (!medicamento || tarjetasPuntuales.has(String(medicamento.id))) return;

    crearTarjetaPuntual(medicamento);
    medicacionModificada = true;
    actualizarSelectorPuntual();
    actualizarErroresTomas();
    actualizarSesion();
    avisoPuntual.textContent = `${medicamento.nombre} añadido a la entrada.`;
  });

  const actualizarSelectorSintomas = () => {
    const disponibles = catalogo.filter(
      (sintoma) => !seleccionados.has(String(sintoma.id))
    );
    selectorSintomas.replaceChildren(
      new Option(
        disponibles.length
          ? "Selecciona un síntoma"
          : "No hay más síntomas disponibles",
        ""
      ),
      ...disponibles.map(
        (sintoma) => new Option(sintoma.nombre, String(sintoma.id))
      )
    );
    selectorSintomas.disabled = disponibles.length === 0;
  };

  const anadirSintomaSeleccionado = (
    sintoma,
    intensidad = "",
    aparicionId = null
  ) => {
    const id = String(sintoma.id);
    if (seleccionados.has(id)) return null;

    contadorSintomas++;
    const elemento = document.createElement("li");
    elemento.classList.add("entrada-sintomas__seleccion");
    const nombre = document.createElement("h4");
    nombre.textContent = sintoma.nombre;
    const campo = document.createElement("input");
    campo.type = "number";
    campo.name = "intensidad";
    campo.min = "0";
    campo.max = "10";
    campo.step = "1";
    campo.required = true;
    campo.id = `entrada-intensidad-${contadorSintomas}`;
    campo.value = intensidad === null ? "" : String(intensidad);
    campo.setAttribute("aria-invalid", "false");
    const etiqueta = document.createElement("label");
    etiqueta.htmlFor = campo.id;
    etiqueta.textContent = `Intensidad de ${sintoma.nombre} (0–10)`;
    const error = document.createElement("p");
    error.id = `error-${campo.id}`;
    error.classList.add("campo-entrada__error");
    campo.setAttribute("aria-describedby", error.id);
    const campoContenedor = document.createElement("div");
    campoContenedor.classList.add("campo-entrada");
    campoContenedor.append(etiqueta, campo, error);
    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.classList.add("boton", "boton--principal");
    quitar.textContent = "Quitar";
    quitar.setAttribute("aria-label", `Quitar ${sintoma.nombre}`);
    quitar.addEventListener("click", () => {
      if (enviando || guardado || limpiezaPendiente || restauracionPendiente) {
        return;
      }
      seleccionados.delete(id);
      tocados.delete(campo);
      elemento.remove();
      actualizarSelectorSintomas();
      actualizarSesion();
      avisoSintomas.textContent = `${sintoma.nombre} quitado de la entrada.`;
      selectorSintomas.focus();
    });
    elemento.append(nombre, campoContenedor, quitar);
    seleccionados.set(id, { sintoma, campo, aparicionId });
    listaSintomas.append(elemento);
    actualizarSelectorSintomas();
    actualizarSesion();
    return campo;
  };

  selectorSintomas.addEventListener("change", () => {
    if (enviando || guardado || limpiezaPendiente || restauracionPendiente) {
      return;
    }
    const sintoma = catalogo.find(
      (item) => String(item.id) === selectorSintomas.value
    );
    if (!sintoma) return;
    anadirSintomaSeleccionado(sintoma);
    avisoSintomas.textContent = `${sintoma.nombre} añadido a la entrada.`;
  });

  const valorNumerico = (campo) =>
    campo.value.trim() === "" ? null : Number(campo.value);

  const obtenerDatosGenerales = () => ({
    horasSueno: valorNumerico(horasSueno),
    nivelEnergia: valorNumerico(nivelEnergia),
    nivelEstres: valorNumerico(nivelEstres),
    notas: notas.value.trim(),
  });

  const obtenerEstadoFormulario = () => ({
    ...obtenerDatosGenerales(),
    tomas: obtenerTomasConfirmadas()
      .map(({ idOriginal, medicamentoId, hora }) =>
        JSON.stringify([idOriginal, medicamentoId, hora])
      )
      .sort(),
    sintomas: [...seleccionados.values()]
      .map(({ sintoma, campo }) => ({
        definicionSintomaId: String(sintoma.id),
        intensidad: valorNumerico(campo),
      }))
      .sort((a, b) =>
        a.definicionSintomaId.localeCompare(b.definicionSintomaId)
      ),
  });

  const hayCambiosEdicion = () =>
    !estadoOriginalFormulario ||
    JSON.stringify(obtenerEstadoFormulario()) !==
      JSON.stringify(estadoOriginalFormulario);

  const volverAlHistorial = (confirmarCambios = true) => {
    if (
      confirmarCambios &&
      editando &&
      !guardado &&
      hayCambiosEdicion() &&
      !window.confirm(
        "Tienes cambios sin guardar. Si vuelves al historial, se descartarán y la entrada original permanecerá intacta."
      )
    ) {
      return;
    }
    document.removeEventListener(EVENTO_SESION, actualizarSesion);
    verHistorial();
  };

  const iniciarEdicion = () => {
    if (
      !entradaExistente ||
      editando ||
      buscando ||
      estadoBusqueda !== "ok" ||
      !sesionValida() ||
      enviando ||
      guardado ||
      limpiezaPendiente ||
      restauracionPendiente
    ) {
      return;
    }

    const { entrada, apariciones, tomas } = entradaExistente;
    const tomasEditables = tomas.filter(
      (toma) =>
        toma.estado === "tomada" &&
        !toma.nota &&
        !validarHoraToma(toma.hora) &&
        medicamentos.some(
          (medicamento) => medicamento.id === toma.medicamentoId
        )
    );
    originalesEdicion = {
      entrada: structuredClone(entrada),
      apariciones: structuredClone(apariciones),
      idsProtegidos: [],
      tomas: structuredClone(tomasEditables),
      tomasProtegidas: tomas.filter((toma) => !tomasEditables.includes(toma)),
    };
    editando = true;
    tocados.clear();
    horasSueno.value = entrada.horasSueno;
    nivelEnergia.value = entrada.nivelEnergia;
    nivelEstres.value = entrada.nivelEstres;
    notas.value = entrada.notas ?? "";

    [...seleccionados.values()].forEach(({ campo }) => tocados.delete(campo));
    seleccionados.clear();
    listaSintomas.replaceChildren();

    const protegidos = [];
    for (const aparicion of apariciones) {
      const definicion = catalogo.find(
        (sintoma) =>
          String(sintoma.id) === String(aparicion.definicionSintomaId)
      );
      const campo = definicion
        ? anadirSintomaSeleccionado(
            definicion,
            aparicion.intensidad,
            aparicion.id
          )
        : null;
      if (!campo) protegidos.push(aparicion);
    }
    originalesEdicion.idsProtegidos = protegidos.map(
      (aparicion) => aparicion.id
    );
    historicosSintomas.hidden = protegidos.length === 0;
    historicosSintomas.textContent = protegidos.length
      ? `Síntomas históricos no editables: ${protegidos
          .map((aparicion) => {
            const definicion = catalogo.find(
              (sintoma) =>
                String(sintoma.id) === String(aparicion.definicionSintomaId)
            );
            return `${definicion?.nombre ?? aparicion.nombreRegistrado ?? "Síntoma"} (intensidad ${aparicion.intensidad})`;
          })
          .join(", ")}. Se conservan sin cambios.`
      : "";

    cargarTratamientos(originalesEdicion.tomas);
    const listaHistorica = medicacionHistorica.querySelector("ul");
    medicacionHistorica.hidden = !originalesEdicion.tomasProtegidas.length;
    if (!medicacionHistorica.hidden) {
      cargarMedicacion(
        entrada,
        medicamentos,
        originalesEdicion.tomasProtegidas,
        listaHistorica,
        {
          usarNombreRegistrado: true,
        }
      );
    }
    actualizarErroresTomas();
    estadoOriginalFormulario = obtenerEstadoFormulario();
    resumen.hidden = true;
    botonGuardar.textContent = "Guardar cambios";
    botonHistorial.hidden = true;
    avisoSintomas.textContent =
      "Editando los síntomas de la entrada existente.";
    mostrarEstado("Modo edición: la fecha está bloqueada.");
    actualizarSesion();
    horasSueno.focus();
  };

  botonEditarResumen.addEventListener("click", iniciarEdicion);

  botonReintentarBusqueda.addEventListener("click", () => {
    if (!editando && !enviando && !guardado && !limpiezaPendiente) {
      void buscarEntradaExistente();
    }
  });

  botonCancelarEdicion.addEventListener("click", () => {
    if (
      !editando ||
      enviando ||
      guardado ||
      limpiezaPendiente ||
      restauracionPendiente
    ) {
      return;
    }
    if (
      hayCambiosEdicion() &&
      !window.confirm(
        "Tienes cambios sin guardar. Si cancelas, se descartarán y la entrada original permanecerá intacta."
      )
    ) {
      return;
    }
    volverAlHistorial(false);
  });

  botonRestaurar.addEventListener("click", async () => {
    if (!restauracionPendiente || enviando) return;
    enviando = true;
    actualizarSesion();
    mostrarEstado("Reintentando restaurar la entrada original…");
    try {
      await restaurarIntentoEdicion(restauracionPendiente);
      restauracionPendiente = null;
      mostrarEstado(
        "La entrada se ha restaurado a su estado anterior. " +
          "Se conserva el formulario para reintentarlo o cancelar la edición."
      );
    } catch (error) {
      console.error("No se pudo restaurar la entrada:", error);
      mostrarEstado(
        "La restauración sigue pendiente. Puede haber cambios parciales. " +
          "No cierres esta vista y vuelve a pulsar Reintentar restauración.",
        true
      );
    } finally {
      enviando = false;
      actualizarSesion();
    }
  });

  document.addEventListener(EVENTO_SESION, actualizarSesion);
  botonHistorial.addEventListener("click", volverAlHistorial);

  botonLimpiar.addEventListener("click", async () => {
    if (!limpiezaPendiente || enviando) return;
    enviando = true;
    actualizarSesion();
    mostrarEstado("Reintentando la limpieza…");
    try {
      await limpiarIntentoEntrada(limpiezaPendiente);
      limpiezaPendiente = null;
      mostrarEstado(
        "Limpieza completada. Se conserva el formulario para reintentar el guardado."
      );
    } catch (error) {
      console.error("No se pudo completar la limpieza:", error);
      mostrarEstado(
        "La limpieza sigue pendiente. Puede haber datos parciales. No cierres esta vista y vuelve a reintentar la limpieza.",
        true
      );
    } finally {
      enviando = false;
      actualizarSesion();
    }
  });

  formulario.addEventListener("focusout", ({ target }) => {
    if (
      !obtenerCampos().includes(target) ||
      enviando ||
      guardado ||
      limpiezaPendiente ||
      restauracionPendiente
    )
      return;
    tocados.add(target);
    mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("input", ({ target }) => {
    if (enviando || guardado || limpiezaPendiente || restauracionPendiente)
      return;
    fecha.max = obtenerFechaHoy();
    if (target === fecha) {
      fechaDuplicada = null;
      secuenciaBusqueda++;
      buscando = false;
      if (fecha.value !== fechaComprobada) {
        estadoBusqueda = "pendiente";
        fechaComprobada = null;
      }
    }
    mostrarEstado("");
    botonHistorial.hidden = true;
    if (tocados.has(target)) mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (
      enviando ||
      guardado ||
      limpiezaPendiente ||
      restauracionPendiente ||
      buscando
    ) {
      return;
    }
    if (!sesionValida()) {
      actualizarSesion();
      return;
    }

    fecha.max = obtenerFechaHoy();
    obtenerCampos().forEach((campo) => tocados.add(campo));
    const invalidos = obtenerCampos().filter((campo) => mostrarError(campo));
    actualizarSesion();
    if (invalidos.length) {
      invalidos[0].focus();
      return;
    }

    if (editando) {
      if (!hayCambiosEdicion()) {
        mostrarEstado("No hay cambios para guardar.");
        botonHistorial.hidden = false;
        actualizarSesion();
        return;
      }

      enviando = true;
      actualizarSesion();
      mostrarEstado("Guardando cambios…");
      try {
        const cambios = Object.fromEntries(
          Object.entries(obtenerDatosGenerales()).filter(
            ([campo, valor]) => valor !== estadoOriginalFormulario[campo]
          )
        );
        await guardarEdicionEntrada({
          entradaOriginal: originalesEdicion.entrada,
          aparicionesOriginales: originalesEdicion.apariciones,
          idsProtegidos: originalesEdicion.idsProtegidos,
          entrada: cambios,
          tomasOriginales: originalesEdicion.tomas,
          tomas: obtenerTomasConfirmadas(),
          sintomas: [...seleccionados.values()].map(
            ({ sintoma, campo, aparicionId }) => ({
              aparicionId,
              id: sintoma.id,
              nombre: sintoma.nombre,
              intensidad: Number(campo.value),
            })
          ),
          sesionValida,
        });
        guardado = true;
        mostrarEstado("Cambios guardados correctamente.");
        botonHistorial.hidden = false;
      } catch (error) {
        console.error("No se pudieron guardar los cambios:", error);
        restauracionPendiente = error.intentoPendiente ?? null;
        mostrarEstado(
          restauracionPendiente
            ? "No se han podido guardar los cambios ni terminar la restauración. " +
                "Puede haber cambios parciales. No cierres esta vista y pulsa Reintentar restauración."
            : "No se han podido guardar los cambios. La entrada se ha restaurado a su estado anterior y se conserva el formulario para reintentar.",
          true
        );
      } finally {
        enviando = false;
        actualizarSesion();
      }
      return;
    }

    mostrarEstado("Comprobando la fecha…");
    let comprobandoFecha = true;

    try {
      const sinEntrada = await asegurarFechaComprobada({ forzar: true });
      if (!sinEntrada) {
        if (entradaExistente) {
          mostrarEstado(
            "Ya existe una entrada para ese día. No se ha creado otra entrada.",
            true
          );
        } else if (estadoBusqueda === "multiple") {
          mostrarEstado(
            "Hay más de una entrada para ese día. No se ha creado ninguna entrada.",
            true
          );
        }
        actualizarSesion();
        return;
      }
      if (!sesionValida()) {
        mostrarEstado(
          "La sesión ha cambiado. Vuelve a abrir esta sección.",
          true
        );
        actualizarSesion();
        return;
      }

      comprobandoFecha = false;
      enviando = true;
      actualizarSesion();
      mostrarEstado("Guardando la entrada…");
      const ahora = new Date().toISOString();
      await crearEntradaConSintomas(
        {
          fecha: fecha.value,
          horasSueno: Number(horasSueno.value),
          nivelEnergia: Number(nivelEnergia.value),
          nivelEstres: Number(nivelEstres.value),
          notas: notas.value.trim(),
          creadoEn: ahora,
          actualizadoEn: ahora,
        },
        [...seleccionados.values()].map(({ sintoma, campo }) => ({
          id: sintoma.id,
          nombre: sintoma.nombre,
          intensidad: Number(campo.value),
        })),
        sesionValida,
        obtenerTomasConfirmadas()
      );
      guardado = true;
      mostrarEstado("Entrada guardada correctamente.");
      botonHistorial.hidden = false;
    } catch (error) {
      console.error("No se pudo guardar la entrada:", error);
      limpiezaPendiente = error.intentoPendiente ?? null;
      mostrarEstado(
        comprobandoFecha
          ? "No se ha podido comprobar si existe una entrada para ese día. Inténtalo de nuevo."
          : limpiezaPendiente
            ? "No se ha podido guardar la entrada completa ni terminar la limpieza. Puede haber datos parciales. No cierres esta vista y pulsa Reintentar limpieza."
            : "No se ha podido guardar la entrada completa. Se ha completado la limpieza del intento. Se conserva el formulario para reintentar.",
        true
      );
    } finally {
      enviando = false;
      actualizarSesion();
      if (fechaDuplicada) fecha.focus();
    }
  });

  actualizarSelectorSintomas();
  cargarTratamientos();
  actualizarSesion();
  void buscarEntradaExistente();
};
