import { mostrarAvisoError } from "./aviso-error.js";
import { montarContacto } from "./contacto.js";
import { montarEvolucion } from "./evolucion.js";
import { montarHistorial } from "./historial.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { montarInicio } from "./inicio.js";
import { obtenerFechaHoy } from "./validacion.js";
import { montarLogin } from "./login.js";
import { montarMedicacion } from "./medicacion.js";
import { montarMensajes } from "./mensajes.js";
import { montarNuevaEntrada } from "./nueva-entrada.js";
import { montarPerfil } from "./perfil.js";
import { montarRegistro } from "./registro.js";
import { montarSintomas } from "./sintomas.js";
import { ErrorPeticion, mensajeError } from "./peticiones.js";
import {
  ANTES_DE_CERRAR,
  cerrarSesion,
  EVENTO_SESION,
  obtenerSesion,
} from "./sesion.js";

const rutas = {
  "#/login": {
    titulo: "Iniciar sesión · Syntia",
    acceso: "invitados",
    claseBody: "pagina-login",
    montar: (contenedor, contexto) => montarLogin(contenedor, contexto),
  },
  "#/registro": {
    titulo: "Crear cuenta · Syntia",
    acceso: "invitados",
    claseBody: "pagina-registro",
    montar: (contenedor, contexto) =>
      montarRegistro(contenedor, { ...contexto, modoEdicion: false }),
  },
  "#/contacto": {
    titulo: "Contacto · Syntia",
    acceso: "publica",
    claseBody: "pagina-contacto",
    montar: montarContacto,
    cargaLocal: true,
  },
  "#/historial": {
    titulo: "Historial · Syntia",
    acceso: "privada",
    seccion: "historial",
    montar: montarHistorial,
    cargaLocal: true,
  },
  "#/medicacion": {
    titulo: "Medicación · Syntia",
    acceso: "privada",
    seccion: "medicacion",
    montar: montarMedicacion,
  },
  "#/mensajes": {
    titulo: "Mensajes · Syntia",
    acceso: "privada",
    seccion: "mensajes",
    montar: montarMensajes,
  },
  "#/nuevo-registro": {
    titulo: "Nuevo registro · Syntia",
    acceso: "privada",
    montar: montarNuevaEntrada,
    cargaLocal: true,
  },
  "#/perfil": {
    titulo: "Mi perfil · Syntia",
    acceso: "privada",
    seccion: "perfil",
    montar: montarPerfil,
    cargaLocal: true,
  },
  "#/sintomas": {
    titulo: "Síntomas · Syntia",
    acceso: "privada",
    seccion: "sintomas",
    montar: montarSintomas,
  },
  "#/evolucion": {
    titulo: "Evolución · Syntia",
    acceso: "privada",
    seccion: "evolucion",
    montar: montarEvolucion,
    cargaLocal: true,
  },
};

export const inicializarRouter = () => {
  const vista = document.querySelector("#vista-router");
  const estadoRuta = document.querySelector("#estado-ruta");
  const barraLateral = document.querySelector(".barra-lateral");
  const bloquesInicio = document.querySelectorAll(
    ".bienvenida, .cuadricula-resumen, .pie-pagina"
  );
  if (!vista || !bloquesInicio.length) return;
  const cargaRuta = crearEstadoCarga(estadoRuta, vista);

  let controlador;
  let token = 0;
  let vistaActual = null;
  let rutaVigente = "";

  const navegar = (ruta) => {
    window.location.hash = ruta;
  };

  const aplicarLayout = (definicion) => {
    const fecha = document.querySelector("#fecha-actual");
    fecha.dateTime = obtenerFechaHoy();
    fecha.textContent = new Date().toLocaleDateString("es-ES", {
      dateStyle: "full",
    });
    const esPublica =
      definicion?.acceso === "publica" || definicion?.acceso === "invitados";
    if (barraLateral) barraLateral.hidden = esPublica;
    document.body.className = esPublica ? definicion.claseBody : "aplicacion";
  };

  const mostrarBloquesInicio = (mostrar) => {
    bloquesInicio.forEach((bloque) => {
      bloque.hidden = !mostrar;
    });
  };

  const marcarEnlaceActivo = (seccion) => {
    document.querySelectorAll(".navegacion__enlace").forEach((enlace) => {
      const activo = enlace.dataset.section === seccion;
      enlace.classList.toggle("navegacion__enlace--actual", activo);
      if (activo) {
        enlace.setAttribute("aria-current", "page");
      } else {
        enlace.removeAttribute("aria-current");
      }
    });
  };

  const enfocar = (elemento) => {
    if (!elemento) return;
    elemento.tabIndex = -1;
    elemento.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };

  const mostrarInicio = (conFoco) => {
    controlador?.abort();
    controlador = new AbortController();
    token++;
    vista.hidden = true;
    vista.replaceChildren();
    mostrarBloquesInicio(true);
    aplicarLayout(null);
    document.title = "Inicio · Syntia";
    marcarEnlaceActivo("inicio");
    montarInicio(controlador.signal);
    if (conFoco) enfocar(document.querySelector(".bienvenida__titulo"));
  };

  const salidaDeError = () =>
    obtenerSesion()
      ? { href: "#/inicio", texto: "Volver al inicio" }
      : { href: "#/login", texto: "Iniciar sesión" };

  const mostrar404 = () => {
    aplicarLayout(obtenerSesion() ? null : rutas["#/login"]);
    mostrarBloquesInicio(false);
    vista.hidden = false;
    document.title = "Página no encontrada · Syntia";
    marcarEnlaceActivo(null);

    enfocar(
      mostrarAvisoError(vista, {
        titulo: "Página no encontrada",
        descripcion:
          "La dirección que has abierto no corresponde a ninguna vista de Syntia.",
        salida: salidaDeError(),
      })
    );
  };

  const accesoDe = (rutaBase, parametros) => {
    if (!rutaBase || rutaBase === "#/" || rutaBase === "#/inicio")
      return "privada";
    if (rutaBase === "#/registro" && parametros.get("editar") === "1") {
      return "privada";
    }
    return rutas[rutaBase]?.acceso;
  };

  const resolverRuta = async (conFoco) => {
    const rutaCompleta = window.location.hash;
    const [rutaBase, query = ""] = rutaCompleta.split("?");
    const parametros = new URLSearchParams(query);

    if (vistaActual?.puedeSalir && !vistaActual.puedeSalir()) {
      window.history.replaceState(
        null,
        "",
        rutaVigente || `${window.location.pathname}${window.location.search}`
      );
      return;
    }

    const acceso = accesoDe(rutaBase, parametros);
    if (acceso === "privada" && !obtenerSesion()) {
      window.location.replace("#/login");
      return;
    }
    if (acceso === "invitados" && obtenerSesion()) {
      window.location.replace("#/inicio");
      return;
    }
    vistaActual = null;
    rutaVigente = rutaCompleta;
    cargaRuta.limpiar();
    estadoRuta.textContent = "";
    estadoRuta.classList.remove("utilidad-oculta");
    if (!rutaCompleta || rutaCompleta === "#/" || rutaBase === "#/inicio") {
      mostrarInicio(conFoco);
      return;
    }

    const definicion = rutas[rutaBase];
    controlador?.abort();
    controlador = new AbortController();
    const miToken = ++token;

    if (!definicion) {
      mostrar404();
      return;
    }

    const definicionEfectiva =
      rutaBase === "#/registro" && parametros.get("editar") === "1"
        ? {
            ...definicion,
            acceso,
            cargaLocal: true,
            seccion: "perfil",
            titulo: "Editar perfil · Syntia",
          }
        : definicion;

    aplicarLayout(definicionEfectiva);
    mostrarBloquesInicio(false);
    vista.hidden = false;
    vista.replaceChildren();
    document.title = definicionEfectiva.titulo;
    marcarEnlaceActivo(definicionEfectiva.seccion);

    const { signal } = controlador;
    const focoAlMontar = document.activeElement;
    // El resultado solo toma el foco si no hay un nuevo destino activo.
    const conservaFocoDeNavegacion = () =>
      document.activeElement === document.body ||
      document.activeElement === focoAlMontar;
    const contexto = {
      signal,
      navegar:
        acceso === "invitados"
          ? (ruta) => window.location.replace(ruta)
          : navegar,
    };
    const terminarCarga = definicionEfectiva.cargaLocal
      ? () => {}
      : cargaRuta.iniciar(
          `Cargando ${definicionEfectiva.titulo.split(" · ")[0]}…`
        );
    signal.addEventListener("abort", terminarCarga, { once: true });
    let montaje;
    try {
      montaje =
        rutaBase === "#/registro" && parametros.get("editar") === "1"
          ? await montarRegistro(vista, { ...contexto, modoEdicion: true })
          : await definicion.montar(vista, contexto);
    } catch (error) {
      if (miToken !== token || signal.aborted) return;
      controlador.abort();
      terminarCarga();
      if (error instanceof ErrorPeticion && error.esCancelacion) return;
      console.error("No se pudo cargar la vista:", error);
      const esLectura =
        error instanceof ErrorPeticion && error.metodo === "GET";
      let accion;
      if (esLectura && error.status === 401 && obtenerSesion()) {
        accion = {
          texto: "Volver a iniciar sesión",
          ejecutar: () => {
            cerrarSesion();
            window.location.replace("#/login");
          },
        };
      } else if (esLectura && error.reintentable) {
        accion = { texto: "Reintentar", ejecutar: () => resolverRuta(true) };
      }
      const enfocarError =
        conservaFocoDeNavegacion() || vista.contains(document.activeElement);
      const encabezado = mostrarAvisoError(vista, {
        titulo: `No se pudo cargar ${definicionEfectiva.titulo.split(" · ")[0]}`,
        descripcion: mensajeError(error, "Vuelve a una vista disponible."),
        salida: salidaDeError(),
        accion,
      });
      if (enfocarError) {
        enfocar(encabezado);
      } else {
        estadoRuta.classList.add("utilidad-oculta");
        estadoRuta.textContent = encabezado.textContent;
      }
      return;
    }
    if (miToken !== token || signal.aborted) return;
    signal.removeEventListener("abort", terminarCarga);
    terminarCarga();
    vistaActual =
      montaje?.puedeSalir || montaje?.bloqueado
        ? {
            puedeSalir: montaje.puedeSalir ?? (() => !montaje.bloqueado()),
            bloqueado: montaje.bloqueado,
          }
        : null;
    rutaVigente = rutaCompleta;
    if (
      conFoco &&
      conservaFocoDeNavegacion() &&
      !vista.contains(document.activeElement)
    )
      enfocar(vista.querySelector("h1"));
  };

  window.addEventListener("hashchange", () => resolverRuta(true));
  document.addEventListener(ANTES_DE_CERRAR, (evento) => {
    if (vistaActual?.puedeSalir && !vistaActual.puedeSalir()) {
      evento.preventDefault();
    } else {
      vistaActual = null;
    }
  });
  window.addEventListener("beforeunload", (evento) => {
    if (!vistaActual?.bloqueado?.()) return;
    evento.preventDefault();
    evento.returnValue = "";
  });
  let propietario = obtenerSesion()?.id;
  document.addEventListener(EVENTO_SESION, () => {
    const [rutaBase, query = ""] = window.location.hash.split("?");
    const acceso = accesoDe(rutaBase, new URLSearchParams(query));
    const sesion = obtenerSesion();
    const cambio = propietario !== sesion?.id;
    propietario = sesion?.id;
    if (acceso === "privada" && !sesion) {
      // Si la vista conserva un diario de recuperación, no se desmonta:
      // su propio listener de sesión refleja el cierre y podrá reanudar.
      if (vistaActual?.bloqueado?.()) return;
      vistaActual = null;
      controlador?.abort();
      window.location.replace("#/login");
    } else if (acceso === "invitados" && cambio && !sesion) {
      resolverRuta(false);
    } else if (
      cambio &&
      ["", "#/", "#/inicio", "#/sintomas", "#/mensajes", "#/contacto"].includes(
        rutaBase
      )
    ) {
      resolverRuta(false);
    }
    // En rutas de invitados no se redirige aquí: el propio login/registro
    // navega al terminar, para no interrumpir su temporizador ni su mensaje.
  });

  resolverRuta(false);
};
