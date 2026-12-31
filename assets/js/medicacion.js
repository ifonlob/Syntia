"use strict";

import { mostrarAviso } from "./aviso.js";
import { obtenerTodos, crearComprobandoId } from "./almacen.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { crearEstadoVacio } from "./estado-vacio.js";
import { MENSAJE_COMPROBAR_ENVIO, mensajeError } from "./peticiones.js";
import { enfocarEstadoDeFormulario } from "./ui.js";
import {
  validarNombreMedicamento,
  validarDosisMedicamento,
  validarVecesAlDia,
  MAX_HORAS_PAUTA,
  validarHoraToma,
  validarFechaInicioTratamiento,
  validarVigenciaTratamiento,
} from "./validacion.js";

const VALOR_NUEVO_MEDICAMENTO = "__nuevo__";

const obtenerFechaHoy = () => {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, "0");
  const dia = String(hoy.getDate()).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
};

const crearElemento = (etiqueta, clase, texto) => {
  const elemento = document.createElement(etiqueta);

  if (clase) elemento.classList.add(...clase.split(" "));
  if (texto) elemento.textContent = texto;

  return elemento;
};

const crearCampo = ({
  nombre,
  etiqueta,
  tipo = "text",
  ayuda,
  opcional = false,
  anchoCompleto = false,
  prefijo = "tratamiento",
}) => {
  const contenedor = crearElemento(
    "section",
    anchoCompleto
      ? "campo-medicacion campo-medicacion--ancho"
      : "campo-medicacion"
  );
  const identificador = `${prefijo}-${nombre}`;
  const idError = `error-${identificador}`;

  const etiquetaElemento = crearElemento(
    "label",
    "campo-medicacion__etiqueta",
    etiqueta
  );
  etiquetaElemento.htmlFor = identificador;

  if (opcional) {
    const marcaOpcional = crearElemento(
      "span",
      "campo-medicacion__opcional",
      " (opcional)"
    );
    etiquetaElemento.append(marcaOpcional);
  }

  let control;

  if (tipo === "select") {
    control = document.createElement("select");
  } else {
    control = document.createElement("input");
    control.type = tipo;
  }

  control.classList.add("campo-medicacion__control");
  control.id = identificador;
  control.name = nombre;
  control.required = !opcional;
  control.setAttribute("aria-invalid", "false");
  control.setAttribute("aria-describedby", idError);

  const error = crearElemento("p", "campo-medicacion__error", "");
  error.id = idError;

  contenedor.append(etiquetaElemento, control, error);

  if (ayuda) {
    const elementoAyuda = crearElemento("p", "campo-medicacion__ayuda", ayuda);
    elementoAyuda.id = `ayuda-${identificador}`;
    control.setAttribute("aria-describedby", `${elementoAyuda.id} ${idError}`);
    contenedor.insertBefore(elementoAyuda, error);
  }

  return { contenedor, control, error };
};

const mostrarError = (campo, mensajeError) => {
  const elementoError = document.getElementById(`error-${campo.id}`);

  if (elementoError) elementoError.textContent = mensajeError ?? "";
  campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
};

const crearFormularioMedicamento = (alGuardar, signal) => {
  const formulario = crearElemento("form", "formulario-medicacion");
  formulario.method = "post";
  formulario.noValidate = true;

  const grupo = crearElemento("fieldset", "formulario-medicacion__grupo");
  grupo.append(
    crearElemento(
      "legend",
      "formulario-medicacion__leyenda",
      "Nuevo medicamento"
    )
  );

  const campoNombre = crearCampo({
    nombre: "nombre",
    etiqueta: "Nombre del medicamento",
    prefijo: "medicamento",
  });
  const campoDosis = crearCampo({
    nombre: "dosis",
    etiqueta: "Dosis",
    prefijo: "medicamento",
  });
  campoDosis.control.maxLength = 80;
  campoDosis.control.placeholder = "Por ejemplo, 1 comprimido";
  grupo.append(campoNombre.contenedor, campoDosis.contenedor);

  const botonGuardar = crearElemento(
    "button",
    "boton boton--principal formulario-medicacion__enviar",
    "Guardar medicamento"
  );
  botonGuardar.type = "submit";
  const estado = crearElemento("p", "formulario-medicacion__estado");
  const cargaMedicamento = crearEstadoCarga(estado, grupo, { signal });
  formulario.append(grupo, botonGuardar, estado);

  const campos = [campoNombre.control, campoDosis.control];
  const camposTocados = new Set();
  let enviando = false;
  let medicamentoPendiente = null;
  let verificarMedicamento = false;

  const obtenerError = (campo) =>
    campo === campoNombre.control
      ? validarNombreMedicamento(campo.value)
      : validarDosisMedicamento(campo.value);

  const actualizarBoton = () => {
    botonGuardar.disabled = enviando || campos.some(obtenerError);
  };

  formulario.addEventListener("focusout", (evento) => {
    const campo = evento.target;
    if (!campos.includes(campo)) return;

    camposTocados.add(campo);
    mostrarError(campo, obtenerError(campo));
    actualizarBoton();
  });

  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;
    if (!campos.includes(campo)) return;

    if (!verificarMedicamento) estado.textContent = "";
    if (camposTocados.has(campo)) mostrarError(campo, obtenerError(campo));
    actualizarBoton();
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (enviando) return;

    campos.forEach((campo) => {
      camposTocados.add(campo);
      mostrarError(campo, obtenerError(campo));
    });
    const invalido = campos.find(obtenerError);
    if (invalido) {
      actualizarBoton();
      invalido.focus();
      return;
    }

    enviando = true;
    const terminarCarga = cargaMedicamento.iniciar("Guardando el medicamento…");
    enfocarEstadoDeFormulario(formulario, estado);
    grupo.disabled = true;
    actualizarBoton();

    try {
      medicamentoPendiente ??= {
        id: `medicamento-${crypto.randomUUID()}`,
        nombre: campoNombre.control.value.trim(),
        dosisPrescritaTexto: campoDosis.control.value.trim(),
      };
      const medicamento = await crearComprobandoId(
        "medicamentos",
        medicamentoPendiente,
        verificarMedicamento
      );
      if (signal?.aborted) return;
      medicamentoPendiente = null;
      verificarMedicamento = false;
      alGuardar(medicamento);
      formulario.reset();
      camposTocados.clear();
      campos.forEach((campo) => mostrarError(campo, null));
      mostrarAviso(estado, "success", "Medicamento guardado correctamente.");
    } catch (error) {
      if (signal?.aborted) return;
      verificarMedicamento = Boolean(error.resultadoIncierto);
      if (!verificarMedicamento) medicamentoPendiente = null;
      console.error("No se pudo guardar el medicamento:", error);
      mostrarAviso(
        estado,
        verificarMedicamento ? "warning" : "error",
        verificarMedicamento
          ? MENSAJE_COMPROBAR_ENVIO
          : mensajeError(
              error,
              "No se ha podido guardar el medicamento. Inténtalo de nuevo."
            )
      );
    } finally {
      terminarCarga();
      enviando = false;
      if (!signal?.aborted) {
        grupo.disabled = verificarMedicamento;
        actualizarBoton();
      }
    }
  });

  actualizarBoton();
  return formulario;
};

export const montarMedicacion = async (
  contenedorPrincipal,
  { signal } = {}
) => {
  if (!contenedorPrincipal || signal?.aborted) return;

  const [medicamentos, tratamientos] = await Promise.all([
    obtenerTodos("medicamentos", undefined, { signal }),
    obtenerTodos("tratamientos", undefined, { signal }),
  ]);
  if (signal?.aborted) return;

  contenedorPrincipal.replaceChildren();

  const cabecera = crearElemento("header", "seccion-introduccion__cabecera");
  cabecera.append(
    crearElemento("h1", "seccion-introduccion__titulo", "Medicación"),
    crearElemento(
      "p",
      "seccion-introduccion__subtitulo",
      "Añade medicamentos de uso puntual o configura tus tratamientos y sus horarios."
    )
  );

  const formulario = crearElemento("form", "formulario-medicacion");
  formulario.method = "post";
  formulario.noValidate = true;

  const grupo = crearElemento("fieldset", "formulario-medicacion__grupo");
  grupo.append(
    crearElemento(
      "legend",
      "formulario-medicacion__leyenda",
      "Nuevo tratamiento"
    )
  );

  const campoMedicamento = crearCampo({
    nombre: "medicamento",
    etiqueta: "Medicamento",
    tipo: "select",
    anchoCompleto: true,
  });

  const opcionVacia = document.createElement("option");
  opcionVacia.value = "";
  opcionVacia.textContent = "Selecciona un medicamento";
  campoMedicamento.control.append(opcionVacia);

  const opcionNuevo = document.createElement("option");
  opcionNuevo.value = VALOR_NUEVO_MEDICAMENTO;
  opcionNuevo.textContent = "Crear un medicamento nuevo…";
  campoMedicamento.control.append(opcionNuevo);

  const campoNombreNuevo = crearCampo({
    nombre: "nombreMedicamento",
    etiqueta: "Nombre del medicamento nuevo",
    anchoCompleto: true,
  });
  campoNombreNuevo.contenedor.hidden = true;

  const campoDosis = crearCampo({
    nombre: "dosis",
    etiqueta: "Dosis",
  });
  campoDosis.control.maxLength = 80;
  campoDosis.control.placeholder = "Por ejemplo, 1 comprimido";

  const campoVeces = crearCampo({
    nombre: "vecesAlDia",
    etiqueta: "Veces al día",
    tipo: "number",
  });
  campoVeces.control.min = "1";
  campoVeces.control.max = String(MAX_HORAS_PAUTA);
  campoVeces.control.step = "1";
  campoVeces.control.inputMode = "numeric";

  const grupoHoras = crearElemento(
    "fieldset",
    "formulario-medicacion__grupo formulario-medicacion__horarios"
  );
  const leyendaHoras = crearElemento(
    "legend",
    "formulario-medicacion__leyenda",
    "Horas de las tomas"
  );
  grupoHoras.append(leyendaHoras);
  grupoHoras.hidden = true;

  const campoFechaInicio = crearCampo({
    nombre: "fechaInicio",
    etiqueta: "Fecha de inicio",
    tipo: "date",
  });
  campoFechaInicio.control.value = obtenerFechaHoy();

  const campoFechaFin = crearCampo({
    nombre: "fechaFin",
    etiqueta: "Fecha de fin",
    tipo: "date",
    opcional: true,
    ayuda: "Déjala vacía si el tratamiento sigue en curso.",
  });

  const botonGuardar = crearElemento(
    "button",
    "boton boton--principal formulario-medicacion__enviar",
    "Guardar tratamiento"
  );
  botonGuardar.type = "submit";
  botonGuardar.disabled = true;

  const estadoFormulario = crearElemento(
    "p",
    "formulario-medicacion__estado",
    ""
  );
  const cargaTratamiento = crearEstadoCarga(estadoFormulario, grupo, {
    signal,
  });

  grupo.append(
    campoMedicamento.contenedor,
    campoNombreNuevo.contenedor,
    campoDosis.contenedor,
    campoVeces.contenedor,
    grupoHoras,
    campoFechaInicio.contenedor,
    campoFechaFin.contenedor
  );

  formulario.append(grupo, botonGuardar, estadoFormulario);
  const tituloTratamientos = crearElemento(
    "h2",
    "seccion-introduccion__titulo",
    "Tratamientos actuales"
  );
  tituloTratamientos.id = "titulo-tratamientos";
  const listado = crearElemento("section", "tratamientos__listado");
  listado.setAttribute("aria-labelledby", tituloTratamientos.id);
  const medicamentosActuales = [];
  const tratamientosRegistrados = [...tratamientos];

  const registrarMedicamento = (medicamento) => {
    if (
      medicamentosActuales.some(
        (actual) => String(actual.id) === String(medicamento.id)
      )
    ) {
      return;
    }
    medicamentosActuales.push(medicamento);
    const opcion = document.createElement("option");
    opcion.value = String(medicamento.id);
    opcion.textContent = `${medicamento.nombre} — ${medicamento.dosisPrescritaTexto}`;
    campoMedicamento.control.insertBefore(opcion, opcionNuevo);
  };

  medicamentos.forEach(registrarMedicamento);
  const formularioMedicamento = crearFormularioMedicamento(
    registrarMedicamento,
    signal
  );
  contenedorPrincipal.append(
    cabecera,
    formularioMedicamento,
    formulario,
    tituloTratamientos,
    listado
  );

  const renderizarTratamientos = () => {
    listado.replaceChildren();
    const hoy = obtenerFechaHoy();
    const vigentes = tratamientosRegistrados.filter((tratamiento) => {
      // Las fechas YYYY-MM-DD permiten comparar los días incluyendo ambos límites.
      return (
        tratamiento.fechaInicio <= hoy &&
        (!tratamiento.fechaFin || hoy <= tratamiento.fechaFin)
      );
    });

    if (vigentes.length === 0) {
      const accion = crearElemento(
        "button",
        "boton boton--principal",
        "Configurar un tratamiento"
      );
      accion.type = "button";
      accion.addEventListener("click", () => campoMedicamento.control.focus(), {
        signal,
      });
      listado.append(
        crearEstadoVacio(
          tratamientosRegistrados.length
            ? "No tienes tratamientos vigentes"
            : "Todavía no hay tratamientos registrados.",
          { accion }
        )
      );
      return;
    }

    const ordenados = vigentes.sort((a, b) => {
      return (Date.parse(b.creadoEn) || 0) - (Date.parse(a.creadoEn) || 0);
    });

    ordenados.forEach((tratamiento) => {
      const medicamento = medicamentosActuales.find(
        (item) => String(item.id) === String(tratamiento.medicamentoId)
      );

      const tarjeta = crearElemento("article", "tarjeta-mensaje");
      const cabeceraTarjeta = crearElemento(
        "header",
        "tarjeta-mensaje__cabecera"
      );
      cabeceraTarjeta.append(
        crearElemento(
          "h3",
          "tarjeta-mensaje__titulo",
          medicamento ? medicamento.nombre : "Medicamento no disponible"
        )
      );

      const listaDatos = crearElemento("ul", "tarjeta-mensaje__lista");
      const datos = [
        { etiqueta: "Dosis", valor: medicamento?.dosisPrescritaTexto },
        {
          etiqueta: "Veces al día",
          valor: String(tratamiento.vecesAlDia ?? "No indicado"),
        },
        {
          etiqueta: "Horas de las tomas",
          valor: tratamiento.horas?.length
            ? tratamiento.horas.join(", ")
            : "Horarios no registrados",
        },
        { etiqueta: "Desde", valor: tratamiento.fechaInicio },
        {
          etiqueta: "Hasta",
          valor: tratamiento.fechaFin || "En curso",
        },
      ];

      datos.forEach((dato) => {
        const fila = crearElemento("li", "tarjeta-mensaje__dato");
        fila.append(
          crearElemento("span", "tarjeta-mensaje__etiqueta", dato.etiqueta),
          crearElemento(
            "span",
            "tarjeta-mensaje__valor",
            dato.valor || "No indicado"
          )
        );
        listaDatos.append(fila);
      });

      tarjeta.append(cabeceraTarjeta, listaDatos);
      listado.append(tarjeta);
    });
  };

  renderizarTratamientos();

  const camposBase = [
    campoMedicamento.control,
    campoNombreNuevo.control,
    campoDosis.control,
    campoVeces.control,
    campoFechaInicio.control,
    campoFechaFin.control,
  ];
  const camposTocados = new Set();
  let camposHoras = [];
  let valorVecesAnterior = "";
  let enviando = false;
  let medicamentoNuevoPendiente = null;
  let verificarMedicamentoNuevo = false;
  let tratamientoPendiente = null;
  let verificarTratamiento = false;

  const esMedicamentoNuevo = () =>
    campoMedicamento.control.value === VALOR_NUEVO_MEDICAMENTO;

  const obtenerMedicamentoSeleccionado = () =>
    medicamentosActuales.find(
      (medicamento) => String(medicamento.id) === campoMedicamento.control.value
    );

  const obtenerCampos = () => [
    ...camposBase,
    ...camposHoras.map((campo) => campo.control),
  ];

  const actualizarCamposHoras = () => {
    const valor = campoVeces.control.value;
    if (valor === valorVecesAnterior) return;
    valorVecesAnterior = valor;

    // Cambiar la frecuencia exige revisar todas las horas, no conservar una pauta parcial.
    camposHoras.forEach((campo) => camposTocados.delete(campo.control));
    camposHoras = [];
    grupoHoras.replaceChildren(leyendaHoras);
    grupoHoras.hidden = Boolean(validarVecesAlDia(valor));
    if (grupoHoras.hidden) return;

    for (let numero = 1; numero <= Number(valor); numero++) {
      const campo = crearCampo({
        nombre: `hora-${numero}`,
        etiqueta: `Hora de la toma ${numero}`,
        tipo: "time",
      });
      camposHoras.push(campo);
      grupoHoras.append(campo.contenedor);
    }
  };

  const obtenerErrorCampo = (campo) => {
    if (campo.type === "time") return validarHoraToma(campo.value);

    switch (campo.name) {
      case "medicamento":
        return esMedicamentoNuevo() || obtenerMedicamentoSeleccionado()
          ? null
          : "Selecciona un medicamento o crea uno nuevo.";

      case "nombreMedicamento":
        return esMedicamentoNuevo()
          ? validarNombreMedicamento(campo.value)
          : null;

      case "dosis":
        return esMedicamentoNuevo()
          ? validarDosisMedicamento(campo.value)
          : null;

      case "vecesAlDia":
        return validarVecesAlDia(campo.value);

      case "fechaInicio":
        return validarFechaInicioTratamiento(campo.value);

      case "fechaFin":
        return validarVigenciaTratamiento(
          campoFechaInicio.control.value,
          campo.value
        );

      default:
        return null;
    }
  };

  const validarCampo = (campo) => {
    const mensajeError = obtenerErrorCampo(campo);
    mostrarError(campo, mensajeError);
    return !mensajeError;
  };

  const actualizarBotonGuardar = () => {
    botonGuardar.disabled =
      enviando ||
      obtenerCampos().some(obtenerErrorCampo) ||
      camposHoras.length !== Number(campoVeces.control.value);
  };

  const actualizarMedicamentoSeleccionado = () => {
    const nuevo = esMedicamentoNuevo();
    campoNombreNuevo.contenedor.hidden = !nuevo;
    campoNombreNuevo.control.disabled = !nuevo;
    campoDosis.control.readOnly = !nuevo;
    campoDosis.control.required = nuevo;
    campoDosis.control.value = nuevo
      ? ""
      : (obtenerMedicamentoSeleccionado()?.dosisPrescritaTexto ?? "");
    campoDosis.control.placeholder = nuevo
      ? "Por ejemplo, 1 comprimido"
      : "La dosis se obtiene del medicamento seleccionado";
    mostrarError(campoNombreNuevo.control, null);
    mostrarError(campoDosis.control, null);
  };

  actualizarMedicamentoSeleccionado();
  actualizarBotonGuardar();

  formulario.addEventListener(
    "change",
    (evento) => {
      const campo = evento.target;

      if (!obtenerCampos().includes(campo)) return;

      camposTocados.add(campo);

      if (campo === campoMedicamento.control) {
        actualizarMedicamentoSeleccionado();
      }

      if (campo === campoVeces.control) actualizarCamposHoras();
      if (!verificarMedicamentoNuevo && !verificarTratamiento) {
        estadoFormulario.textContent = "";
      }
      validarCampo(campo);

      if (
        campo === campoFechaInicio.control &&
        camposTocados.has(campoFechaFin.control)
      ) {
        validarCampo(campoFechaFin.control);
      }

      actualizarBotonGuardar();
    },
    { signal }
  );

  formulario.addEventListener(
    "input",
    (evento) => {
      const campo = evento.target;

      if (!obtenerCampos().includes(campo)) return;

      if (!verificarMedicamentoNuevo && !verificarTratamiento) {
        estadoFormulario.textContent = "";
      }
      if (campo === campoVeces.control) actualizarCamposHoras();

      if (camposTocados.has(campo)) validarCampo(campo);

      if (
        campo === campoFechaInicio.control &&
        camposTocados.has(campoFechaFin.control)
      ) {
        validarCampo(campoFechaFin.control);
      }

      actualizarBotonGuardar();
    },
    { signal }
  );

  formulario.addEventListener(
    "focusout",
    (evento) => {
      const campo = evento.target;
      if (!obtenerCampos().includes(campo)) return;

      camposTocados.add(campo);
      validarCampo(campo);
    },
    { signal }
  );

  formulario.addEventListener(
    "submit",
    async (evento) => {
      evento.preventDefault();

      if (enviando || signal?.aborted) return;

      actualizarCamposHoras();
      obtenerCampos().forEach((campo) => camposTocados.add(campo));
      const camposInvalidos = obtenerCampos().filter(
        (campo) => !validarCampo(campo)
      );

      if (camposInvalidos.length > 0) {
        actualizarBotonGuardar();
        camposInvalidos[0].focus();
        return;
      }

      const dosis = campoDosis.control.value.trim();
      const vecesAlDia = Number(campoVeces.control.value);
      const horas = camposHoras.map((campo) => campo.control.value);
      const fechaInicio = campoFechaInicio.control.value;
      const fechaFin = campoFechaFin.control.value || null;
      const ahora = new Date().toISOString();
      let medicamentoCreado = false;

      enviando = true;
      const terminarCarga = cargaTratamiento.iniciar(
        "Guardando el tratamiento…"
      );
      enfocarEstadoDeFormulario(formulario, estadoFormulario);
      actualizarBotonGuardar();
      grupo.disabled = true;

      try {
        let medicamentoId = campoMedicamento.control.value;

        if (!tratamientoPendiente && esMedicamentoNuevo()) {
          medicamentoNuevoPendiente ??= {
            id: `medicamento-${crypto.randomUUID()}`,
            nombre: campoNombreNuevo.control.value.trim(),
            dosisPrescritaTexto: dosis,
          };
          const nuevoMedicamento = await crearComprobandoId(
            "medicamentos",
            medicamentoNuevoPendiente,
            verificarMedicamentoNuevo
          );
          if (signal?.aborted) return;
          registrarMedicamento(nuevoMedicamento);
          medicamentoNuevoPendiente = null;
          verificarMedicamentoNuevo = false;
          medicamentoId = nuevoMedicamento.id;
          medicamentoCreado = true;
          // Si falla el tratamiento, el reintento usa el medicamento ya creado.
          campoMedicamento.control.value = String(medicamentoId);
          actualizarMedicamentoSeleccionado();
        }

        tratamientoPendiente ??= {
          id: `tratamiento-${crypto.randomUUID()}`,
          medicamentoId,
          vecesAlDia,
          horas: [...horas],
          fechaInicio,
          fechaFin,
          creadoEn: ahora,
        };
        const nuevoTratamiento = await crearComprobandoId(
          "tratamientos",
          tratamientoPendiente,
          verificarTratamiento
        );

        if (signal?.aborted) return;
        medicamentoNuevoPendiente = null;
        verificarMedicamentoNuevo = false;
        tratamientoPendiente = null;
        verificarTratamiento = false;
        tratamientosRegistrados.push(nuevoTratamiento);
        renderizarTratamientos();

        formulario.reset();
        campoFechaInicio.control.value = obtenerFechaHoy();
        actualizarMedicamentoSeleccionado();
        actualizarCamposHoras();
        camposTocados.clear();
        obtenerCampos().forEach((campo) => mostrarError(campo, null));
        mostrarAviso(
          estadoFormulario,
          "success",
          "Tratamiento guardado correctamente."
        );
      } catch (error) {
        if (signal?.aborted) return;
        verificarTratamiento =
          Boolean(tratamientoPendiente) && Boolean(error.resultadoIncierto);
        verificarMedicamentoNuevo =
          Boolean(medicamentoNuevoPendiente) &&
          Boolean(error.resultadoIncierto);
        if (!verificarTratamiento) tratamientoPendiente = null;
        if (!verificarMedicamentoNuevo) medicamentoNuevoPendiente = null;
        console.error("No se pudo guardar el tratamiento:", error);
        const avisoParcial = medicamentoCreado
          ? "El medicamento se ha creado. "
          : "";
        mostrarAviso(
          estadoFormulario,
          verificarTratamiento || verificarMedicamentoNuevo || medicamentoCreado
            ? "warning"
            : "error",
          verificarTratamiento || verificarMedicamentoNuevo
            ? MENSAJE_COMPROBAR_ENVIO
            : avisoParcial +
                mensajeError(
                  error,
                  "No se ha podido guardar el tratamiento. Inténtalo de nuevo."
                )
        );
      } finally {
        terminarCarga();
        enviando = false;
        if (!signal?.aborted) {
          grupo.disabled = verificarMedicamentoNuevo || verificarTratamiento;
          actualizarBotonGuardar();
        }
      }
    },
    { signal }
  );
};
