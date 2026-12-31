"use strict";

import { mostrarAviso } from "./aviso.js";
import { obtenerPorId, eliminarCuenta } from "./almacen.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { cerrarSesion, EVENTO_SESION, obtenerSesion } from "./sesion.js";
import { mensajeError } from "./peticiones.js";
import { hacerAnunciable, mostrarDatosPerfil } from "./ui.js";

export const montarPerfil = async (
  contenedorPrincipal,
  { signal, navegar, estadoSeccion: estadoExterno } = {}
) => {
  if (!contenedorPrincipal || signal?.aborted) return;

  const estadoSeccion =
    estadoExterno ??
    (() => {
      const estado = document.createElement("p");
      estado.id = "estado-seccion";
      hacerAnunciable(estado);
      return estado;
    })();
  const salirAlLogin = () => navegar("#/login");
  const cabecera = document.createElement("header");
  cabecera.className = "seccion-introduccion__cabecera";
  const titulo = document.createElement("h1");
  titulo.className = "seccion-introduccion__titulo";
  titulo.textContent = "Mi perfil";
  titulo.tabIndex = -1;
  const subtitulo = document.createElement("p");
  subtitulo.className = "seccion-introduccion__subtitulo";
  subtitulo.textContent = "Consulta y gestiona los datos de tu cuenta";
  cabecera.append(titulo, subtitulo);
  const datosPerfil = document.createElement("div");
  const cargaPerfil = crearEstadoCarga(estadoSeccion, datosPerfil, { signal });
  contenedorPrincipal.replaceChildren(
    cabecera,
    ...(!estadoExterno ? [estadoSeccion] : []),
    datosPerfil
  );

  let ultimoUsuarioId;
  let ultimaCarga = 0;
  let eliminando = false;
  const cargarPerfil = async () => {
    const usuarioId = obtenerSesion()?.id ?? null;
    if (usuarioId === ultimoUsuarioId) return;
    ultimoUsuarioId = usuarioId;
    const carga = ++ultimaCarga;
    const vigente = () =>
      !signal?.aborted &&
      carga === ultimaCarga &&
      obtenerSesion()?.id === usuarioId;
    datosPerfil.replaceChildren();

    if (!usuarioId) {
      cargaPerfil.limpiar();
      mostrarAviso(
        estadoSeccion,
        "warning",
        "Inicia sesión para consultar, editar o eliminar tu perfil."
      );
      return;
    }

    const terminarCarga = cargaPerfil.iniciar("Cargando…");
    let usuario;
    try {
      usuario = await obtenerPorId("usuarios", usuarioId, { signal });
    } catch (error) {
      if (!vigente()) return;

      console.error("No se pudo cargar el perfil:", error);
      mostrarAviso(
        estadoSeccion,
        "error",
        error.status === 404
          ? "No se ha encontrado la información de tu perfil."
          : mensajeError(
              error,
              "No se pudo cargar el perfil. Vuelve a intentarlo."
            )
      );
      const reintentar = document.createElement("button");
      reintentar.className = "boton boton--principal";
      reintentar.textContent = "Reintentar";
      reintentar.addEventListener(
        "click",
        () => {
          titulo.focus();
          ultimoUsuarioId = undefined;
          cargarPerfil();
        },
        { signal, once: true }
      );
      datosPerfil.append(reintentar);
      return;
    } finally {
      terminarCarga();
    }

    if (!vigente()) return;

    mostrarDatosPerfil(usuario, datosPerfil);
    estadoSeccion.textContent = "";

    const botonDeBorrado = contenedorPrincipal.querySelector(
      ".tarjeta-perfil__boton--eliminar"
    );
    const estadoPerfil = contenedorPrincipal.querySelector(
      ".tarjeta-perfil__estado"
    );
    const cargaBorrado = crearEstadoCarga(
      estadoPerfil,
      botonDeBorrado.parentElement,
      {
        signal,
      }
    );

    botonDeBorrado.addEventListener("click", async () => {
      if (signal?.aborted || eliminando || obtenerSesion()?.id !== usuarioId)
        return;

      const confirmacion = window.confirm(
        "¿Estás seguro de que quieres eliminar tu cuenta? Esta acción no se puede deshacer."
      );
      if (!confirmacion) return;

      eliminando = true;
      const terminarBorrado = cargaBorrado.iniciar("Eliminando la cuenta…");
      estadoPerfil.tabIndex = -1;
      estadoPerfil.focus();
      botonDeBorrado.disabled = true;

      let activa = true;
      const intentoValido = () => activa && obtenerSesion()?.id === usuarioId;
      const invalidarSiCambiaSesion = () => {
        if (obtenerSesion()?.id !== usuarioId) activa = false;
      };
      document.addEventListener(EVENTO_SESION, invalidarSiCambiaSesion);

      try {
        await eliminarCuenta(usuarioId, intentoValido);
        if (!intentoValido()) return;
        cerrarSesion();
        salirAlLogin();
      } catch (error) {
        if (error.sesionCambiada || !intentoValido()) return;

        if (error.cuentaInexistente) {
          const mensaje =
            "Tu cuenta ya no existe, pero no se ha podido confirmar la eliminación completa de tus datos.";
          mostrarAviso(estadoPerfil, "warning", mensaje);
          window.alert(mensaje);
          if (!intentoValido()) return;
          cerrarSesion();
          salirAlLogin();
          return;
        }

        mostrarAviso(
          estadoPerfil,
          "warning",
          "No se ha podido completar la eliminación. Puede que ya se haya eliminado parte de tu información; no se ha restaurado nada. Puedes intentarlo de nuevo."
        );
        botonDeBorrado.disabled = false;
        if (document.activeElement === estadoPerfil) botonDeBorrado.focus();
      } finally {
        terminarBorrado();
        document.removeEventListener(EVENTO_SESION, invalidarSiCambiaSesion);
        eliminando = false;
      }
    });
  };

  document.addEventListener(EVENTO_SESION, cargarPerfil, { signal });
  await cargarPerfil();

  return {
    puedeSalir: () => !eliminando,
    bloqueado: () => eliminando,
  };
};
