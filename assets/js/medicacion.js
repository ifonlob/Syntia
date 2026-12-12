"use strict";

import { obtenerTodos, crear } from "./almacen.js";
import {
  validarNombreMedicamento,
  validarDosisTratamiento,
  validarVecesAlDia,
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
}) => {
  const contenedor = crearElemento(
    "section",
    anchoCompleto
      ? "campo-medicacion campo-medicacion--ancho"
      : "campo-medicacion"
  );
  const identificador = `tratamiento-${nombre}`;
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
  control.setAttribute("aria-invalid", "false");
  control.setAttribute("aria-describedby", idError);

  const error = crearElemento("p", "campo-medicacion__error", "");
  error.id = idError;

  contenedor.append(etiquetaElemento, control, error);

  if (ayuda) {
    const elementoAyuda = crearElemento("p", "campo-medicacion__ayuda", ayuda);
    contenedor.insertBefore(elementoAyuda, error);
  }

  return { contenedor, control, error };
};

export const inicializarMedicacion = async () => {
  const contenedorPrincipal = document.querySelector(".contenido-seccion");

  if (!contenedorPrincipal) return;

  const [medicamentos, tratamientos] = await Promise.all([
    obtenerTodos("medicamentos"),
    obtenerTodos("tratamientos"),
  ]);

  contenedorPrincipal.replaceChildren();

  const cabecera = crearElemento("header", "seccion-introduccion__cabecera");
  cabecera.append(
    crearElemento("h2", "seccion-introduccion__titulo", "Medicación"),
    crearElemento(
      "p",
      "seccion-introduccion__subtitulo",
      "Registra tu tratamiento actual para premarcarlo en tus entradas diarias"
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

  medicamentos.forEach((medicamento) => {
    const opcion = document.createElement("option");
    opcion.value = String(medicamento.id);
    opcion.textContent = medicamento.nombre;
    campoMedicamento.control.append(opcion);
  });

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
  campoVeces.control.step = "1";
  campoVeces.control.inputMode = "numeric";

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
  estadoFormulario.setAttribute("role", "status");

  grupo.append(
    campoMedicamento.contenedor,
    campoNombreNuevo.contenedor,
    campoDosis.contenedor,
    campoVeces.contenedor,
    campoFechaInicio.contenedor,
    campoFechaFin.contenedor
  );

  formulario.append(grupo, botonGuardar, estadoFormulario);
  contenedorPrincipal.append(cabecera, formulario);

  const listado = crearElemento("section", "tratamientos__listado");
  contenedorPrincipal.append(listado);

  const medicamentosActuales = [...medicamentos];
  const tratamientosActuales = [...tratamientos];
  let medicamentoCreadoEnIntento = null;

  const renderizarTratamientos = () => {
    listado.replaceChildren();

    if (tratamientosActuales.length === 0) {
      listado.append(
        crearElemento(
          "p",
          "estado-vacio",
          "Todavía no has registrado ningún tratamiento."
        )
      );
      return;
    }

    const ordenados = [...tratamientosActuales].sort((a, b) => {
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
        { etiqueta: "Dosis", valor: tratamiento.dosisTexto },
        {
          etiqueta: "Veces al día",
          valor: String(tratamiento.vecesAlDia ?? "No indicado"),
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

  const campos = [
    campoMedicamento.control,
    campoNombreNuevo.control,
    campoDosis.control,
    campoVeces.control,
    campoFechaInicio.control,
    campoFechaFin.control,
  ];
  const camposTocados = new Set();
  let enviando = false;

  const esMedicamentoNuevo = () =>
    campoMedicamento.control.value === VALOR_NUEVO_MEDICAMENTO;

  const obtenerErrorCampo = (campo) => {
    switch (campo.name) {
      case "medicamento":
        return campo.value
          ? null
          : "Selecciona un medicamento o crea uno nuevo.";

      case "nombreMedicamento":
        return esMedicamentoNuevo()
          ? validarNombreMedicamento(campo.value)
          : null;

      case "dosis":
        return validarDosisTratamiento(campo.value);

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

  const mostrarError = (campo, mensajeError) => {
    const identificador = campo.getAttribute("aria-describedby");
    const elementoError = identificador
      ? document.getElementById(identificador)
      : null;

    if (elementoError) elementoError.textContent = mensajeError ?? "";
    campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
  };

  const validarCampo = (campo) => {
    const mensajeError = obtenerErrorCampo(campo);
    mostrarError(campo, mensajeError);
    return !mensajeError;
  };

  const actualizarBotonGuardar = () => {
    botonGuardar.disabled = enviando || campos.some(obtenerErrorCampo);
  };

  const actualizarVisibilidadNombreNuevo = () => {
    campoNombreNuevo.contenedor.hidden = !esMedicamentoNuevo();
  };

  actualizarVisibilidadNombreNuevo();
  actualizarBotonGuardar();

  formulario.addEventListener("change", (evento) => {
    const campo = evento.target;

    if (!campos.includes(campo)) return;

    camposTocados.add(campo);

    if (campo === campoMedicamento.control) {
      actualizarVisibilidadNombreNuevo();
      if (esMedicamentoNuevo()) {
        mostrarError(campoNombreNuevo.control, null);
      }
    }

    validarCampo(campo);

    if (
      campo === campoFechaInicio.control &&
      camposTocados.has(campoFechaFin.control)
    ) {
      validarCampo(campoFechaFin.control);
    }

    actualizarBotonGuardar();
  });

  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;

    if (!campos.includes(campo)) return;

    estadoFormulario.textContent = "";

    if (camposTocados.has(campo)) validarCampo(campo);

    if (
      campo === campoFechaInicio.control &&
      camposTocados.has(campoFechaFin.control)
    ) {
      validarCampo(campoFechaFin.control);
    }

    actualizarBotonGuardar();
  });

  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    if (enviando) return;

    campos.forEach((campo) => camposTocados.add(campo));
    const camposInvalidos = campos.filter((campo) => !validarCampo(campo));

    if (camposInvalidos.length > 0) {
      actualizarBotonGuardar();
      camposInvalidos[0].focus();
      return;
    }

    const dosis = campoDosis.control.value.trim();
    const vecesAlDia = Number(campoVeces.control.value);
    const fechaInicio = campoFechaInicio.control.value;
    const fechaFin = campoFechaFin.control.value || null;
    const ahora = new Date().toISOString();

    enviando = true;
    actualizarBotonGuardar();
    grupo.disabled = true;
    estadoFormulario.textContent = "Guardando el tratamiento…";

    try {
      let medicamentoId = campoMedicamento.control.value;

      if (esMedicamentoNuevo()) {
        if (!medicamentoCreadoEnIntento) {
          medicamentoCreadoEnIntento = await crear("medicamentos", {
            nombre: campoNombreNuevo.control.value.trim(),
            dosisPrescritaTexto: dosis,
            horarioTexto:
              vecesAlDia === 1 ? "1 vez al día" : `${vecesAlDia} veces al día`,
            notas: "",
            estado: "activo",
            fechaInicio,
            fechaFin,
            creadoEn: ahora,
            actualizadoEn: ahora,
          });

          medicamentosActuales.push(medicamentoCreadoEnIntento);

          const opcion = document.createElement("option");
          opcion.value = String(medicamentoCreadoEnIntento.id);
          opcion.textContent = medicamentoCreadoEnIntento.nombre;
          campoMedicamento.control.append(opcion);
        }

        medicamentoId = medicamentoCreadoEnIntento.id;
      }

      const nuevoTratamiento = await crear("tratamientos", {
        medicamentoId,
        dosisTexto: dosis,
        vecesAlDia,
        fechaInicio,
        fechaFin,
        creadoEn: ahora,
      });

      tratamientosActuales.push(nuevoTratamiento);
      medicamentoCreadoEnIntento = null;
      renderizarTratamientos();

      formulario.reset();
      campoFechaInicio.control.value = obtenerFechaHoy();
      actualizarVisibilidadNombreNuevo();
      camposTocados.clear();
      campos.forEach((campo) => mostrarError(campo, null));
      estadoFormulario.textContent = "Tratamiento guardado correctamente.";
    } catch (error) {
      console.error("No se pudo guardar el tratamiento:", error);
      estadoFormulario.textContent = medicamentoCreadoEnIntento
        ? "El medicamento se ha creado, pero no se ha podido guardar el tratamiento. Inténtalo de nuevo."
        : "No se ha podido guardar el tratamiento. Inténtalo de nuevo.";
    } finally {
      grupo.disabled = false;
      enviando = false;
      actualizarBotonGuardar();
    }
  });
};
