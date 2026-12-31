import { mostrarAviso } from "./aviso.js";
import { obtenerAparicionesPorEntradas, obtenerTodos } from "./almacen.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { crearEstadoVacio } from "./estado-vacio.js";
import { obtenerSesion } from "./sesion.js";
import { mensajeError } from "./peticiones.js";
import { mostrarMedida } from "./ui.js";
import { obtenerFechaHoy } from "./validacion.js";

const elemento = (etiqueta, clase, texto) => {
  const nodo = document.createElement(etiqueta);
  nodo.className = clase;
  nodo.textContent = texto;
  return nodo;
};

const mostrarSemana = (entradas) => {
  const fechas = new Set(entradas.map((entrada) => entrada.fecha));
  const hoy = new Date();
  let total = 0;
  document.querySelectorAll(".actividad-semanal__dia").forEach((fila, i) => {
    const dia = new Date(hoy);
    dia.setDate(hoy.getDate() - 6 + i);
    const registrado = fechas.has(dia.toLocaleDateString("sv-SE"));
    if (registrado) total++;
    fila.querySelector(".actividad-semanal__etiqueta").textContent = "DLMXJVS"[
      dia.getDay()
    ];
    const barra = fila.querySelector(".actividad-semanal__barra");
    barra.classList.toggle("actividad-semanal__barra--registrada", registrado);
    barra.classList.toggle("actividad-semanal__barra--vacia", !registrado);
    const etiqueta = fila.querySelector(".actividad-semanal__etiqueta");
    etiqueta.setAttribute("aria-hidden", "true");
    let detalle = fila.querySelector(".utilidad-oculta");
    if (!detalle) {
      detalle = elemento("span", "utilidad-oculta", "");
      fila.append(detalle);
    }
    detalle.textContent = `${dia.toLocaleDateString("es-ES", { dateStyle: "full" })}: ${registrado ? "con registro" : "sin registro"}`;
  });
  document.querySelector(".actividad-semanal__total").textContent =
    `${total} de 7 días con registro`;
};

export const montarInicio = (signal) => {
  const propietario = obtenerSesion().id;
  const estado = document.querySelector(".tarjeta-entrada__fecha");
  const sintomas = document.querySelector(".tarjeta-sintomas__lista");
  const estadoSintomas = document.querySelector(".tarjeta-sintomas__estado");
  const cargaSintomas = crearEstadoCarga(estadoSintomas, sintomas, { signal });
  const recientes = document.querySelector(".actividad-reciente ul");
  const grafica = document.querySelector(".actividad-semanal__grafica");
  const total = document.querySelector(".actividad-semanal__total");
  const metricas = document.querySelectorAll(".metricas-ultimo__valor");
  const cargaResumen = crearEstadoCarga(
    estado,
    [document.querySelector(".metricas-ultimo"), sintomas, recientes, total],
    { signal }
  );
  const limpiar = () => {
    estado.textContent = "";
    estadoSintomas.textContent = "";
    sintomas.replaceChildren();
    recientes.replaceChildren();
    metricas.forEach((valor) => valor.replaceChildren("—"));
    grafica.classList.add("utilidad-oculta");
    grafica.setAttribute("aria-hidden", "true");
    total.textContent = "";
  };
  signal.addEventListener("abort", limpiar, { once: true });

  const vigente = () => !signal.aborted && obtenerSesion()?.id === propietario;
  const cargarSintomas = async (ultima, reintento = false) => {
    const terminar = reintento
      ? cargaSintomas.iniciar("Consultando los síntomas…")
      : () => {};
    sintomas.replaceChildren();
    try {
      const apariciones = await obtenerAparicionesPorEntradas([ultima], {
        signal,
      });
      if (!vigente()) return;
      if (!apariciones.length) {
        sintomas.append(
          crearEstadoVacio("Sin síntomas registrados.", { etiqueta: "li" })
        );
      }
      apariciones.forEach((dato) => {
        sintomas.append(
          elemento(
            "li",
            "tarjeta-sintomas__elemento",
            `${dato.nombreRegistrado} · ${dato.intensidad}/10`
          )
        );
      });
      if (reintento) {
        mostrarAviso(
          estadoSintomas,
          "info",
          apariciones.length
            ? "Síntomas actualizados."
            : "Sin síntomas registrados."
        );
      }
    } catch {
      if (!vigente()) return;
      mostrarAviso(
        estadoSintomas,
        "error",
        "No se pudieron cargar los síntomas del último registro."
      );
      const destino = elemento("li", "", "");
      sintomas.append(destino);
      ofrecerReintento(destino, document.querySelector("#symptoms-title"), () =>
        cargarSintomas(ultima, true)
      );
    } finally {
      terminar();
    }
  };

  const cargar = async () => {
    limpiar();
    const terminarCarga = cargaResumen.iniciar("Consultando tus registros…");
    try {
      const datos = await obtenerTodos(
        "entradasDiarias",
        {
          usuarioId: propietario,
          fecha_lte: obtenerFechaHoy(),
          _sort: "fecha,id",
          _order: "desc,asc",
        },
        { signal }
      );
      if (!vigente()) return;
      const entradas = datos.filter(
        (dato) => String(dato.usuarioId ?? "") === propietario
      );
      const ultima = entradas[0];
      mostrarSemana(entradas);
      grafica.classList.remove("utilidad-oculta");
      grafica.removeAttribute("aria-hidden");
      if (!ultima) {
        mostrarAviso(estado, "info", "Aún no tienes registros.");
        const enlace = elemento(
          "a",
          "enlace-texto",
          "Crear mi primer registro"
        );
        enlace.href = "#/nuevo-registro";
        recientes.append(
          crearEstadoVacio("Todavía no hay registros.", {
            etiqueta: "li",
            accion: enlace,
          })
        );
      } else {
        const fecha = elemento("time", "", ultima.fecha);
        fecha.dateTime = ultima.fecha;
        estado.replaceChildren(fecha);
        metricas[0].textContent = mostrarMedida(ultima.horasSueno, " h");
        [ultima.nivelEnergia, ultima.nivelEstres].forEach((nivel, i) => {
          if (!Number.isFinite(nivel)) {
            metricas[i + 1].textContent = "Sin dato";
            return;
          }
          const escala = elemento("ol", "escala-puntos", "");
          escala.setAttribute("aria-hidden", "true");
          for (let punto = 1; punto <= 10; punto++) {
            const marca = elemento("li", "escala-puntos__punto", "");
            marca.classList.toggle(
              "escala-puntos__punto--activo",
              punto <= nivel
            );
            escala.append(marca);
          }
          metricas[i + 1].replaceChildren(`${nivel}/10`, escala);
        });
      }
      entradas.slice(0, 3).forEach((entrada) => {
        recientes.append(
          elemento(
            "li",
            "lista-historial__elemento",
            `${entrada.fecha} · Sueño: ${mostrarMedida(entrada.horasSueno, " h", "sin dato")}`
          )
        );
      });
      if (!ultima) {
        sintomas.append(
          elemento(
            "li",
            "",
            "Los síntomas del primer registro aparecerán aquí."
          )
        );
        return;
      }
      await cargarSintomas(ultima);
    } catch (error) {
      if (!vigente()) return;
      console.error("No se pudo cargar el resumen:", error);
      limpiar();
      mostrarAviso(
        estado,
        "error",
        mensajeError(
          error,
          "No se pudo cargar el resumen. Vuelve a intentarlo."
        )
      );
      ofrecerReintento(
        total,
        estado.closest(".tarjeta-entrada").querySelector("h2"),
        cargar
      );
    } finally {
      terminarCarga();
    }
  };
  const ofrecerReintento = (destino, titulo, ejecutar) => {
    const boton = elemento("button", "enlace-texto", "Reintentar");
    boton.type = "button";
    boton.addEventListener(
      "click",
      () => {
        titulo.tabIndex = -1;
        titulo.focus();
        void ejecutar();
      },
      { once: true, signal }
    );
    destino.append(boton);
  };
  cargar();
};
