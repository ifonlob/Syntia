"use strict";

export const hacerAnunciable = (elemento) => {
  elemento.setAttribute("aria-live", "polite");
  elemento.setAttribute("aria-atomic", "true");
};

export const enfocarEstadoDeFormulario = (formulario, estado) => {
  if (!formulario.contains(document.activeElement)) return;
  estado.tabIndex = -1;
  estado.focus();
};

const mostrarDetalles = (
  entradaSeleccionada,
  definicionesSintomas,
  aparicionesSintomas,
  medicamentos,
  tomasMedicacion
) => {
  const modal = document.querySelector("#dialogo-detalles");
  const fechaDetalle = document.querySelector("#fecha-detalle");
  const horasSueno = document.querySelector("#detalle-horas-sueno");
  const nivelEnergia = document.querySelector("#detalle-nivel-energia");
  const nivelEstres = document.querySelector("#detalle-nivel-estres");
  const notaPersonal = document.querySelector("#nota-personal-detalle");
  const contenedorSintomas = document.querySelector("#lista-sintomas-detalle");
  const contenedorMedicacion = document.querySelector(
    "#lista-medicacion-detalle"
  );

  contenedorSintomas.replaceChildren();
  contenedorMedicacion.replaceChildren();

  fechaDetalle.textContent = entradaSeleccionada.fecha;
  fechaDetalle.dateTime = entradaSeleccionada.fecha;

  horasSueno.textContent = `${entradaSeleccionada.horasSueno} horas`;
  nivelEnergia.textContent = `${entradaSeleccionada.nivelEnergia}/10`;
  nivelEstres.textContent = `${entradaSeleccionada.nivelEstres}/10`;

  notaPersonal.textContent =
    entradaSeleccionada.notas || "No se añadió ninguna nota personal.";

  cargarSintomas(
    entradaSeleccionada,
    definicionesSintomas,
    aparicionesSintomas,
    contenedorSintomas
  );

  cargarMedicacion(
    entradaSeleccionada,
    medicamentos,
    tomasMedicacion,
    contenedorMedicacion
  );

  modal.showModal();
};

export const cargarSintomas = (
  entrada,
  definicionesSintomas,
  aparicionesSintomas,
  contenedorSintomas
) => {
  const sintomasEntrada = aparicionesSintomas.filter(
    (aparicion) => aparicion.entradaId === entrada.id
  );

  if (sintomasEntrada.length === 0) {
    const mensaje = document.createElement("li");

    mensaje.textContent = "No se registraron síntomas este día.";

    contenedorSintomas.append(mensaje);
    return;
  }
  sintomasEntrada.forEach((aparicion) => {
    const elemento = document.createElement("li");

    const sintoma = definicionesSintomas.find(
      (definicion) => definicion.id === aparicion.definicionSintomaId
    );

    const nombreSintoma = sintoma ? sintoma.nombre : aparicion.nombreRegistrado;
    elemento.textContent = `${nombreSintoma}
Intensidad: ${aparicion.intensidad}`;

    contenedorSintomas.append(elemento);
  });
};

export const cargarMedicacion = (
  entrada,
  medicamentos,
  tomasMedicacion,
  contenedorMedicacion,
  { usarNombreRegistrado = false } = {}
) => {
  const tomasEntrada = tomasMedicacion.filter(
    (toma) => toma.entradaId === entrada.id
  );

  if (tomasEntrada.length === 0) {
    const mensaje = document.createElement("li");

    mensaje.textContent = "No se registraron tomas este día.";

    contenedorMedicacion.append(mensaje);
    return;
  }

  tomasEntrada.forEach((toma) => {
    const elemento = document.createElement("li");

    const medicamento = medicamentos.find(
      (medicamento) => medicamento.id === toma.medicamentoId
    );

    const nombreMedicamento =
      (usarNombreRegistrado && toma.nombreMedicamentoRegistrado) ||
      medicamento?.nombre ||
      toma.nombreMedicamentoRegistrado ||
      "Medicamento no disponible";

    elemento.textContent = `${nombreMedicamento}
    Dosis: ${toma.dosisTexto}
    Hora: ${toma.hora}
    Estado: ${toma.estado}`;

    if (toma.nota) {
      elemento.textContent += `\n${toma.nota}`;
    }

    contenedorMedicacion.append(elemento);
  });
};

export const cargarHistorial = (
  entradasDiarias,
  [definicionesSintomas, aparicionesSintomas, medicamentos, tomasMedicacion],
  hayFiltros,
  comprobarDetalle
) => {
  const resultados = document.querySelector("#resultados-historial");
  const historialListado = document.createElement("section");
  historialListado.classList.add("historial__listado");
  resultados.replaceChildren(historialListado);

  if (entradasDiarias.length === 0) {
    const mensajeVacio = document.createElement("p");
    mensajeVacio.classList.add("estado-vacio");
    mensajeVacio.textContent = hayFiltros
      ? "No hay registros que coincidan con los criterios elegidos."
      : "Todavía no hay registros diarios.";
    historialListado.append(mensajeVacio);
    return;
  }

  const fechasRepetidas = new Map();
  entradasDiarias.forEach(({ fecha }) => {
    fechasRepetidas.set(fecha, (fechasRepetidas.get(fecha) ?? 0) + 1);
  });
  const posicionesPorFecha = new Map();
  const formatoFecha = new Intl.DateTimeFormat("es-ES", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  entradasDiarias.forEach((entrada) => {
    const tarjeta = document.createElement("article");
    const cabeceraTarjeta = document.createElement("header");
    const fechaTarjeta = document.createElement("time");
    const tituloTarjeta = document.createElement("h2");
    const listaDatos = document.createElement("ul");

    tarjeta.classList.add("tarjeta-entrada");
    tarjeta.dataset.entradaId = entrada.id;
    cabeceraTarjeta.classList.add("tarjeta-entrada__cabecera");
    fechaTarjeta.classList.add("tarjeta-entrada__fecha");
    tituloTarjeta.classList.add("tarjeta-entrada__titulo");
    listaDatos.classList.add("tarjeta-entrada__lista");

    cabeceraTarjeta.append(fechaTarjeta);
    cabeceraTarjeta.append(tituloTarjeta);

    const filaSueno = document.createElement("li");
    const filaEnergia = document.createElement("li");
    const filaEstres = document.createElement("li");

    const filaSuenoImagen = document.createElement("span");
    const filaEnergiaImagen = document.createElement("span");
    const filaEstresImagen = document.createElement("span");

    const tituloSueno = document.createElement("span");
    const tituloEnergia = document.createElement("span");
    const tituloEstres = document.createElement("span");

    const valorSueno = document.createElement("span");
    const valorEnergia = document.createElement("span");
    const valorEstres = document.createElement("span");

    filaSueno.classList.add("tarjeta-entrada__metrica");
    filaEnergia.classList.add("tarjeta-entrada__metrica");
    filaEstres.classList.add("tarjeta-entrada__metrica");

    filaSuenoImagen.classList.add(
      "tarjeta-entrada__icono",
      "tarjeta-entrada__icono--sueno"
    );

    filaEnergiaImagen.classList.add(
      "tarjeta-entrada__icono",
      "tarjeta-entrada__icono--energia"
    );

    filaEstresImagen.classList.add(
      "tarjeta-entrada__icono",
      "tarjeta-entrada__icono--estres"
    );

    tituloSueno.classList.add("tarjeta-entrada__titulo");
    tituloEnergia.classList.add("tarjeta-entrada__titulo");
    tituloEstres.classList.add("tarjeta-entrada__titulo");

    valorSueno.classList.add(
      "tarjeta-entrada__valor",
      "tarjeta-entrada__sueno"
    );
    valorEnergia.classList.add(
      "tarjeta-entrada__valor",
      "tarjeta-entrada__energia"
    );
    valorEstres.classList.add(
      "tarjeta-entrada__valor",
      "tarjeta-entrada__estres"
    );

    fechaTarjeta.textContent = entrada.fecha;
    fechaTarjeta.dateTime = entrada.fecha;

    valorSueno.textContent = `${entrada.horasSueno} h`;
    valorEnergia.textContent = `${entrada.nivelEnergia}/10`;
    valorEstres.textContent = `${entrada.nivelEstres}/10`;

    tituloTarjeta.textContent = "Registro diario";

    tituloSueno.textContent = "Sueño";
    tituloEnergia.textContent = "Energía";
    tituloEstres.textContent = "Estrés";

    filaSueno.append(filaSuenoImagen);
    filaSueno.append(tituloSueno);
    filaSueno.append(valorSueno);

    filaEnergia.append(filaEnergiaImagen);
    filaEnergia.append(tituloEnergia);
    filaEnergia.append(valorEnergia);

    filaEstres.append(filaEstresImagen);
    filaEstres.append(tituloEstres);
    filaEstres.append(valorEstres);

    listaDatos.append(filaSueno);
    listaDatos.append(filaEnergia);
    listaDatos.append(filaEstres);

    const botonDetalles = document.createElement("button");
    const imagenBotonDetalles = document.createElement("span");

    botonDetalles.textContent = "Ver detalles";
    const fechaCompleta = new Date(`${entrada.fecha}T00:00:00Z`);
    const fechaAccesible = Number.isNaN(fechaCompleta.getTime())
      ? entrada.fecha
      : formatoFecha.format(fechaCompleta);
    const posicion = (posicionesPorFecha.get(entrada.fecha) ?? 0) + 1;
    posicionesPorFecha.set(entrada.fecha, posicion);
    const total = fechasRepetidas.get(entrada.fecha);
    botonDetalles.setAttribute(
      "aria-label",
      `Ver detalles del registro del ${fechaAccesible}${total > 1 ? `, ${posicion} de ${total}` : ""}`
    );
    botonDetalles.classList.add("tarjeta-entrada__boton");
    botonDetalles.type = "button";

    imagenBotonDetalles.classList.add("tarjeta-entrada__flecha");

    botonDetalles.append(imagenBotonDetalles);

    tarjeta.append(cabeceraTarjeta);
    tarjeta.append(listaDatos);
    tarjeta.append(botonDetalles);

    historialListado.append(tarjeta);
  });

  let ultimoDetalle = 0;
  historialListado.addEventListener("click", async (evento) => {
    const boton = evento.target.closest(".tarjeta-entrada__boton");

    if (
      !boton ||
      boton.hasAttribute("aria-busy") ||
      !historialListado.isConnected
    ) {
      return;
    }

    const tarjeta = boton.closest(".tarjeta-entrada");
    const entradaId = tarjeta.dataset.entradaId;

    const entradaSeleccionada = entradasDiarias.find(
      (entrada) => String(entrada.id) === entradaId
    );
    if (!entradaSeleccionada) return;

    const detalle = ++ultimoDetalle;
    boton.setAttribute("aria-busy", "true");
    const disponible = await comprobarDetalle(entradaSeleccionada, boton);
    boton.removeAttribute("aria-busy");
    if (
      !disponible ||
      detalle !== ultimoDetalle ||
      !historialListado.isConnected
    ) {
      return;
    }

    if (document.activeElement !== boton) boton.focus({ preventScroll: true });
    mostrarDetalles(
      entradaSeleccionada,
      definicionesSintomas,
      aparicionesSintomas,
      medicamentos,
      tomasMedicacion
    );
  });
};

export const mostrarDatosPerfil = (usuario) => {
  const contenedorPrincipal = document.querySelector(".contenido-seccion");

  if (!contenedorPrincipal || !usuario) return;

  const tarjeta = document.createElement("article");
  const tituloTarjeta = document.createElement("h2");
  const listaDatos = document.createElement("ul");

  tarjeta.classList.add("tarjeta-perfil");
  tituloTarjeta.classList.add("tarjeta-perfil__titulo");
  listaDatos.classList.add("tarjeta-perfil__lista");

  tituloTarjeta.textContent = "Información personal";

  const formatearFecha = (fecha) => {
    if (!fecha) return "No disponible";

    const fechaFormateada = new Date(
      fecha.length === 10 ? `${fecha}T00:00:00` : fecha
    );

    if (Number.isNaN(fechaFormateada.getTime())) {
      return "No disponible";
    }

    return new Intl.DateTimeFormat("es-ES").format(fechaFormateada);
  };

  const datosUsuario = [
    {
      etiqueta: "Nombre de usuario",
      valor: usuario.nombreUsuario,
    },
    {
      etiqueta: "Correo electrónico",
      valor: usuario.email,
    },
    {
      etiqueta: "Fecha de nacimiento",
      valor: formatearFecha(usuario.fechaNacimiento),
    },
    {
      etiqueta: "Cuenta creada",
      valor: formatearFecha(usuario.creadoEn),
    },
  ];

  datosUsuario.forEach((dato) => {
    const fila = document.createElement("li");
    const etiqueta = document.createElement("span");
    const valor = document.createElement("span");

    fila.classList.add("tarjeta-perfil__dato");
    etiqueta.classList.add("tarjeta-perfil__etiqueta");
    valor.classList.add("tarjeta-perfil__valor");

    etiqueta.textContent = dato.etiqueta;
    valor.textContent = dato.valor || "No disponible";

    fila.append(etiqueta);
    fila.append(valor);

    listaDatos.append(fila);
  });

  const acciones = document.createElement("div");
  const enlaceEditar = document.createElement("a");
  const botonEliminar = document.createElement("button");

  acciones.classList.add("tarjeta-perfil__acciones");

  enlaceEditar.href = "#/registro?editar=1";
  enlaceEditar.classList.add("boton", "boton--principal");

  enlaceEditar.textContent = "Editar perfil";

  botonEliminar.type = "button";
  botonEliminar.classList.add("boton", "tarjeta-perfil__boton--eliminar");

  botonEliminar.dataset.accion = "eliminar-cuenta";
  botonEliminar.textContent = "Eliminar cuenta";

  acciones.append(enlaceEditar);
  acciones.append(botonEliminar);

  const estadoPerfil = document.createElement("p");

  estadoPerfil.classList.add("tarjeta-perfil__estado");
  hacerAnunciable(estadoPerfil);

  tarjeta.append(tituloTarjeta);
  tarjeta.append(listaDatos);
  tarjeta.append(acciones);
  tarjeta.append(estadoPerfil);

  contenedorPrincipal.append(tarjeta);
};

export const cargarMensajes = (contenedorPrincipal, mensajes) => {
  if (!contenedorPrincipal || !Array.isArray(mensajes)) return;

  const mensajesOrdenados = [...mensajes].sort((a, b) => {
    const fechaA = Date.parse(a.creadoEn) || 0;
    const fechaB = Date.parse(b.creadoEn) || 0;

    return fechaB - fechaA;
  });

  contenedorPrincipal.replaceChildren();

  const cabecera = document.createElement("header");
  const titulo = document.createElement("h1");
  const subtitulo = document.createElement("p");

  cabecera.classList.add("seccion-introduccion__cabecera");
  titulo.classList.add("seccion-introduccion__titulo");
  subtitulo.classList.add("seccion-introduccion__subtitulo");

  titulo.textContent = "Mensajes enviados";
  subtitulo.textContent = "Revisa las consultas que has enviado a Syntia";

  cabecera.append(titulo);
  cabecera.append(subtitulo);

  const mensajesListado = document.createElement("section");

  mensajesListado.classList.add("mensajes__listado");

  contenedorPrincipal.append(cabecera);
  contenedorPrincipal.append(mensajesListado);

  if (mensajesOrdenados.length === 0) {
    const mensajeVacio = document.createElement("p");

    mensajeVacio.classList.add("estado-vacio");
    mensajeVacio.textContent = "Todavía no has enviado ninguna consulta.";

    mensajesListado.append(mensajeVacio);
    return;
  }

  const formatearFecha = (fecha) => {
    if (!fecha) return "No disponible";

    const fechaFormateada = new Date(fecha);

    if (Number.isNaN(fechaFormateada.getTime())) {
      return "No disponible";
    }

    return new Intl.DateTimeFormat("es-ES", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(fechaFormateada);
  };

  const motivosConsulta = {
    "problema-tecnico": "Problema técnico",
    "problema-registro": "Problema con un registro",
    "privacidad-datos": "Privacidad y datos",
    "sugerencia-mejora": "Sugerencia de mejora",
    "otra-consulta": "Otra consulta",
  };

  mensajesOrdenados.forEach((mensaje) => {
    const tarjeta = document.createElement("article");
    const cabeceraTarjeta = document.createElement("header");
    const botonBorrar = document.createElement("button");
    const tituloTarjeta = document.createElement("h2");
    const fechaTarjeta = document.createElement("time");

    tarjeta.classList.add("tarjeta-mensaje");
    cabeceraTarjeta.classList.add("tarjeta-mensaje__cabecera");
    tituloTarjeta.classList.add("tarjeta-mensaje__titulo");
    botonBorrar.classList.add("tarjeta-mensaje__boton-borrar");
    fechaTarjeta.classList.add("tarjeta-mensaje__fecha");

    tarjeta.dataset.mensajeId = String(mensaje.id);
    botonBorrar.type = "button";
    botonBorrar.dataset.accion = "borrar-mensaje";

    tituloTarjeta.textContent =
      motivosConsulta[mensaje.motivo] || "Consulta de contacto";
    fechaTarjeta.textContent = formatearFecha(mensaje.creadoEn);
    botonBorrar.textContent = "Borrar mensaje";
    botonBorrar.setAttribute(
      "aria-label",
      `Borrar mensaje: ${tituloTarjeta.textContent}, ${fechaTarjeta.textContent}`
    );

    if (mensaje.creadoEn) {
      fechaTarjeta.dateTime = mensaje.creadoEn;
    }

    cabeceraTarjeta.append(tituloTarjeta);
    cabeceraTarjeta.append(fechaTarjeta);

    const listaDatos = document.createElement("ul");

    listaDatos.classList.add("tarjeta-mensaje__lista");

    const datosMensaje = [
      {
        etiqueta: "Nombre",
        valor: mensaje.nombre,
      },
      {
        etiqueta: "Correo electrónico",
        valor: mensaje.email,
      },
      {
        etiqueta: "Teléfono",
        valor: mensaje.telefono || "No facilitado",
      },
      {
        etiqueta: "Motivo",
        valor: motivosConsulta[mensaje.motivo] || mensaje.motivo,
      },
      {
        etiqueta: "Preferencia de contacto",
        valor: mensaje.prefiereLlamada
          ? "Prefiere que le llamen"
          : "No ha solicitado una llamada",
      },
    ];

    datosMensaje.forEach((dato) => {
      const fila = document.createElement("li");
      const etiqueta = document.createElement("span");
      const valor = document.createElement("span");

      fila.classList.add("tarjeta-mensaje__dato");
      etiqueta.classList.add("tarjeta-mensaje__etiqueta");
      valor.classList.add("tarjeta-mensaje__valor");

      etiqueta.textContent = dato.etiqueta;
      valor.textContent = dato.valor || "No disponible";

      fila.append(etiqueta);
      fila.append(valor);

      listaDatos.append(fila);
    });

    const contenidoMensaje = document.createElement("section");
    const tituloMensaje = document.createElement("h3");
    const textoMensaje = document.createElement("p");

    contenidoMensaje.classList.add("tarjeta-mensaje__contenido");
    tituloMensaje.classList.add("tarjeta-mensaje__subtitulo");
    textoMensaje.classList.add("tarjeta-mensaje__texto");

    tituloMensaje.textContent = "Contenido del mensaje";
    textoMensaje.textContent = mensaje.mensaje || "Sin contenido.";

    contenidoMensaje.append(tituloMensaje);
    contenidoMensaje.append(textoMensaje);

    tarjeta.append(cabeceraTarjeta);
    tarjeta.append(listaDatos);
    tarjeta.append(contenidoMensaje);
    tarjeta.append(botonBorrar);

    mensajesListado.append(tarjeta);
  });
};

export const cargarListadoDeSintomas = (
  contenedor,
  entradasDiarias,
  definicionesSintomas,
  aparicionesSintomas
) => {
  contenedor.replaceChildren();

  if (definicionesSintomas.length === 0) {
    const mensajeVacio = document.createElement("p");
    mensajeVacio.classList.add("estado-vacio");
    mensajeVacio.textContent = "Todavía no hay síntomas en el catálogo.";
    contenedor.append(mensajeVacio);
    return;
  }

  const porCategoria = new Map();
  definicionesSintomas.forEach((sintoma) => {
    if (!porCategoria.has(sintoma.categoria)) {
      porCategoria.set(sintoma.categoria, []);
    }
    porCategoria.get(sintoma.categoria).push(sintoma);
  });

  porCategoria.forEach((sintomas, categoria) => {
    const seccion = document.createElement("section");
    const titulo = document.createElement("h2");
    const lista = document.createElement("ul");
    seccion.classList.add("catalogo-sintomas__categoria");
    titulo.textContent = categoria;
    lista.classList.add("catalogo-sintomas__tarjetas");

    sintomas.forEach((sintoma) => {
      const apariciones = aparicionesSintomas.filter(
        (aparicion) => aparicion.definicionSintomaId === sintoma.id
      );
      apariciones.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
      const ultimaAparicion = apariciones.at(-1);
      const fecha = entradasDiarias.find(
        (entrada) => entrada.id === ultimaAparicion?.entradaId
      )?.fecha;

      const elemento = document.createElement("li");
      const tarjeta = document.createElement("article");
      const nombre = document.createElement("h3");
      const descripcion = document.createElement("p");
      const contador = document.createElement("p");
      const ultimaFecha = document.createElement("p");

      tarjeta.classList.add("tarjeta-mensaje");
      nombre.classList.add("tarjeta-mensaje__titulo");
      nombre.textContent = sintoma.nombre;
      descripcion.textContent = sintoma.descripcion || "Sin descripción";
      contador.textContent = `Apariciones: ${apariciones.length}`;
      ultimaFecha.textContent = fecha
        ? `Última aparición: ${fecha}`
        : "Última aparición: no disponible";
      tarjeta.append(nombre, descripcion, contador, ultimaFecha);
      elemento.append(tarjeta);
      lista.append(elemento);
    });

    seccion.append(titulo, lista);
    contenedor.append(seccion);
  });
};
