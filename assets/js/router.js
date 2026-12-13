import { montarEvolucion } from "./evolucion.js";
import { montarSintomas } from "./sintomas.js";
import { EVENTO_SESION, obtenerSesion } from "./sesion.js";

const rutas = {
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
  },
};

export const inicializarRouter = () => {
  const vista = document.querySelector("#vista-router");
  const bloquesInicio = document.querySelectorAll(
    ".bienvenida, .cuadricula-resumen, .pie-pagina"
  );
  if (!vista || !bloquesInicio.length) return;

  const mostrarBloquesInicio = (mostrar) => {
    bloquesInicio.forEach((bloque) => {
      bloque.hidden = !mostrar;
    });
  };

  let controlador;
  let token = 0;

  const marcarEnlaceActivo = (seccion) => {
    document.querySelectorAll(".navegacion__enlace").forEach((enlace) => {
      if (enlace.dataset.section === seccion) {
        enlace.setAttribute("aria-current", "page");
      } else {
        enlace.removeAttribute("aria-current");
      }
    });
  };

  const enfocarVista = () => {
    const encabezado = vista.querySelector("h1, h2");
    if (!encabezado) return;
    encabezado.tabIndex = -1;
    encabezado.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };

  const mostrarInicio = (conFoco) => {
    controlador?.abort();
    token++;
    vista.hidden = true;
    vista.replaceChildren();
    mostrarBloquesInicio(true);
    document.title = "Inicio · Syntia";
    marcarEnlaceActivo("inicio");
    if (conFoco) {
      const titulo = document.querySelector(".bienvenida__titulo");
      titulo.tabIndex = -1;
      titulo.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  };

  const mostrar404 = () => {
    mostrarBloquesInicio(false);
    vista.hidden = false;
    document.title = "Página no encontrada · Syntia";
    marcarEnlaceActivo(null);

    const seccion = document.createElement("section");
    const titulo = document.createElement("h2");
    titulo.tabIndex = -1;
    titulo.textContent = "Página no encontrada";
    const texto = document.createElement("p");
    texto.textContent =
      "La dirección que has abierto no corresponde a ninguna vista de Syntia.";
    const enlace = document.createElement("a");
    enlace.className = "boton boton--principal";
    enlace.href = obtenerSesion() ? "#/inicio" : "./index.html";
    enlace.textContent = "Volver al inicio";
    seccion.append(titulo, texto, enlace);
    vista.replaceChildren(seccion);
    titulo.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };

  const resolverRuta = async (conFoco) => {
    const ruta = window.location.hash;
    if (!ruta || ruta === "#/") {
      mostrarInicio(conFoco);
      return;
    }

    const definicion = rutas[ruta];
    controlador?.abort();
    controlador = new AbortController();
    const miToken = ++token;

    if (!definicion) {
      mostrar404();
      return;
    }
    if (definicion.acceso === "privada" && !obtenerSesion()) {
      window.location.href = "./login.html";
      return;
    }

    mostrarBloquesInicio(false);
    vista.hidden = false;
    vista.replaceChildren();
    document.title = definicion.titulo;
    marcarEnlaceActivo(definicion.seccion);

    await definicion.montar(vista, { signal: controlador.signal });
    if (miToken !== token || controlador.signal.aborted) return;
    if (conFoco) enfocarVista();
  };

  window.addEventListener("hashchange", () => resolverRuta(true));
  document.addEventListener(EVENTO_SESION, () => {
    const ruta = window.location.hash;
    if (rutas[ruta]?.acceso === "privada" && !obtenerSesion()) {
      controlador?.abort();
      window.location.href = "./login.html";
    }
  });

  resolverRuta(false);
};
