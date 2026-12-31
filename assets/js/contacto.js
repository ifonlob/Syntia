"use strict";

import { mostrarAviso } from "./aviso.js";
import {
  validarNombreContacto,
  validarEmail,
  validarTelefono,
  validarMotivo,
  validarMensaje,
} from "./validacion.js";

import { crearComprobandoId } from "./almacen.js";
import { obtenerSesion } from "./sesion.js";
import {
  MENSAJE_COMPROBAR_ENVIO,
  mensajeError,
  obtenerTexto,
} from "./peticiones.js";
import { enfocarEstadoDeFormulario } from "./ui.js";
import { crearEstadoCarga } from "./estado-carga.js";

const montarFormularioContacto = async (formulario, { signal } = {}) => {
  if (!formulario) return;

  const campos = [
    ...formulario.querySelectorAll(
      'input:not([type="hidden"]):not([type="checkbox"]), select, textarea'
    ),
  ];

  const campoNombre = formulario.elements.namedItem("nombre");
  const campoEmail = formulario.elements.namedItem("email");
  const campoTelefono = formulario.elements.namedItem("telefono");
  const telefonoOpcional = formulario.querySelector("#telefono-opcional");
  const casillaPrefiereLlamada =
    formulario.elements.namedItem("prefiereLlamada");
  const campoMensaje = formulario.elements.namedItem("mensaje");

  const contadorMensaje = formulario.querySelector("#contador-mensaje");
  const estadoContacto = formulario.querySelector("#estado-contacto");
  const botonEnviar = formulario.querySelector("#boton-enviar-contacto");
  const gruposFormulario = formulario.querySelectorAll("fieldset");
  const cargaEnvio = crearEstadoCarga(estadoContacto, gruposFormulario, {
    signal,
  });

  const camposTocados = new Set();
  let enviando = false;
  let mensajePendiente = null;
  let verificarPendiente = false;

  const usuarioId = obtenerSesion()?.id;
  const nombreCookie = usuarioId
    ? `syntia_cuenta_contacto_${encodeURIComponent(usuarioId)}`
    : "syntia_contacto_invitado";

  const obtenerCookie = (nombre) => {
    const prefijo = `${nombre}=`;

    const cookieEncontrada = document.cookie
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(prefijo));

    if (!cookieEncontrada) return null;

    try {
      return decodeURIComponent(cookieEncontrada.slice(prefijo.length));
    } catch {
      return null;
    }
  };

  const cargarDatosRecordados = () => {
    const valorCookie = obtenerCookie(nombreCookie);

    if (!valorCookie) return;

    try {
      const datosContacto = JSON.parse(valorCookie);

      campoNombre.value =
        typeof datosContacto.nombre === "string" &&
        datosContacto.nombre.length <= campoNombre.maxLength
          ? datosContacto.nombre
          : "";

      campoEmail.value =
        typeof datosContacto.email === "string" &&
        datosContacto.email.length <= campoEmail.maxLength
          ? datosContacto.email
          : "";
    } catch {
      console.warn("No se pudieron recuperar los datos de contacto.");
    }
  };

  const guardarDatosRecordados = (nombre, email) => {
    const datosContacto = encodeURIComponent(JSON.stringify({ nombre, email }));

    const fechaCaducidad = new Date();
    fechaCaducidad.setDate(fechaCaducidad.getDate() + 30);

    const seguridad = window.location.protocol === "https:" ? "; Secure" : "";

    document.cookie =
      `${nombreCookie}=${datosContacto}; ` +
      `expires=${fechaCaducidad.toUTCString()}; ` +
      `path=/; SameSite=Lax${seguridad}`;
  };

  const mostrarError = (campo, mensajeError) => {
    const elementoError = document.getElementById(`error-${campo.id}`);

    if (!elementoError) return;

    elementoError.textContent = mensajeError ?? "";

    campo.setAttribute("aria-invalid", String(Boolean(mensajeError)));
  };
  const obtenerErrorCampo = (campo) => {
    switch (campo.name) {
      case "nombre":
        return validarNombreContacto(campo.value);

      case "email":
        return validarEmail(campo.value);

      case "telefono":
        return validarTelefono(campo.value, casillaPrefiereLlamada.checked);

      case "motivo":
        return validarMotivo(campo.value);

      case "mensaje":
        return validarMensaje(campo.value, campo.minLength, campo.maxLength);
      default:
        return null;
    }
  };

  const validarCampo = (campo) => {
    const mensajeError = obtenerErrorCampo(campo);
    mostrarError(campo, mensajeError);

    return !mensajeError;
  };

  const actualizarBotonEnvio = () => {
    campoTelefono.required = casillaPrefiereLlamada.checked;
    telefonoOpcional.hidden = campoTelefono.required;
    botonEnviar.disabled = enviando || campos.some(obtenerErrorCampo);
  };

  const actualizarContador = () => {
    contadorMensaje.textContent = `${campoMensaje.value.length} / ${campoMensaje.maxLength} caracteres`;
  };
  cargarDatosRecordados();

  actualizarContador();
  actualizarBotonEnvio();

  formulario.addEventListener("focusin", actualizarBotonEnvio, { signal });

  formulario.addEventListener("focusout", (evento) => {
    const campo = evento.target;

    if (!campos.includes(campo)) return;

    camposTocados.add(campo);

    validarCampo(campo);
    actualizarBotonEnvio();
  });

  formulario.addEventListener("input", (evento) => {
    const campo = evento.target;

    if (campo === campoMensaje) {
      actualizarContador();
    }

    if (estadoContacto && !verificarPendiente) {
      estadoContacto.textContent = "";
    }

    if (camposTocados.has(campo)) validarCampo(campo);
    actualizarBotonEnvio();
  });

  formulario.addEventListener("change", (evento) => {
    const campo = evento.target;

    if (campo === casillaPrefiereLlamada) {
      camposTocados.add(campoTelefono);

      validarCampo(campoTelefono);
    } else if (camposTocados.has(campo)) {
      validarCampo(campo);
    }
    actualizarBotonEnvio();
  });

  formulario.addEventListener(
    "submit",
    async (evento) => {
      evento.preventDefault();

      if (enviando || signal?.aborted) return;

      if (estadoContacto) {
        estadoContacto.textContent = "";
      }

      campos.forEach((campo) => camposTocados.add(campo));

      const camposInvalidos = campos.filter((campo) => !validarCampo(campo));

      if (camposInvalidos.length > 0) {
        actualizarBotonEnvio();
        camposInvalidos[0].focus();
        return;
      }

      mensajePendiente ??= {
        ...(usuarioId ? { usuarioId } : {}),
        id: globalThis.crypto?.randomUUID?.() ?? `mensaje-${Date.now()}`,
        nombre: campoNombre.value.trim(),
        email: campoEmail.value.trim(),
        telefono: campoTelefono.value.trim(),
        prefiereLlamada: casillaPrefiereLlamada.checked,
        motivo: formulario.elements.namedItem("motivo").value,
        mensaje: campoMensaje.value.trim(),
        creadoEn: new Date().toISOString(),
      };
      const nuevoMensaje = mensajePendiente;

      enviando = true;
      const terminarCarga = cargaEnvio.iniciar("Guardando el mensaje…");
      enfocarEstadoDeFormulario(formulario, estadoContacto);
      actualizarBotonEnvio();
      gruposFormulario.forEach((grupo) => (grupo.disabled = true));

      try {
        await crearComprobandoId("mensajes", nuevoMensaje, verificarPendiente);
        if (signal?.aborted) return;
      } catch (error) {
        if (signal?.aborted) return;
        verificarPendiente = Boolean(error.resultadoIncierto);
        if (!verificarPendiente) mensajePendiente = null;
        console.error("No se pudo guardar el mensaje:", error);

        if (estadoContacto) {
          mostrarAviso(
            estadoContacto,
            verificarPendiente ? "warning" : "error",
            verificarPendiente
              ? MENSAJE_COMPROBAR_ENVIO
              : mensajeError(
                  error,
                  "No se ha podido guardar el mensaje. Inténtalo de nuevo."
                )
          );
        }

        return;
      } finally {
        terminarCarga();
        enviando = false;
        if (!signal?.aborted) {
          gruposFormulario.forEach(
            (grupo) => (grupo.disabled = verificarPendiente)
          );
          actualizarBotonEnvio();
        }
      }

      mensajePendiente = null;
      verificarPendiente = false;
      gruposFormulario.forEach((grupo) => (grupo.disabled = false));
      guardarDatosRecordados(nuevoMensaje.nombre, nuevoMensaje.email);

      formulario.reset();

      camposTocados.clear();

      campos.forEach((campo) => mostrarError(campo, null));

      campoNombre.value = nuevoMensaje.nombre;
      campoEmail.value = nuevoMensaje.email;

      actualizarContador();
      actualizarBotonEnvio();

      if (estadoContacto) {
        mostrarAviso(
          estadoContacto,
          "success",
          "Tu mensaje se ha guardado correctamente."
        );
      }
    },
    { signal }
  );

  const textoAyuda = document.querySelector("#texto-ayuda");
  const estadoAyuda = document.querySelector("#estado-ayuda");
  const terminarAyuda = crearEstadoCarga(estadoAyuda, textoAyuda, {
    signal,
  }).iniciar("Cargando la ayuda…");

  try {
    const texto = await obtenerTexto("./assets/ayuda.txt", {
      signal,
    });
    if (!signal?.aborted) textoAyuda.textContent = texto;
  } catch (error) {
    if (signal?.aborted) return;
    console.error("No se pudo cargar la ayuda:", error);
    mostrarAviso(
      estadoAyuda,
      "error",
      mensajeError(error, "No se pudo cargar la ayuda. Inténtalo más tarde.")
    );
  } finally {
    terminarAyuda();
  }
};

export const montarContacto = async (contenedor, { signal } = {}) => {
  const plantilla = document.querySelector("#plantilla-contacto");
  if (!contenedor || !plantilla || signal?.aborted) return;
  contenedor.replaceChildren(plantilla.content.cloneNode(true));
  await montarFormularioContacto(
    contenedor.querySelector("#formulario-contacto"),
    { signal }
  );
};
