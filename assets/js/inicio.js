import { obtenerAparicionesPorEntradas, obtenerTodos } from "./almacen.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { obtenerSesion } from "./sesion.js";
import { mensajeError } from "./peticiones.js";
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
  const recientes = document.querySelector(".actividad-reciente ul");
  const total = document.querySelector(".actividad-semanal__total");
  const metricas = document.querySelectorAll(".metricas-ultimo__valor");
  const cargaResumen = crearEstadoCarga(
    estado,
    [document.querySelector(".metricas-ultimo"), sintomas, recientes, total],
    { signal }
  );
  const limpiar = () => {
    estado.textContent = "";
    sintomas.replaceChildren();
    recientes.replaceChildren();
    metricas.forEach((valor) => valor.replaceChildren("—"));
    mostrarSemana([]);
    total.textContent = "";
  };
  signal.addEventListener("abort", limpiar, { once: true });

  const vigente = () => !signal.aborted && obtenerSesion()?.id === propietario;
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
        (dato) => String(dato.usuarioId) === propietario
      );
      const ultima = entradas[0];
      const apariciones = ultima
        ? await obtenerAparicionesPorEntradas([ultima], { signal })
        : [];
      if (!vigente()) return;
      mostrarSemana(entradas);
      if (!ultima) {
        estado.textContent = "Aún no tienes registros.";
        recientes.append(
          elemento("li", "estado-vacio", "Todavía no hay registros.")
        );
      } else {
        const fecha = elemento("time", "", ultima.fecha);
        fecha.dateTime = ultima.fecha;
        estado.replaceChildren(fecha);
        metricas[0].textContent = `${ultima.horasSueno} h`;
        [ultima.nivelEnergia, ultima.nivelEstres].forEach((nivel, i) => {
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
            `${entrada.fecha} · Sueño: ${entrada.horasSueno} h`
          )
        );
      });
      if (!apariciones.length)
        sintomas.append(
          elemento("li", "estado-vacio", "Sin síntomas registrados.")
        );
      apariciones.forEach((dato) => {
        sintomas.append(
          elemento(
            "li",
            "tarjeta-sintomas__elemento",
            `${dato.nombreRegistrado} · ${dato.intensidad}/10`
          )
        );
      });
    } catch (error) {
      if (!vigente()) return;
      console.error("No se pudo cargar el resumen:", error);
      limpiar();
      estado.textContent = mensajeError(
        error,
        "No se pudo cargar el resumen. Vuelve a intentarlo."
      );
      const boton = elemento("button", "enlace-texto", "Reintentar");
      boton.addEventListener(
        "click",
        () => {
          const titulo = estado.closest(".tarjeta-entrada").querySelector("h2");
          titulo.tabIndex = -1;
          titulo.focus();
          cargar();
        },
        { once: true, signal }
      );
      total.append(boton);
    } finally {
      terminarCarga();
    }
  };
  cargar();
};
