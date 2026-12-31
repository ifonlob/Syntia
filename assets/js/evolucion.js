import { mostrarAviso } from "./aviso.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { crearEstadoVacio } from "./estado-vacio.js";
import {
  obtenerAparicionesPorEntradas,
  obtenerEntradasPorPeriodo,
} from "./almacen.js";
import { prepararGraficaEvolucion } from "./evolucion-grafica.js";
import { mensajeError } from "./peticiones.js";
import { calcularIndicadoresSemanales } from "./evolucion-indicadores.js";
import { EVENTO_SESION, obtenerSesion } from "./sesion.js";

// Date trabaja aquí con el calendario local. Cada salto usa días, no horas.
export const obtenerDiasSemana = (referencia, desplazamiento = 0) => {
  const lunes = new Date(referencia);
  lunes.setHours(12, 0, 0, 0);
  const diasDesdeLunes = (lunes.getDay() + 6) % 7;
  lunes.setDate(lunes.getDate() - diasDesdeLunes + desplazamiento * 7);

  return Array.from({ length: 7 }, (_, indice) => {
    const dia = new Date(lunes);
    dia.setDate(lunes.getDate() + indice);
    return dia;
  });
};

const formatoRango = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const formatoDia = new Intl.DateTimeFormat("es-ES", { weekday: "short" });
const formatoFechaCompleta = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "full",
});
const formatoFechaTabla = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const formatoValor = new Intl.NumberFormat("es-ES", {
  maximumFractionDigits: 2,
});
const estadosDia = {
  futuro: "Día futuro",
  "sin-entrada": "Sin entrada",
  duplicados: "Registros duplicados",
};

const tarjetasResumen = [
  {
    clave: "intensidad",
    nombre: "Intensidad media de síntomas",
    unidad: "/ 10",
    icono: "pulso",
  },
  { clave: "estres", nombre: "Estrés medio", unidad: "/ 10", icono: "ondas" },
  { clave: "energia", nombre: "Energía media", unidad: "/ 10", icono: "rayo" },
  { clave: "sueno", nombre: "Sueño medio", unidad: "h", icono: "cama" },
];

export const formatearRangoSemana = (dias) =>
  formatoRango.formatRange(dias[0], dias[6]);

const claveFechaLocal = (fecha) => {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
};

const prepararResumen = (panel) => {
  const recuento = panel.querySelector(".evolucion__recuento");
  const aviso = panel.querySelector(".evolucion__aviso-duplicados");
  const mensaje = aviso.querySelector("span");
  const tarjetas = tarjetasResumen.map(({ clave, unidad }) => {
    const tarjeta = panel.querySelector(`[data-indicador="${clave}"]`);
    return {
      clave,
      unidad,
      valorVisible: tarjeta.querySelector(".evolucion__media"),
      diasVisibles: tarjeta.querySelector(".evolucion__contribuyentes"),
    };
  });

  return {
    mostrar: ({ diasRegistrados, diasConDuplicados, medias }, diasSemana) => {
      recuento.textContent = diasRegistrados
        ? `${diasRegistrados} de ${diasSemana} días registrados`
        : "";
      aviso.hidden = diasConDuplicados === 0;
      mensaje.textContent = aviso.hidden
        ? ""
        : diasConDuplicados === 1
          ? "Hay registros duplicados en 1 día. Ese día cuenta como registrado, pero sus valores no se incluyen en las medias."
          : `Hay registros duplicados en ${diasConDuplicados} días. Esos días cuentan como registrados, pero sus valores no se incluyen en las medias.`;

      for (const { clave, unidad, valorVisible, diasVisibles } of tarjetas) {
        const { valor, diasContribuyentes } = medias[clave];
        valorVisible.dataset.sinValor = String(valor === null);
        valorVisible.textContent =
          valor === null
            ? "Sin valores válidos"
            : `${formatoValor.format(valor)} ${unidad}`;
        diasVisibles.textContent =
          diasContribuyentes === 1
            ? "1 día contribuyente"
            : `${diasContribuyentes} días contribuyentes`;
      }
    },
    limpiar: () => {
      recuento.textContent = "";
      aviso.hidden = true;
      mensaje.textContent = "";
      for (const { valorVisible, diasVisibles } of tarjetas) {
        valorVisible.dataset.sinValor = "true";
        valorVisible.textContent = "";
        diasVisibles.textContent = "";
      }
    },
  };
};

const mostrarDetalleDiario = (tabla, fechas, modelo) => {
  const crearCelda = (texto) => {
    const celda = document.createElement("td");
    celda.textContent = texto;
    return celda;
  };
  const crearNota = (texto) => {
    const nota = document.createElement("span");
    nota.classList.add("evolucion__nota-dato");
    nota.textContent = texto;
    return nota;
  };
  const textoIndicador = ({ valor, estado }) => {
    if (valor !== null) return formatoValor.format(valor);
    if (estado === "invalido") return "Valor inválido";
    if (estado === "ausente") return "Sin dato";
    return "—";
  };

  tabla.tBodies[0].replaceChildren(
    ...modelo.dias.map((dia, indice) => {
      const fila = document.createElement("tr");
      const encabezado = document.createElement("th");
      encabezado.scope = "row";
      const fecha = document.createElement("time");
      fecha.dateTime = dia.fecha;
      fecha.textContent = formatoFechaTabla.format(fechas[indice]);
      encabezado.append(fecha);
      if (estadosDia[dia.estado]) {
        encabezado.append(crearNota(estadosDia[dia.estado]));
      }

      const { intensidad, estres, energia, sueno } = dia.indicadores;
      const celdaIntensidad = crearCelda(textoIndicador(intensidad));
      if (dia.sintomasRegistrados === 0) {
        celdaIntensidad.append(crearNota("Sin síntomas registrados"));
      } else if (
        dia.estado === "entrada-unica" &&
        dia.intensidadesInvalidas > 0
      ) {
        celdaIntensidad.append(
          crearNota(
            intensidad.valor === null
              ? "Ninguna intensidad válida"
              : `Media calculada con ${dia.intensidadesValidas} de ${dia.sintomasRegistrados} intensidades`
          )
        );
      }

      fila.append(
        encabezado,
        crearCelda(dia.sintomasRegistrados ?? "—"),
        celdaIntensidad,
        ...[estres, energia, sueno].map((indicador) =>
          crearCelda(textoIndicador(indicador))
        )
      );
      return fila;
    })
  );
};

export const montarEvolucion = (contenedor, { signal: signalExterna } = {}) => {
  if (!contenedor || signalExterna?.aborted) return;
  const signal = signalExterna ?? new AbortController().signal;
  const panel = document.createElement("div");
  panel.classList.add("evolucion");
  panel.innerHTML = `
    <header class="seccion-introduccion__cabecera">
      <span class="seccion-introduccion__icono seccion-introduccion__icono--calendario"
        aria-hidden="true"></span>
      <h1 class="seccion-introduccion__titulo">Evolución</h1>
      <p class="seccion-introduccion__subtitulo">Consulta tu bienestar semana a semana.</p>
    </header>
    <section class="evolucion__semana" aria-labelledby="evolucion-rango">
      <div class="evolucion__cabecera-semana">
        <div class="evolucion__periodo" aria-live="polite" aria-atomic="true">
          <h2 class="evolucion__rango" id="evolucion-rango"></h2>
          <p class="evolucion__referencia"></p>
        </div>
        <nav class="evolucion__controles" aria-label="Navegación semanal">
          <button type="button" class="boton" aria-label="Anterior: semana anterior">Anterior</button>
          <button type="button" class="boton" aria-label="Siguiente: semana siguiente">Siguiente</button>
        </nav>
      </div>
      <ol class="evolucion__dias" role="list" aria-label="Días de la semana"></ol>
    </section>
    <section class="evolucion__resumen" aria-labelledby="evolucion-resumen-titulo">
      <h2 class="evolucion__rango" id="evolucion-resumen-titulo">Resumen semanal</h2>
      <div class="evolucion__cobertura" aria-live="polite">
        <p class="evolucion__recuento"></p>
        <p class="evolucion__aviso-duplicados" hidden><span></span></p>
      </div>
      <p class="evolucion__estado-datos" aria-live="polite" aria-atomic="true"></p>
      <button class="boton evolucion__reintentar-datos" type="button" hidden>Volver a cargar los datos</button>
      <ul class="evolucion__tarjetas" role="list">
        ${tarjetasResumen
          .map(
            ({ clave, nombre, icono }) => `
          <li class="evolucion__tarjeta" data-indicador="${clave}">
            <h3 class="evolucion__nombre-indicador">
              <span class="evolucion__icono-indicador" data-icono="${icono}" aria-hidden="true"></span>
              ${nombre}
            </h3>
            <p class="evolucion__media"></p>
            <p class="evolucion__contribuyentes"></p>
          </li>
        `
          )
          .join("")}
      </ul>
    </section>
    <section class="evolucion__grafica" aria-labelledby="evolucion-grafica-titulo">
      <h2 class="evolucion__rango" id="evolucion-grafica-titulo">Gráfica semanal</h2>
      <p class="evolucion__ayuda-grafica" id="evolucion-escalas">
        Lee las puntuaciones en el eje izquierdo y las horas de sueño en el derecho.
      </p>
      <fieldset class="evolucion__leyenda">
        <legend>Indicadores visibles</legend>
      </fieldset>
      <div class="evolucion__visualizacion" hidden>
        <div class="evolucion__trazado">
          <canvas role="img" aria-labelledby="evolucion-grafica-titulo evolucion-rango"
            aria-describedby="evolucion-escalas">
            Consulta los valores en la tabla de detalle diario.
          </canvas>
        </div>
        <p class="evolucion__lectura-puntero" hidden></p>
      </div>
      <p class="evolucion__estado-grafica" aria-live="polite" aria-atomic="true"></p>
      <button class="boton evolucion__reintentar" type="button" hidden>Volver a cargar la gráfica</button>
    </section>
    <section class="evolucion__detalle" aria-labelledby="evolucion-tabla-titulo">
      <div class="evolucion__cabecera-semana">
        <h2 class="evolucion__rango" id="evolucion-tabla-titulo">Detalle diario</h2>
      </div>
      <p class="evolucion__ayuda-tabla" id="evolucion-ayuda-tabla" hidden>
        Desplaza la tabla horizontalmente para ver todos los indicadores.
      </p>
      <div class="evolucion__desplazamiento">
        <table class="evolucion__tabla" aria-labelledby="evolucion-tabla-titulo evolucion-rango">
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Síntomas registrados</th>
              <th scope="col">Intensidad media (0–10)</th>
              <th scope="col">Estrés (1–10)</th>
              <th scope="col">Energía (1–10)</th>
              <th scope="col">Sueño (h)</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>
    </section>
  `;
  contenedor.replaceChildren(panel);

  const hoy = new Date();
  const hoyLocal = claveFechaLocal(hoy);
  const semana = panel.querySelector(".evolucion__semana");
  const rango = panel.querySelector(".evolucion__rango");
  const referencia = panel.querySelector(".evolucion__referencia");
  const listaDias = panel.querySelector(".evolucion__dias");
  const tabla = panel.querySelector(".evolucion__tabla");
  const contenedorTabla = panel.querySelector(".evolucion__desplazamiento");
  const ayudaTabla = panel.querySelector(".evolucion__ayuda-tabla");
  const mostrarResumen = prepararResumen(panel);
  const estadoDatos = panel.querySelector(".evolucion__estado-datos");
  const enlaceRegistro = document.createElement("a");
  enlaceRegistro.href = "#/nuevo-registro";
  enlaceRegistro.className = "enlace-texto";
  enlaceRegistro.textContent = "Ir a Nuevo registro";
  const semanaVacia = crearEstadoVacio(
    "Puedes registrar un día desde el formulario.",
    {
      accion: enlaceRegistro,
    }
  );
  semanaVacia.hidden = true;
  estadoDatos.after(semanaVacia);
  const cargaSemana = crearEstadoCarga(estadoDatos, contenedorTabla, {
    signal,
  });
  const reintentarDatos = panel.querySelector(".evolucion__reintentar-datos");
  const [anterior, siguiente] = panel.querySelectorAll(
    ".evolucion__controles button"
  );
  const grafica = prepararGraficaEvolucion(
    panel.querySelector(".evolucion__grafica"),
    { signal, formatoValor, formatoFechaCompleta }
  );
  let desplazamiento = 0;

  const actualizarDesplazamiento = () => {
    const necesitaDesplazamiento =
      contenedorTabla.scrollWidth > contenedorTabla.clientWidth;
    ayudaTabla.hidden = !necesitaDesplazamiento;
    if (necesitaDesplazamiento) {
      contenedorTabla.tabIndex = 0;
      contenedorTabla.setAttribute("role", "region");
      contenedorTabla.setAttribute(
        "aria-label",
        "Desplazamiento horizontal de la tabla"
      );
      contenedorTabla.setAttribute("aria-describedby", ayudaTabla.id);
    } else {
      contenedorTabla.removeAttribute("tabindex");
      contenedorTabla.removeAttribute("role");
      contenedorTabla.removeAttribute("aria-label");
      contenedorTabla.removeAttribute("aria-describedby");
    }
  };

  let intento = 0;
  let controladorCarga;

  const mostrarCabeceraSemana = (dias) => {
    const actual = desplazamiento === 0;
    semana.toggleAttribute("data-actual", actual);
    rango.textContent = formatearRangoSemana(dias);
    referencia.textContent = actual
      ? "Semana actual"
      : desplazamiento === -1
        ? "Hace 1 semana"
        : `Hace ${-desplazamiento} semanas`;

    listaDias.replaceChildren(
      ...dias.map((dia) => {
        const elemento = document.createElement("li");
        const tiempo = document.createElement("time");
        const nombre = document.createElement("span");
        const numero = document.createElement("span");
        tiempo.dateTime = claveFechaLocal(dia);
        const fechaCompleta = document.createElement("span");
        fechaCompleta.className = "utilidad-oculta";
        fechaCompleta.textContent = formatoFechaCompleta.format(dia);
        if (tiempo.dateTime === hoyLocal) {
          tiempo.setAttribute("aria-current", "date");
        }
        nombre.classList.add("evolucion__nombre-dia");
        nombre.setAttribute("aria-hidden", "true");
        nombre.textContent = formatoDia.format(dia);
        numero.classList.add("evolucion__numero-dia");
        numero.setAttribute("aria-hidden", "true");
        numero.textContent = String(dia.getDate());
        tiempo.append(fechaCompleta, nombre, numero);
        elemento.append(tiempo);
        return elemento;
      })
    );
    if (actual && document.activeElement === siguiente) anterior.focus();
    siguiente.disabled = actual;
  };

  const mostrarModelo = (modelo, dias) => {
    mostrarResumen.mostrar(modelo.resumen, dias.length);
    mostrarDetalleDiario(tabla, dias, modelo);
    if (modelo.resumen.diasRegistrados) grafica.actualizar(modelo, dias);
    else grafica.bloquear("No hay registros en esta semana.");
    contenedorTabla.scrollLeft = 0;
    actualizarDesplazamiento();
  };

  const limpiarDatosVisibles = () => {
    if (semanaVacia.contains(document.activeElement)) anterior.focus();
    semanaVacia.hidden = true;
    mostrarResumen.limpiar();
    tabla.tBodies[0].replaceChildren();
  };

  const esIntentoValido = (miIntento, usuarioId) =>
    !signal.aborted &&
    panel.isConnected &&
    miIntento === intento &&
    obtenerSesion()?.id === usuarioId;

  const cargarSemana = async () => {
    controladorCarga?.abort();
    controladorCarga = new AbortController();
    const miIntento = ++intento;
    const dias = obtenerDiasSemana(hoy, desplazamiento);
    mostrarCabeceraSemana(dias);
    const usuarioId = obtenerSesion()?.id ?? null;

    if (!usuarioId) {
      cargaSemana.limpiar();
      limpiarDatosVisibles();
      mostrarAviso(
        estadoDatos,
        "warning",
        "Inicia sesión para consultar tu evolución."
      );
      reintentarDatos.hidden = true;
      grafica.bloquear("Inicia sesión para consultar tu evolución.");
      return;
    }

    limpiarDatosVisibles();
    const terminarCarga = cargaSemana.iniciar("Cargando tus registros…");
    reintentarDatos.hidden = true;
    grafica.bloquear("Cargando tus registros…");

    try {
      const desde = claveFechaLocal(dias[0]);
      const hasta = claveFechaLocal(dias[6]);
      const entradas = await obtenerEntradasPorPeriodo(
        usuarioId,
        desde,
        hasta,
        {
          signal: controladorCarga.signal,
        }
      );
      if (!esIntentoValido(miIntento, usuarioId)) return;
      const apariciones = await obtenerAparicionesPorEntradas(entradas, {
        signal: controladorCarga.signal,
      });
      if (!esIntentoValido(miIntento, usuarioId)) return;
      const modelo = calcularIndicadoresSemanales({
        entradas,
        apariciones,
        fechas: dias.map(claveFechaLocal),
        hoy: hoyLocal,
      });
      semanaVacia.hidden = modelo.resumen.diasRegistrados !== 0;
      mostrarAviso(
        estadoDatos,
        "info",
        semanaVacia.hidden ? "" : "No hay registros en esta semana."
      );
      mostrarModelo(modelo, dias);
    } catch (error) {
      if (!esIntentoValido(miIntento, usuarioId)) return;
      console.error("No se pudieron cargar los registros de evolución:", error);
      limpiarDatosVisibles();
      mostrarAviso(
        estadoDatos,
        "error",
        `${mensajeError(
          error,
          "No se pudieron cargar tus registros. Vuelve a intentarlo."
        )} Tus datos no se han modificado.`
      );
      reintentarDatos.hidden = false;
      grafica.bloquear("No se pudieron cargar tus registros.");
    } finally {
      terminarCarga();
    }
  };

  const cambiarSemana = (paso) => {
    if (desplazamiento + paso > 0) return;
    desplazamiento += paso;
    cargarSemana();
  };

  anterior.addEventListener("click", () => cambiarSemana(-1), { signal });
  siguiente.addEventListener("click", () => cambiarSemana(1), { signal });
  reintentarDatos.addEventListener(
    "click",
    () => {
      anterior.focus();
      cargarSemana();
    },
    { signal }
  );
  document.addEventListener(EVENTO_SESION, cargarSemana, { signal });
  cargarSemana();
  const observador = new ResizeObserver(() => {
    actualizarDesplazamiento();
  });
  observador.observe(contenedorTabla);
  signal.addEventListener(
    "abort",
    () => {
      controladorCarga?.abort();
      observador.disconnect();
    },
    { once: true }
  );
};
