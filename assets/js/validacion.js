"use strict";

export const EDAD_MINIMA = 16;
// Límite técnico de controles creados por pauta, sin significado clínico.
export const MAX_HORAS_PAUTA = 96;

export const esIdValido = (id) =>
  Number.isSafeInteger(id) ||
  (typeof id === "string" &&
    id.length <= 128 &&
    id.trim() !== "" &&
    id !== "." &&
    id !== ".." &&
    id.isWellFormed());

const validarTextoObligatorio = (valor, mensaje) => {
  if (typeof valor !== "string" || valor.trim() === "") {
    return mensaje;
  }

  return null;
};

export const validarNombreUsuario = (valor) => {
  return validarTextoObligatorio(valor, "Introduce un nombre de usuario.");
};

export const validarNombreContacto = (valor) => {
  return validarTextoObligatorio(valor, "Introduce tu nombre.");
};

export const validarEmail = (valor) => {
  if (typeof valor !== "string" || valor.trim() === "") {
    return "Introduce tu correo electrónico.";
  }

  const patronEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  if (!patronEmail.test(valor.trim())) {
    return "Introduce un correo electrónico válido.";
  }

  return null;
};

export const validarPassword = (valor, longitudMinima = 8) => {
  if (!valor) {
    return "Introduce una contraseña.";
  }

  if (valor.length < longitudMinima) {
    return `La contraseña debe tener al menos ${longitudMinima} caracteres.`;
  }

  if (!/[A-ZÁÉÍÓÚÜÑ]/.test(valor)) {
    return "La contraseña debe contener al menos una mayúscula.";
  }

  if (!/\d/.test(valor)) {
    return "La contraseña debe contener al menos un número.";
  }

  return null;
};

export const validarConfirmacionPassword = (password, confirmacion) => {
  if (!confirmacion) {
    return "Repite tu contraseña.";
  }

  if (password !== confirmacion) {
    return "Las contraseñas no coinciden.";
  }

  return null;
};

export const obtenerFechaMaximaNacimiento = (edadMinima = EDAD_MINIMA) => {
  const fechaLimite = new Date();

  fechaLimite.setHours(0, 0, 0, 0);
  fechaLimite.setFullYear(fechaLimite.getFullYear() - edadMinima);

  const anio = fechaLimite.getFullYear();
  const mes = String(fechaLimite.getMonth() + 1).padStart(2, "0");
  const dia = String(fechaLimite.getDate()).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
};

export const validarFechaNacimiento = (
  valor,
  fechaMaximaPermitida = obtenerFechaMaximaNacimiento()
) => {
  if (!valor) {
    return "Introduce tu fecha de nacimiento.";
  }

  const patronFecha = /^\d{4}-\d{2}-\d{2}$/;

  if (!patronFecha.test(valor)) {
    return "Introduce una fecha de nacimiento válida.";
  }

  const [anio, mes, dia] = valor.split("-").map(Number);

  const fechaNacimiento = new Date(anio, mes - 1, dia);

  if (
    fechaNacimiento.getFullYear() !== anio ||
    fechaNacimiento.getMonth() !== mes - 1 ||
    fechaNacimiento.getDate() !== dia
  ) {
    return "Introduce una fecha de nacimiento válida.";
  }

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  if (fechaNacimiento > hoy) {
    return "La fecha de nacimiento no puede ser futura.";
  }

  if (valor > fechaMaximaPermitida) {
    return `Debes tener al menos ${EDAD_MINIMA} años para registrarte.`;
  }

  return null;
};

export const validarCondiciones = (aceptaCondiciones) => {
  if (!aceptaCondiciones) {
    return "Debes aceptar las condiciones para registrarte.";
  }

  return null;
};

export const validarTelefono = (valor, prefiereLlamada = false) => {
  const telefono = valor.trim();

  if (telefono === "") {
    if (prefiereLlamada) {
      return "Introduce tu teléfono para que podamos llamarte.";
    }

    return null;
  }

  const patronTelefono = /^(?:\+34\s?)?[6789](?:[\s.-]?\d){8}$/;

  if (!patronTelefono.test(telefono)) {
    return "Introduce un número de teléfono válido.";
  }

  return null;
};

export const validarMotivo = (valor) => {
  return validarTextoObligatorio(valor, "Selecciona el motivo de tu consulta.");
};

export const validarMensaje = (
  valor,
  longitudMinima = 20,
  longitudMaxima = 1000
) => {
  if (typeof valor !== "string" || valor.trim() === "") {
    return "Escribe un mensaje.";
  }

  if (valor.length < longitudMinima) {
    return `El mensaje debe tener al menos ${longitudMinima} caracteres.`;
  }

  if (valor.length > longitudMaxima) {
    return `El mensaje no puede superar los ${longitudMaxima} caracteres.`;
  }

  return null;
};

export const normalizarNombreSintoma = (nombre) => nombre.trim().toLowerCase();

export const validarNombreSintoma = (nombre, sintomas) => {
  const error = validarTextoObligatorio(
    nombre,
    "Introduce el nombre del síntoma."
  );
  if (error) return error;

  const nombreNormalizado = normalizarNombreSintoma(nombre);
  return sintomas.some(
    (sintoma) => normalizarNombreSintoma(sintoma.nombre) === nombreNormalizado
  )
    ? "Ya existe un síntoma con ese nombre."
    : null;
};

export const validarCategoriaSintoma = (categoria, categorias) =>
  categorias.includes(categoria) ? null : "Selecciona una categoría existente.";

export const validarNombreMedicamento = (valor) => {
  return validarTextoObligatorio(valor, "Introduce el nombre del medicamento.");
};

export const validarDosisMedicamento = (valor) => {
  return validarTextoObligatorio(valor, "Introduce la dosis.");
};

export const validarHoraToma = (valor) => {
  if (!valor) return "Introduce la hora de la toma.";

  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(valor)
    ? null
    : "Introduce una hora válida (HH:mm).";
};

// La lista recibida contiene únicamente las tomas confirmadas de la entrada.
export const validarTomaDuplicada = (medicamentoId, hora, tomas) => {
  const coincidencias = tomas.filter(
    (toma) => toma.medicamentoId === medicamentoId && toma.hora === hora
  );
  return coincidencias.length > 1
    ? "Ya hay otra toma confirmada de este medicamento a la misma hora."
    : null;
};

export const validarVecesAlDia = (valor) => {
  if (typeof valor !== "string" || valor.trim() === "") {
    return "Introduce cuántas veces al día.";
  }

  const numeroVeces = Number(valor);

  if (!Number.isInteger(numeroVeces) || numeroVeces < 1) {
    return "Introduce un número entero de veces al día (1 o más).";
  }
  if (numeroVeces > MAX_HORAS_PAUTA) {
    return `El formulario admite hasta ${MAX_HORAS_PAUTA} horarios por pauta.`;
  }

  return null;
};

export const esFechaValida = (valor) => {
  const patronFecha = /^\d{4}-\d{2}-\d{2}$/;

  if (typeof valor !== "string" || !patronFecha.test(valor)) return false;

  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = new Date(anio, mes - 1, dia);

  return (
    fecha.getFullYear() === anio &&
    fecha.getMonth() === mes - 1 &&
    fecha.getDate() === dia
  );
};

export const obtenerFechaHoy = () => {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, "0");
  const dia = String(hoy.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
};

export const validarFechaEntrada = (valor, hoy = obtenerFechaHoy()) => {
  if (!valor) return "Introduce la fecha de la entrada.";
  if (!esFechaValida(valor)) return "Introduce una fecha válida.";
  return valor > hoy ? "La fecha de la entrada no puede ser futura." : null;
};

export const validarHorasSueno = (valor) => {
  if (typeof valor !== "string" || valor.trim() === "") {
    return "Introduce las horas de sueño.";
  }
  const horas = Number(valor);
  return Number.isFinite(horas) && horas >= 0 && horas <= 24
    ? null
    : "Introduce entre 0 y 24 horas de sueño.";
};

export const validarNivelDiario = (valor) => {
  if (typeof valor !== "string" || valor.trim() === "") {
    return "Introduce un nivel del 1 al 10.";
  }
  const nivel = Number(valor);
  return Number.isInteger(nivel) && nivel >= 1 && nivel <= 10
    ? null
    : "Introduce un número entero del 1 al 10.";
};

export const validarIntensidadSintoma = (valor) => {
  if (typeof valor !== "string" || valor.trim() === "") {
    return "Introduce la intensidad del síntoma.";
  }
  const intensidad = Number(valor);
  return Number.isInteger(intensidad) && intensidad >= 0 && intensidad <= 10
    ? null
    : "Introduce una intensidad entera de 0 a 10.";
};

export const validarFechaInicioTratamiento = (valor) => {
  if (!valor) {
    return "Introduce la fecha de inicio.";
  }

  if (!esFechaValida(valor)) {
    return "Introduce una fecha de inicio válida.";
  }

  return null;
};

export const validarVigenciaTratamiento = (fechaInicio, fechaFin) => {
  if (!fechaFin) return null;

  if (!esFechaValida(fechaFin)) {
    return "Introduce una fecha de fin válida.";
  }

  if (esFechaValida(fechaInicio) && fechaFin < fechaInicio) {
    return "La fecha de fin no puede ser anterior a la de inicio.";
  }

  return null;
};
