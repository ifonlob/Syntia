import { mostrarAviso } from "./aviso.js";
import { crearComprobandoId, obtenerTodos } from "./almacen.js";
import { crearEstadoCarga } from "./estado-carga.js";
import { obtenerSesion } from "./sesion.js";
import {
  ErrorPeticion,
  MENSAJE_COMPROBAR_ENVIO,
  mensajeError,
} from "./peticiones.js";
import { cargarListadoDeSintomas, enfocarEstadoDeFormulario } from "./ui.js";
import {
  normalizarNombreSintoma,
  validarCategoriaSintoma,
  validarNombreSintoma,
} from "./validacion.js";

export const montarSintomas = async (contenedor, { signal } = {}) => {
  if (!contenedor || signal?.aborted) return;

  const usuarioId = obtenerSesion()?.id;
  if (!usuarioId) return;
  const [entradas, definiciones, apariciones] = await Promise.all([
    obtenerTodos("entradasDiarias", { usuarioId }, { signal }),
    obtenerTodos("definicionesSintomas", undefined, { signal }),
    obtenerTodos("aparicionesSintomas", undefined, { signal }),
  ]);
  if (signal?.aborted || obtenerSesion()?.id !== usuarioId) return;
  const entradasDiarias = entradas.filter(
    (entrada) => String(entrada.usuarioId ?? "") === usuarioId
  );
  const propias = new Set(entradasDiarias.map((entrada) => String(entrada.id)));
  const aparicionesSintomas = apariciones.filter((dato) =>
    propias.has(String(dato.entradaId ?? ""))
  );
  let sintomas = definiciones;
  let categorias = [];
  let guardando = false;
  let sintomaPendiente = null;
  let verificarSintoma = false;

  const formulario = document.createElement("form");
  formulario.classList.add("formulario-sintomas");
  formulario.noValidate = true;
  formulario.method = "post";
  formulario.innerHTML = `
    <fieldset class="formulario-sintomas__grupo">
      <legend class="formulario-sintomas__leyenda">Nuevo síntoma</legend>
      <div class="campo-sintomas">
        <label for="sintoma-categoria">Categoría</label>
        <select id="sintoma-categoria" required
          aria-invalid="false" aria-describedby="error-sintoma-categoria"></select>
        <p id="error-sintoma-categoria" class="campo-sintomas__error"></p>
      </div>
      <div class="campo-sintomas">
        <label for="sintoma-nombre">Nombre</label>
        <input id="sintoma-nombre" type="text" required
          aria-invalid="false" aria-describedby="error-sintoma-nombre">
        <p id="error-sintoma-nombre" class="campo-sintomas__error"></p>
      </div>
      <div class="campo-sintomas campo-sintomas--ancho">
        <label for="sintoma-descripcion">Descripción (opcional)</label>
        <textarea id="sintoma-descripcion" rows="3"></textarea>
      </div>
    </fieldset>
    <button class="boton boton--principal formulario-sintomas__enviar" type="submit">
      Guardar síntoma
    </button>
    <p class="formulario-sintomas__estado" aria-live="polite" aria-atomic="true"></p>
  `;

  const grupo = formulario.querySelector("fieldset");
  const campoNombre = formulario.querySelector("#sintoma-nombre");
  const campoCategoria = formulario.querySelector("#sintoma-categoria");
  const campoDescripcion = formulario.querySelector("#sintoma-descripcion");
  const boton = formulario.querySelector("button");
  const estado = formulario.querySelector(".formulario-sintomas__estado");
  const cargaSintoma = crearEstadoCarga(estado, grupo, { signal });
  const campos = [campoNombre, campoCategoria];
  const camposTocados = new Set();
  const titulo = document.createElement("h1");
  titulo.classList.add("seccion-introduccion__titulo");
  titulo.textContent = "Catálogo de síntomas";
  const listado = document.createElement("div");
  listado.classList.add("catalogo-sintomas");
  contenedor.replaceChildren(titulo, formulario, listado);

  const obtenerError = (campo) =>
    campo === campoNombre
      ? validarNombreSintoma(
          campo.value,
          sintomas.filter(
            (sintoma) =>
              !sintomaPendiente ||
              String(sintoma.id) !== String(sintomaPendiente.id)
          )
        )
      : validarCategoriaSintoma(campo.value, categorias);

  const mostrarError = (campo, mensaje) => {
    formulario.querySelector(`#error-${campo.id}`).textContent = mensaje ?? "";
    campo.setAttribute("aria-invalid", String(Boolean(mensaje)));
  };

  const actualizarBoton = () => {
    boton.disabled =
      guardando || (!verificarSintoma && campos.some(obtenerError));
  };

  const actualizarCatalogo = () => {
    const seleccion = campoCategoria.value;
    categorias = [...new Set(sintomas.map((sintoma) => sintoma.categoria))];
    campoCategoria.replaceChildren(
      new Option(
        categorias.length
          ? "Selecciona una categoría"
          : "No hay categorías disponibles",
        ""
      ),
      ...categorias.map((categoria) => new Option(categoria, categoria))
    );
    if (categorias.includes(seleccion)) campoCategoria.value = seleccion;
    campoCategoria.disabled = categorias.length === 0;
    cargarListadoDeSintomas(
      listado,
      entradasDiarias,
      sintomas,
      aparicionesSintomas
    );
  };

  formulario.addEventListener(
    "focusout",
    ({ target }) => {
      if (!campos.includes(target) || guardando) return;
      camposTocados.add(target);
      mostrarError(target, obtenerError(target));
    },
    { signal }
  );

  formulario.addEventListener(
    "input",
    ({ target }) => {
      if (!verificarSintoma) estado.textContent = "";
      if (camposTocados.has(target)) mostrarError(target, obtenerError(target));
      actualizarBoton();
    },
    { signal }
  );

  formulario.addEventListener(
    "submit",
    async (evento) => {
      evento.preventDefault();
      if (guardando || signal?.aborted) return;

      campos.forEach((campo) => {
        camposTocados.add(campo);
        mostrarError(campo, obtenerError(campo));
      });
      let campoInvalido = verificarSintoma ? null : campos.find(obtenerError);
      if (campoInvalido) {
        campoInvalido.focus();
        return;
      }

      guardando = true;
      const terminarCarga = cargaSintoma.iniciar("Guardando el síntoma…");
      enfocarEstadoDeFormulario(formulario, estado);
      grupo.disabled = true;
      actualizarBoton();

      try {
        if (!verificarSintoma) {
          // El catálogo puede haber cambiado desde que se abrió esta pantalla.
          sintomas = await obtenerTodos("definicionesSintomas", undefined, {
            signal,
          });
          if (signal?.aborted) return;
          actualizarCatalogo();
          campoInvalido = campos.find(obtenerError);
          if (campoInvalido) {
            const error = obtenerError(campoInvalido);
            mostrarError(campoInvalido, error);
            mostrarAviso(
              estado,
              "error",
              document.activeElement === estado ? "" : error
            );
            return;
          }
        }

        sintomaPendiente ??= {
          id: `sintoma-${crypto.randomUUID()}`,
          nombre: normalizarNombreSintoma(campoNombre.value),
          categoria: campoCategoria.value,
          descripcion: campoDescripcion.value.trim(),
          activo: true,
          creadoEn: new Date().toISOString(),
          actualizadoEn: new Date().toISOString(),
        };
        const nuevo = await crearComprobandoId(
          "definicionesSintomas",
          sintomaPendiente,
          verificarSintoma,
          async () => {
            sintomas = await obtenerTodos("definicionesSintomas", undefined, {
              signal,
            });
            const motivo = validarNombreSintoma(
              sintomaPendiente.nombre,
              sintomas
            );
            if (motivo) {
              throw new ErrorPeticion(motivo, { codigo: "conflicto" });
            }
          }
        );
        if (signal?.aborted) return;
        sintomaPendiente = null;
        verificarSintoma = false;
        if (
          !sintomas.some((sintoma) => String(sintoma.id) === String(nuevo.id))
        ) {
          sintomas.push(nuevo);
        }
        formulario.reset();
        camposTocados.clear();
        campos.forEach((campo) => mostrarError(campo, null));
        actualizarCatalogo();
        mostrarAviso(estado, "success", "Síntoma guardado correctamente.");
      } catch (error) {
        if (signal?.aborted) return;
        verificarSintoma = Boolean(error.resultadoIncierto);
        if (!verificarSintoma) sintomaPendiente = null;
        console.error("No se pudo guardar el síntoma:", error);
        mostrarAviso(
          estado,
          verificarSintoma ? "warning" : "error",
          verificarSintoma
            ? MENSAJE_COMPROBAR_ENVIO
            : mensajeError(
                error,
                "No se ha podido guardar el síntoma. Inténtalo de nuevo."
              )
        );
      } finally {
        terminarCarga();
        guardando = false;
        if (!signal?.aborted) {
          grupo.disabled = verificarSintoma;
          actualizarBoton();
          if (document.activeElement === estado) campoInvalido?.focus();
        }
      }
    },
    { signal }
  );

  actualizarCatalogo();
  actualizarBoton();
};
