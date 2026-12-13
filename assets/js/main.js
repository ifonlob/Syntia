"use strict";

import { inicializarHistorial } from "./historial.js";
import { inicializarEvolucion } from "./evolucion.js";
import { inicializarSintomas } from "./sintomas.js";
import { inicializarFormularioRegistro } from "./registro.js";
import { inicializarFormularioLogin } from "./login.js";
import { inicializarFormularioContacto } from "./contacto.js";
import { inicializarMensajes } from "./mensajes.js";
import { inicializarPerfil } from "./perfil.js";
import { inicializarMedicacion } from "./medicacion.js";
import { inicializarNuevaEntrada } from "./nueva-entrada.js";
import { inicializarRouter } from "./router.js";
import { inicializarCabeceraSesion } from "./sesion.js";

const paginaActual = document.body.dataset.page;
inicializarCabeceraSesion();

const cargarSeccion = async (seccionActual) => {
  const estadoSeccion = document.querySelector("#estado-seccion");
  estadoSeccion.textContent = "Cargando…";

  try {
    switch (seccionActual) {
      case "nuevo-registro":
        await inicializarNuevaEntrada(async () => {
          const url = new URL(window.location.href);
          url.searchParams.set("seccion", "historial");
          window.history.replaceState(null, "", url);
          await cargarSeccion("historial");
        });
        break;

      case "historial":
        await inicializarHistorial(estadoSeccion);
        return;

      case "evolucion":
        inicializarEvolucion();
        break;

      case "sintomas":
        await inicializarSintomas();
        break;

      case "perfil":
        await inicializarPerfil(estadoSeccion);
        return;

      case "mensajes":
        await inicializarMensajes(estadoSeccion);
        break;

      case "medicacion":
        await inicializarMedicacion();
        break;
    }

    estadoSeccion.textContent = "";
  } catch (error) {
    console.error(`No se pudo cargar la sección ${seccionActual}:`, error);
    estadoSeccion.textContent =
      "No se pudo cargar esta sección. Comprueba que el servidor esté disponible y vuelve a intentarlo.";
  }
};

switch (paginaActual) {
  case "registro":
    await inicializarFormularioRegistro();
    break;
  case "login":
    inicializarFormularioLogin();
    break;
  case "contacto":
    await inicializarFormularioContacto();
    break;

  case "seccion": {
    const parametros = new URLSearchParams(window.location.search);
    const seccionActual = parametros.get("seccion");

    await cargarSeccion(seccionActual);
    break;
  }
}

if (!paginaActual) inicializarRouter();
