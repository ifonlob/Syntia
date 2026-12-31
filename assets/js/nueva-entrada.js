import { mostrarAviso } from "./aviso.js";
import { crearEstadoCarga } from "./estado-carga.js";
import {
  crearEntradaConSintomas,
  guardarEdicionEntrada,
  limpiarIntentoEntrada,
  obtenerEntradasPorFecha,
  obtenerTodos,
  restaurarIntentoEdicion,
} from "./almacen.js";
import { mensajeError } from "./peticiones.js";
import {
  cargarMedicacion,
  cargarSintomas,
  enfocarEstadoDeFormulario,
  hacerAnunciable,
  mostrarMedida,
} from "./ui.js";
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

const avisoEsperaRecuperacion = (error) =>
  error?.status === 429 ? ` ${mensajeError(error, "")}` : "";

export const montarNuevaEntrada = async (
  contenedor,
  { signal, navegar } = {}
) => {
  if (!contenedor || signal?.aborted) return;

  const titulo = document.createElement("h1");
  titulo.classList.add("seccion-introduccion__titulo");
  titulo.textContent = "Nueva entrada diaria";

  const avisoSesion = document.createElement("p");
  avisoSesion.classList.add("estado-vacio", "aviso-sesion-entrada");
  avisoSesion.append("Para consultar o editar una entrada, inicia sesión. ");
  const enlaceSesion = document.createElement("a");
  enlaceSesion.href = "#/login";
  enlaceSesion.textContent = "Iniciar sesión";
  avisoSesion.append(enlaceSesion);
  contenedor.replaceChildren(titulo, avisoSesion);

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
        <h2>Síntomas del día</h2>
        <label for="entrada-sintoma">Añadir un síntoma (opcional)</label>
        <select id="entrada-sintoma" aria-describedby="ayuda-entrada-sintomas"></select>
        <p id="ayuda-entrada-sintomas">
          Selecciona un síntoma e indica su intensidad de 0 a 10.
          Puedes quitarlo antes de guardar.
        </p>
        <p class="entrada-sintomas__estado" aria-live="polite" aria-atomic="true"></p>
        <ul class="entrada-sintomas__lista"></ul>
        <p class="entrada-sintomas__historicos" hidden></p>
      </section>
      <section class="entrada-medicacion campo-entrada campo-entrada--ancho">
        <h2>Tomas de tratamientos</h2>
        <p>Revisa las horas y confirma solo las tomas realizadas.
          Sin confirmar significa únicamente «sin tomas registradas».</p>
        <p class="entrada-medicacion__estado" aria-live="polite" aria-atomic="true"></p>
        <ul class="entrada-medicacion__lista"></ul>
      </section>
      <section class="entrada-medicacion-puntual campo-entrada campo-entrada--ancho">
        <h2>Medicación puntual</h2>
        <label for="entrada-medicamento-puntual">Añadir un medicamento puntual (opcional)</label>
        <select id="entrada-medicamento-puntual" aria-describedby="ayuda-entrada-medicamento-puntual"></select>
        <p id="ayuda-entrada-medicamento-puntual">
          Los medicamentos con tratamiento vigente en la fecha aparecen
          en la sección anterior. Aquí solo se guardan las tomas confirmadas.
        </p>
        <p class="entrada-medicacion-puntual__estado" aria-live="polite" aria-atomic="true"></p>
        <ul class="entrada-medicacion-puntual__lista entrada-medicacion__lista"></ul>
      </section>
      <section class="entrada-medicacion-historica campo-entrada campo-entrada--ancho"
        aria-labelledby="entrada-medicacion-historica-titulo" hidden>
        <h2 id="entrada-medicacion-historica-titulo">Tomas históricas (solo lectura)</h2>
        <p>Estas tomas conservan los datos con los que se registraron.</p>
        <ul class="entrada-resumen__lista"></ul>
      </section>
    </fieldset>
    <button class="boton boton--principal formulario-entrada__enviar" type="submit">
      Guardar entrada
    </button>
    <p class="formulario-entrada__estado" aria-live="polite" aria-atomic="true"></p>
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
  const cargaGuardado = crearEstadoCarga(estado, grupo, { signal });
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
  const botonComprobarAlta = document.createElement("button");
  botonComprobarAlta.type = "button";
  botonComprobarAlta.classList.add("boton", "boton--principal");
  botonComprobarAlta.textContent = "Comprobar fecha";
  botonComprobarAlta.hidden = true;
  formulario.append(
    botonHistorial,
    botonCancelarEdicion,
    botonRestaurar,
    botonComprobarAlta
  );

  const resumen = document.createElement("section");
  resumen.classList.add("entrada-resumen");
  resumen.hidden = true;
  resumen.setAttribute("aria-labelledby", "entrada-resumen-titulo");
  const tituloResumen = document.createElement("h2");
  tituloResumen.id = "entrada-resumen-titulo";
  tituloResumen.textContent = "Entrada existente";
  const avisoResumen = document.createElement("p");
  avisoResumen.classList.add("entrada-resumen__aviso");
  hacerAnunciable(avisoResumen);
  const datosResumen = document.createElement("ul");
  datosResumen.classList.add("entrada-resumen__datos");
  const tituloSintomasResumen = document.createElement("h3");
  tituloSintomasResumen.textContent = "Síntomas registrados";
  const listaSintomasResumen = document.createElement("ul");
  listaSintomasResumen.classList.add("entrada-resumen__lista");
  const tituloMedicacionResumen = document.createElement("h3");
  tituloMedicacionResumen.textContent = "Medicación registrada";
  const listaMedicacionResumen = document.createElement("ul");
  listaMedicacionResumen.classList.add("entrada-resumen__lista");
  const cargaFecha = crearEstadoCarga(
    avisoResumen,
    [datosResumen, listaSintomasResumen, listaMedicacionResumen],
    { signal }
  );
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
  let fechaAplicada = null;
  const tocados = new Set();
  const recuperaciones = new Map();
  const altasNoConfirmadas = new Map();
  const restauracionesNoConfirmadas = new Set();
  let usuarioId;
  let versionSesion = 0;
  let catalogos;
  let catalogo = [];
  let tratamientos = [];
  let medicamentos = [];
  let enviando = false;
  let guardado = false;
  let editando = false;
  let entradaExistente = null;
  let originalesEdicion = null;
  let estadoOriginalFormulario = null;
  let fechaBorradorEnConflicto = null;
  let secuenciaBusqueda = 0;
  let controladorBusqueda;
  signal?.addEventListener("abort", () => controladorBusqueda?.abort(), {
    once: true,
  });
  let buscando = false;
  let estadoBusqueda = "pendiente";
  const sesionValida = () =>
    Boolean(usuarioId) && obtenerSesion()?.id === usuarioId;
  const comprobarVigencia = () => {
    const version = versionSesion;
    return () =>
      !signal?.aborted && version === versionSesion && sesionValida();
  };
  const recuperacionPendiente = () => recuperaciones.get(usuarioId);
  const claveAlta = (propietario, dia) => JSON.stringify([propietario, dia]);
  const altaNoConfirmada = () =>
    [...altasNoConfirmadas.values()].includes(
      claveAlta(usuarioId, fecha.value)
    );
  const resolverAltasDeFecha = (propietario, dia) => {
    const clave = claveAlta(propietario, dia);
    for (const [id, fechaCuenta] of altasNoConfirmadas) {
      if (fechaCuenta === clave) altasNoConfirmadas.delete(id);
    }
  };
  const restauracionNoConfirmada = () =>
    restauracionesNoConfirmadas.has(usuarioId);
  const altaDisponible = () =>
    estadoBusqueda === "sin-entrada" && fecha.value === fechaAplicada;
  const formularioDisponible = () =>
    sesionValida() &&
    (editando || altaDisponible()) &&
    !enviando &&
    !guardado &&
    !restauracionNoConfirmada() &&
    !buscando &&
    !recuperacionPendiente();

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
        return validarFechaEntrada(campo.value);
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
    const pendiente = valida && recuperacionPendiente();
    avisoSesion.hidden = valida;
    if (valida && !formulario.isConnected) contenedor.append(formulario);
    if (!valida) formulario.remove();
    grupo.disabled =
      !valida ||
      enviando ||
      guardado ||
      restauracionNoConfirmada() ||
      Boolean(pendiente);
    [...grupo.children].forEach((elemento) => {
      if (
        elemento.tagName === "LEGEND" ||
        elemento.classList.contains("campo-entrada--fecha")
      ) {
        elemento.inert = false;
      } else {
        elemento.inert = !editando && !altaDisponible();
      }
    });
    fecha.disabled =
      !valida || enviando || guardado || Boolean(pendiente) || editando;
    botonGuardar.disabled =
      !formularioDisponible() || obtenerCampos().some(obtenerError);
    botonCancelarEdicion.hidden =
      !editando || guardado || restauracionNoConfirmada();
    botonCancelarEdicion.disabled = enviando || Boolean(pendiente) || !editando;
    botonRestaurar.hidden = !pendiente;
    botonRestaurar.disabled = enviando || !pendiente;
    botonRestaurar.textContent =
      pendiente?.tipo === "alta"
        ? "Reintentar limpieza"
        : "Reintentar restauración";
    botonComprobarAlta.hidden =
      !valida || Boolean(pendiente) || !altaNoConfirmada() || !altaDisponible();
    botonComprobarAlta.disabled = !formularioDisponible();
    botonEditarResumen.disabled =
      !valida ||
      enviando ||
      guardado ||
      Boolean(pendiente) ||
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

  const mostrarEstado = (mensaje, tipo = "info") =>
    mostrarAviso(estado, tipo, mensaje);

  const mostrarAltaNoConfirmada = (detalle = "") => {
    mostrarEstado(
      `No se pudo confirmar el resultado del envío. La entrada aún podría aparecer. Pulsa Comprobar fecha para consultar si existe.${detalle}`,
      "warning"
    );
  };

  const mostrarRestauracionNoConfirmada = () => {
    botonHistorial.hidden = false;
    const borrador = editando ? " Se conserva el formulario." : "";
    mostrarEstado(
      `No se pudo confirmar la restauración. Hay una escritura sin confirmar que aún podría aplicarse.${borrador} Consulta la entrada en Historial antes de volver a editarla.`,
      "warning"
    );
  };

  const actualizarErroresTomas = () => {
    tomasPendientes.forEach(({ campo, confirmacion }) => {
      if (confirmacion.checked) mostrarError(campo);
    });
  };

  const limpiarResumen = () => {
    tituloSintomasResumen.hidden = true;
    tituloMedicacionResumen.hidden = true;
    datosResumen.replaceChildren();
    listaSintomasResumen.replaceChildren();
    listaMedicacionResumen.replaceChildren();
    botonEditarResumen.hidden = true;
  };

  const mostrarResumen = () => {
    if (!entradaExistente) return;
    const { entrada, apariciones, tomas } = entradaExistente;
    tituloResumen.textContent = "Entrada existente";
    mostrarAviso(
      avisoResumen,
      "warning",
      fechaBorradorEnConflicto === entrada.fecha
        ? "Ya existe una entrada para este día. Tu borrador se conserva. Revisa la entrada antes de editarla o elige otra fecha."
        : "Ya existe una entrada para este día. Puedes editarla o elegir otra fecha."
    );
    datosResumen.replaceChildren(
      ...[
        `Fecha: ${entrada.fecha}`,
        `Horas de sueño: ${mostrarMedida(entrada.horasSueno, "")}`,
        `Energía: ${mostrarMedida(entrada.nivelEnergia, "/10")}`,
        `Estrés: ${mostrarMedida(entrada.nivelEstres, "/10")}`,
        `Nota personal: ${entrada.notas || "Sin nota"}`,
      ].map((texto) => {
        const elemento = document.createElement("li");
        elemento.textContent = texto;
        return elemento;
      })
    );
    cargarSintomas(entrada, catalogo, apariciones, listaSintomasResumen);
    cargarMedicacion(entrada, medicamentos, tomas, listaMedicacionResumen);
    tituloSintomasResumen.hidden = false;
    tituloMedicacionResumen.hidden = false;
    botonEditarResumen.hidden = false;
    resumen.hidden = false;
    botonHistorial.hidden = false;
  };

  const mostrarResumenBuscando = () => {
    tituloResumen.textContent = "Comprobando la fecha";
    limpiarResumen();
    resumen.hidden = false;
    botonHistorial.hidden = true;
  };

  const mostrarResumenError = (fechaConsultada, existeEntrada) => {
    tituloResumen.textContent = !fechaConsultada
      ? "No se pudo comprobar la fecha"
      : existeEntrada
        ? "No se pudo cargar el detalle de la entrada"
        : "No se pudo preparar el formulario";
    limpiarResumen();
    resumen.hidden = false;
    botonHistorial.hidden = false;
    return altaNoConfirmada()
      ? "El resultado del envío sigue sin confirmarse. Pulsa Reintentar búsqueda para comprobar la fecha."
      : fechaConsultada
        ? "No se pudieron cargar todos los datos necesarios. Tus datos se conservan y el guardado está bloqueado hasta completar la carga."
        : "No se ha podido comprobar si existe una entrada para este día. Tus datos se conservan y el guardado está bloqueado hasta comprobarlo.";
  };

  const mostrarResumenMultiple = () => {
    tituloResumen.textContent = "Varias entradas para este día";
    mostrarAviso(
      avisoResumen,
      "warning",
      "Hay más de una entrada para esta fecha. No se creará ni editará ninguna desde este formulario."
    );
    limpiarResumen();
    resumen.hidden = false;
    botonHistorial.hidden = false;
  };

  const cargarCatalogos = () => {
    catalogos ??= Promise.all([
      obtenerTodos("definicionesSintomas", undefined, { signal }),
      obtenerTodos("tratamientos", undefined, { signal }),
      obtenerTodos("medicamentos", undefined, { signal }),
    ]).catch((error) => {
      catalogos = undefined;
      throw error;
    });
    return catalogos;
  };

  const buscarEntradaExistente = async () => {
    if (
      !sesionValida() ||
      editando ||
      guardado ||
      enviando ||
      restauracionNoConfirmada() ||
      recuperacionPendiente()
    ) {
      return false;
    }
    const fechaValor = fecha.value;
    controladorBusqueda?.abort();
    controladorBusqueda = new AbortController();
    if (validarFechaEntrada(fechaValor)) {
      secuenciaBusqueda++;
      cargaFecha.limpiar();
      buscando = false;
      estadoBusqueda = "invalida";
      entradaExistente = null;
      resumen.hidden = true;
      limpiarResumen();
      actualizarSesion();
      return false;
    }

    if (fechaBorradorEnConflicto !== fechaValor)
      fechaBorradorEnConflicto = null;
    const secuencia = ++secuenciaBusqueda;
    const vigencia = comprobarVigencia();
    const propietario = usuarioId;
    const busquedaVigente = () =>
      secuencia === secuenciaBusqueda &&
      fecha.value === fechaValor &&
      vigencia();
    buscando = true;
    estadoBusqueda = "buscando";
    entradaExistente = null;
    mostrarResumenBuscando();
    const terminarCarga = cargaFecha.iniciar(
      "Comprobando si existe una entrada para este día…"
    );
    actualizarSesion();

    let fechaConsultada = false;
    let existeEntrada = false;
    try {
      const existentes = await obtenerEntradasPorFecha(
        propietario,
        fechaValor,
        {
          signal: controladorBusqueda.signal,
        }
      );
      if (!busquedaVigente()) return;
      fechaConsultada = true;
      existeEntrada = existentes.length > 0;
      if (existentes.length === 0) {
        const datosCatalogo = await cargarCatalogos();
        if (!busquedaVigente()) return;
        [catalogo, tratamientos, medicamentos] = datosCatalogo;
        if (fechaAplicada !== fechaValor) {
          fechaAplicada = fechaValor;
          cargarTratamientos();
        }
        actualizarSelectorSintomas();
        buscando = false;
        estadoBusqueda = "sin-entrada";
        resumen.hidden = true;
        botonHistorial.hidden = true;
        if (altaNoConfirmada()) mostrarAltaNoConfirmada();
        else mostrarEstado("");
        actualizarSesion();
        return;
      }
      if (existentes.length > 1) {
        buscando = false;
        estadoBusqueda = "multiple";
        mostrarResumenMultiple();
        actualizarSesion();
        return false;
      }

      const entrada = existentes[0];
      const [apariciones, tomas, datosCatalogo] = await Promise.all([
        obtenerTodos(
          "aparicionesSintomas",
          { entradaId: entrada.id },
          {
            signal: controladorBusqueda.signal,
          }
        ),
        obtenerTodos(
          "tomasMedicacion",
          { entradaId: entrada.id },
          {
            signal: controladorBusqueda.signal,
          }
        ),
        cargarCatalogos(),
      ]);
      if (!busquedaVigente()) return;
      [catalogo, tratamientos, medicamentos] = datosCatalogo;
      entradaExistente = {
        entrada: structuredClone(entrada),
        apariciones: structuredClone(apariciones),
        tomas: structuredClone(tomas),
      };
      buscando = false;
      estadoBusqueda = "ok";
      resolverAltasDeFecha(propietario, fechaValor);
      mostrarEstado("");
      mostrarResumen();
      actualizarSesion();
      return false;
    } catch (error) {
      if (!busquedaVigente()) return;
      console.error("No se pudo comprobar la entrada existente:", error);
      buscando = false;
      estadoBusqueda = "error";
      entradaExistente = null;
      terminarCarga();
      mostrarEstado(
        mostrarResumenError(fechaConsultada, existeEntrada),
        altaNoConfirmada() ? "warning" : "error"
      );
      actualizarSesion();
      return false;
    } finally {
      terminarCarga();
    }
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
          : medicamentos.length
            ? "No hay más medicamentos puntuales disponibles"
            : "El catálogo de medicamentos está vacío",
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
    const nombre = document.createElement("h3");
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
      if (!formularioDisponible()) return;
      const { campo } = agregarToma();
      medicacionModificada = true;
      actualizarSesion();
      campo.focus();
    });
    quitar.addEventListener("click", () => {
      if (!formularioDisponible()) return;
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
      const nombre = document.createElement("h3");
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
        if (!formularioDisponible()) return;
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
    avisoPuntual.textContent = tarjetasPuntuales.size
      ? ""
      : "Sin medicamentos puntuales añadidos.";
  };

  fecha.addEventListener("change", () => {
    if (!sesionValida() || editando || enviando || recuperacionPendiente())
      return;
    if (validarFechaEntrada(fecha.value)) {
      mostrarError(fecha);
    } else if (medicacionModificada && fecha.value !== fechaAplicada) {
      if (
        window.confirm(
          "Cambiar la fecha descartará la medicación pendiente. ¿Quieres continuar?"
        )
      ) {
        fechaAplicada = fecha.value;
        cargarTratamientos();
      } else {
        fecha.value = fechaAplicada;
      }
      mostrarError(fecha);
    }
    void buscarEntradaExistente();
  });

  selectorPuntual.addEventListener("change", () => {
    if (!formularioDisponible()) return;
    const medicamento = medicamentos.find(
      (item) => String(item.id) === selectorPuntual.value
    );
    if (!medicamento || tarjetasPuntuales.has(String(medicamento.id))) return;

    const teniaFoco = document.activeElement === selectorPuntual;
    const tarjeta = crearTarjetaPuntual(medicamento);
    medicacionModificada = true;
    actualizarSelectorPuntual();
    actualizarErroresTomas();
    actualizarSesion();
    avisoPuntual.textContent = `${medicamento.nombre} añadido a la entrada.`;
    if (teniaFoco && selectorPuntual.disabled) {
      tarjeta.querySelector('input[type="time"]').focus();
    }
  });

  const actualizarSelectorSintomas = () => {
    const disponibles = catalogo.filter(
      (sintoma) => !seleccionados.has(String(sintoma.id))
    );
    selectorSintomas.replaceChildren(
      new Option(
        disponibles.length
          ? "Selecciona un síntoma"
          : catalogo.length
            ? "No hay más síntomas disponibles"
            : "El catálogo de síntomas está vacío",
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
    const nombre = document.createElement("h3");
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
      if (!formularioDisponible()) return;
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
    if (!formularioDisponible()) return;
    const sintoma = catalogo.find(
      (item) => String(item.id) === selectorSintomas.value
    );
    if (!sintoma) return;
    const teniaFoco = document.activeElement === selectorSintomas;
    const intensidad = anadirSintomaSeleccionado(sintoma);
    avisoSintomas.textContent = `${sintoma.nombre} añadido a la entrada.`;
    if (teniaFoco && selectorSintomas.disabled) intensidad?.focus();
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

  const confirmarSalida = () => {
    if (enviando || recuperacionPendiente()) return false;
    if (
      editando &&
      !guardado &&
      hayCambiosEdicion() &&
      !window.confirm(
        restauracionNoConfirmada()
          ? "Si sales, se descartará el borrador. Consulta en Historial qué cambios se aplicaron."
          : "Tienes cambios sin guardar. Si sales, se descartarán y la entrada original permanecerá intacta."
      )
    ) {
      return false;
    }
    return true;
  };

  const volverAlHistorial = () => {
    if (enviando || recuperacionPendiente()) return;
    // El router vuelve a consultar confirmarSalida antes de desmontar.
    navegar?.("#/historial");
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
      recuperacionPendiente() ||
      String(entradaExistente.entrada.usuarioId ?? "") !== usuarioId
    ) {
      return;
    }

    const { entrada, apariciones, tomas } = entradaExistente;
    const hayBorrador = fechaBorradorEnConflicto === entrada.fecha;
    const recuperarBorrador =
      hayBorrador && apariciones.length === 0 && tomas.length === 0;
    if (
      hayBorrador &&
      !recuperarBorrador &&
      !window.confirm(
        "Esta entrada ya tiene síntomas o tomas. Abrir la edición cargará los datos registrados y descartará el borrador. ¿Quieres continuar?"
      )
    ) {
      return;
    }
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
    fechaBorradorEnConflicto = null;
    tocados.clear();
    if (!recuperarBorrador) {
      horasSueno.value = entrada.horasSueno;
      nivelEnergia.value = entrada.nivelEnergia;
      nivelEstres.value = entrada.nivelEstres;
      notas.value = entrada.notas ?? "";
      seleccionados.clear();
      listaSintomas.replaceChildren();
    }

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
    actualizarSelectorSintomas();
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

    fechaAplicada = entrada.fecha;
    if (!recuperarBorrador) cargarTratamientos(originalesEdicion.tomas);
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
    estadoOriginalFormulario = recuperarBorrador
      ? {
          ...obtenerEstadoFormulario(),
          horasSueno: entrada.horasSueno,
          nivelEnergia: entrada.nivelEnergia,
          nivelEstres: entrada.nivelEstres,
          notas: String(entrada.notas ?? "").trim(),
          tomas: [],
          sintomas: [],
        }
      : obtenerEstadoFormulario();
    resumen.hidden = true;
    botonGuardar.textContent = "Guardar cambios";
    botonHistorial.hidden = true;
    avisoSintomas.textContent =
      "Editando los síntomas de la entrada existente.";
    mostrarEstado(
      recuperarBorrador
        ? "Borrador recuperado. Revisa los datos antes de guardar los cambios."
        : "Modo edición: la fecha está bloqueada."
    );
    actualizarSesion();
    horasSueno.focus();
  };

  botonEditarResumen.addEventListener("click", iniciarEdicion);

  botonReintentarBusqueda.addEventListener("click", () => {
    tituloResumen.tabIndex = -1;
    tituloResumen.focus();
    const consulta = buscarEntradaExistente();
    const secuencia = secuenciaBusqueda;
    void consulta.then(() => {
      if (
        !sesionValida() ||
        secuencia !== secuenciaBusqueda ||
        document.activeElement !== tituloResumen
      )
        return;
      if (resumen.hidden) horasSueno.focus();
    });
  });

  const consultarYEnfocarResumen = async (vigencia) => {
    const fechaConsultada = fecha.value;
    const consulta = buscarEntradaExistente();
    const secuencia = secuenciaBusqueda;
    await consulta;
    if (
      vigencia() &&
      secuencia === secuenciaBusqueda &&
      fecha.value === fechaConsultada &&
      !resumen.hidden &&
      !buscando &&
      document.activeElement === estado
    ) {
      tituloResumen.tabIndex = -1;
      tituloResumen.focus();
    }
  };

  botonComprobarAlta.addEventListener("click", () => {
    if (!formularioDisponible() || !altaNoConfirmada()) return;
    enfocarEstadoDeFormulario(formulario, estado);
    void consultarYEnfocarResumen(comprobarVigencia());
  });

  botonCancelarEdicion.addEventListener("click", () => {
    if (!editando || !formularioDisponible()) return;
    volverAlHistorial();
  });

  const reanudarVista = () => {
    actualizarSesion();
    if (!sesionValida()) return;
    if (enviando) {
      mostrarEstado("Espera a que termine la operación en curso.");
    } else if (recuperacionPendiente()) {
      mostrarEstado(
        recuperacionPendiente().tipo === "alta"
          ? "Hay una limpieza pendiente de esta cuenta. Pulsa Reintentar limpieza."
          : "Hay una restauración pendiente de esta cuenta. Pulsa Reintentar restauración.",
        "warning"
      );
    } else if (restauracionNoConfirmada()) {
      mostrarRestauracionNoConfirmada();
    } else {
      return buscarEntradaExistente();
    }
  };

  const limpiarVista = () => {
    controladorBusqueda?.abort();
    cargaFecha.limpiar();
    cargaGuardado.limpiar();
    secuenciaBusqueda++;
    buscando = false;
    estadoBusqueda = "pendiente";
    guardado = false;
    editando = false;
    entradaExistente = null;
    originalesEdicion = null;
    estadoOriginalFormulario = null;
    fechaBorradorEnConflicto = null;
    formulario.reset();
    fecha.value = obtenerFechaHoy();
    fecha.max = fecha.value;
    fechaAplicada = null;
    resumen.hidden = true;
    limpiarResumen();
    botonHistorial.hidden = true;
    botonGuardar.textContent = "Guardar entrada";
    tocados.clear();
    seleccionados.clear();
    tarjetasPuntuales.clear();
    tomasPendientes = [];
    medicacionModificada = false;
    formulario
      .querySelectorAll(".campo-entrada__error, .entrada-sintomas__historicos")
      .forEach((elemento) => elemento.replaceChildren());
    camposBase.forEach((campo) => campo.setAttribute("aria-invalid", "false"));
    historicosSintomas.hidden = true;
    medicacionHistorica.hidden = true;
    medicacionHistorica.querySelector("ul").replaceChildren();
    listaSintomas.replaceChildren();
    listaMedicacion.replaceChildren();
    listaPuntual.replaceChildren();
    selectorSintomas.replaceChildren();
    selectorPuntual.replaceChildren();
    avisoSintomas.textContent = "";
    avisoMedicacion.textContent = "";
    avisoPuntual.textContent = "";
    mostrarEstado("");
  };

  const cambiarSesion = () => {
    const siguienteId = obtenerSesion()?.id ?? null;
    if (usuarioId === siguienteId) return;
    usuarioId = siguienteId;
    versionSesion++;
    limpiarVista();
    return reanudarVista();
  };

  botonRestaurar.addEventListener("click", async () => {
    const pendiente = recuperacionPendiente();
    if (!sesionValida() || !pendiente || enviando) return;
    const { tipo, intento } = pendiente;
    const esAlta = tipo === "alta";
    const vigencia = comprobarVigencia();
    enviando = true;
    mostrarEstado(
      esAlta
        ? "Reintentando la limpieza…"
        : "Reintentando restaurar la entrada original…"
    );
    const terminarCarga = cargaGuardado.iniciar(estado.textContent);
    enfocarEstadoDeFormulario(formulario, estado);
    actualizarSesion();
    try {
      if (esAlta) {
        await limpiarIntentoEntrada(intento, vigencia);
        if (!intento.altaNoConfirmada) {
          altasNoConfirmadas.delete(intento.entradaId);
        }
      } else {
        await restaurarIntentoEdicion(intento, vigencia);
      }
      if (!esAlta && intento.escrituraSinConfirmar) {
        restauracionesNoConfirmadas.add(intento.usuarioId);
      }
      recuperaciones.delete(intento.usuarioId);
    } catch (error) {
      console.error("No se pudo restaurar la entrada:", error);
      if (vigencia()) {
        if (error.propiedadPerdida) limpiarVista();
        const operacion = esAlta ? "limpieza" : "restauración";
        mostrarEstado(
          `La ${operacion} sigue pendiente. Puede haber cambios parciales.${avisoEsperaRecuperacion(error)} No cierres esta vista y vuelve a pulsar Reintentar ${operacion}.`,
          "warning"
        );
      }
    } finally {
      terminarCarga();
      enviando = false;
      actualizarSesion();
    }
    if (!vigencia()) {
      void reanudarVista();
    } else if (!recuperacionPendiente() && restauracionNoConfirmada()) {
      mostrarRestauracionNoConfirmada();
    } else if (!recuperacionPendiente()) {
      if (estadoBusqueda === "pendiente") await buscarEntradaExistente();
      if (vigencia() && ["ok", "sin-entrada"].includes(estadoBusqueda)) {
        if (esAlta && altaNoConfirmada()) mostrarAltaNoConfirmada();
        else if (!esAlta || estadoBusqueda === "sin-entrada")
          mostrarEstado(
            esAlta
              ? "Limpieza completada. Ya puedes volver a registrar una entrada."
              : editando
                ? "La entrada se ha restaurado a su estado anterior. Se conserva el formulario."
                : "La entrada se ha restaurado a su estado anterior.",
            "success"
          );
      }
    }
  });

  document.addEventListener(EVENTO_SESION, cambiarSesion, { signal });
  botonHistorial.addEventListener("click", volverAlHistorial);

  formulario.addEventListener("focusout", ({ target }) => {
    if (
      !obtenerCampos().includes(target) ||
      enviando ||
      guardado ||
      recuperacionPendiente()
    )
      return;
    tocados.add(target);
    mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("input", ({ target }) => {
    if (enviando || guardado || recuperacionPendiente()) return;
    fecha.max = obtenerFechaHoy();
    if (target === fecha && !editando) {
      secuenciaBusqueda++;
      buscando = false;
      estadoBusqueda = "pendiente";
      entradaExistente = null;
      resumen.hidden = true;
      limpiarResumen();
    }
    if (altaNoConfirmada()) mostrarAltaNoConfirmada();
    else mostrarEstado("");
    botonHistorial.hidden = true;
    if (tocados.has(target)) mostrarError(target);
    actualizarSesion();
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioDisponible() || signal?.aborted) return;

    fecha.max = obtenerFechaHoy();
    obtenerCampos().forEach((campo) => tocados.add(campo));
    const invalidos = obtenerCampos().filter((campo) => mostrarError(campo));
    actualizarSesion();
    if (invalidos.length) {
      invalidos[0].focus();
      return;
    }

    if (editando && !hayCambiosEdicion()) {
      mostrarEstado("No hay cambios para guardar.");
      botonHistorial.hidden = false;
      actualizarSesion();
      return;
    }

    const vigencia = comprobarVigencia();
    const propietario = usuarioId;
    const esEdicion = editando;
    const datosGenerales = obtenerDatosGenerales();
    const datosIntento = {
      tomas: obtenerTomasConfirmadas(),
      sintomas: [...seleccionados.values()].map(
        ({ sintoma, campo, aparicionId }) => ({
          aparicionId,
          id: sintoma.id,
          nombre: sintoma.nombre,
          intensidad: Number(campo.value),
        })
      ),
      usuarioId: propietario,
      sesionValida: vigencia,
    };
    const fechaIntento = fecha.value;
    let volverABuscar = false;
    enviando = true;
    mostrarEstado(
      esEdicion
        ? "Guardando cambios…"
        : "Comprobando la fecha y guardando la entrada…"
    );
    const terminarCarga = cargaGuardado.iniciar(estado.textContent);
    enfocarEstadoDeFormulario(formulario, estado);
    actualizarSesion();
    try {
      if (esEdicion) {
        const cambios = Object.fromEntries(
          Object.entries(datosGenerales).filter(
            ([campo, valor]) => valor !== estadoOriginalFormulario[campo]
          )
        );
        await guardarEdicionEntrada({
          ...datosIntento,
          entradaOriginal: originalesEdicion.entrada,
          aparicionesOriginales: originalesEdicion.apariciones,
          idsProtegidos: originalesEdicion.idsProtegidos,
          entrada: cambios,
          tomasOriginales: originalesEdicion.tomas,
        });
      } else {
        const ahora = new Date().toISOString();
        await crearEntradaConSintomas({
          ...datosIntento,
          entrada: {
            ...datosGenerales,
            fecha: fechaIntento,
            creadoEn: ahora,
            actualizadoEn: ahora,
          },
        });
      }
      if (!esEdicion) resolverAltasDeFecha(propietario, fechaIntento);
      if (!vigencia()) return;
      guardado = true;
      mostrarEstado(
        esEdicion
          ? "Cambios guardados correctamente."
          : "Entrada guardada correctamente.",
        "success"
      );
      botonHistorial.hidden = false;
    } catch (error) {
      console.error("No se pudieron guardar los cambios:", error);
      if (error.intentoPendiente) {
        recuperaciones.set(propietario, {
          intento: error.intentoPendiente,
          tipo: esEdicion ? "edicion" : "alta",
        });
      }
      if (error.restauracionNoConfirmada) {
        restauracionesNoConfirmadas.add(propietario);
      }
      if (error.idAltaNoConfirmada) {
        altasNoConfirmadas.set(
          error.idAltaNoConfirmada,
          claveAlta(propietario, fechaIntento)
        );
      }
      if (!vigencia()) return;
      if (error.idAltaNoConfirmada) fechaBorradorEnConflicto = fechaIntento;
      if (error.propiedadPerdida || error.errorRestauracion?.propiedadPerdida) {
        limpiarVista();
      }
      // Los estados de recuperación indican aparte si el alta sigue incierta.
      const detalle = error.resultadoIncierto ? "" : mensajeError(error, "");
      const aviso = detalle ? ` ${detalle}` : "";
      if (!esEdicion) {
        if (error.fechaOcupada) {
          fechaBorradorEnConflicto = fechaIntento;
          volverABuscar = true;
        } else if (error.fechaNoComprobada) {
          estadoBusqueda = "error";
          mostrarResumenError();
        } else if (!error.intentoPendiente && altaNoConfirmada()) {
          mostrarAltaNoConfirmada(aviso);
        } else {
          mostrarEstado(
            error.intentoPendiente
              ? `No se pudo terminar la limpieza. Puede haber datos parciales.${avisoEsperaRecuperacion(error.errorLimpieza)} No cierres esta vista y pulsa Reintentar limpieza.`
              : `No se ha podido guardar la entrada. Se completó la limpieza y se conserva el formulario.${aviso}`,
            error.intentoPendiente ? "warning" : "error"
          );
        }
        return;
      }
      if (error.restauracionNoConfirmada) {
        mostrarRestauracionNoConfirmada();
        return;
      }
      mostrarEstado(
        error.intentoPendiente
          ? `No se han podido guardar los cambios ni terminar la restauración. Puede haber cambios parciales.${avisoEsperaRecuperacion(error.errorRestauracion)} No cierres esta vista y pulsa Reintentar restauración.`
          : error.propiedadNoConfirmada
            ? "No se pudo confirmar que la entrada siga siendo tuya. No se han guardado cambios."
            : `No se han podido guardar los cambios. La entrada se ha restaurado y se conserva el formulario.${aviso}`,
        error.intentoPendiente ? "warning" : "error"
      );
    } finally {
      terminarCarga();
      enviando = false;
      if (!vigencia()) void reanudarVista();
      else if (volverABuscar) {
        void consultarYEnfocarResumen(vigencia);
      } else actualizarSesion();
    }
  });

  void cambiarSesion();

  return {
    puedeSalir: confirmarSalida,
    bloqueado: () =>
      enviando ||
      recuperaciones.size > 0 ||
      (editando && !guardado && hayCambiosEdicion()),
  };
};
