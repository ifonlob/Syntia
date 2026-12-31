const {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} = require("node:crypto");

// Credenciales y sesiones viven solo en este proceso (#72, incremento 1).
// Las filas de `usuarios` no reciben contraseña, hash ni sal.
const DURACION_SESION_MS = 12 * 60 * 60 * 1000;
const LONGITUD_CLAVE = 64;

const derivar = (password, sal) =>
  scryptSync(password, sal, LONGITUD_CLAVE).toString("hex");

const fechaValida = (valor) => {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor))
    return false;
  const fecha = new Date(valor);
  return (
    Number.isFinite(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
};

const datosRegistroValidos = (dato) => {
  if (!dato || typeof dato !== "object" || Array.isArray(dato)) return false;
  const { nombreUsuario, email, password, fechaNacimiento, aceptaCondiciones } =
    dato;
  return (
    typeof nombreUsuario === "string" &&
    nombreUsuario.trim() !== "" &&
    nombreUsuario.length <= 40 &&
    typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    typeof password === "string" &&
    password.length >= 8 &&
    password.length <= 256 &&
    fechaValida(fechaNacimiento) &&
    aceptaCondiciones === true
  );
};

const publica = (usuario) => ({
  id: usuario.id,
  nombreUsuario: usuario.nombreUsuario,
  email: usuario.email,
  fechaNacimiento: usuario.fechaNacimiento,
  aceptaCondiciones: usuario.aceptaCondiciones,
  creadoEn: usuario.creadoEn,
});

// Se monta en /api/auth: req.path llega sin el prefijo.
module.exports = (obtenerDb) => {
  const credenciales = new Map();
  const sesiones = new Map();

  const leerCookieSesion = (req) => {
    const cabecera = req.headers.cookie ?? "";
    for (const parte of cabecera.split(";")) {
      const [nombre, ...resto] = parte.trim().split("=");
      if (nombre === "syntia_sesion") return resto.join("=");
    }
    return null;
  };

  const sesionActual = (req) => {
    const token = leerCookieSesion(req);
    const sesion = token ? sesiones.get(token) : undefined;
    if (!sesion) return null;
    if (sesion.expira <= Date.now()) {
      sesiones.delete(token);
      return null;
    }
    return sesion;
  };

  return async (req, res) => {
    const db = obtenerDb();
    const usuarios = db.get("usuarios");

    if (req.method === "POST" && req.path === "/registro") {
      if (!datosRegistroValidos(req.body)) return res.status(422).json({});
      const { nombreUsuario, email, password, fechaNacimiento } = req.body;
      const ocupada = usuarios
        .some(
          (usuario) =>
            usuario.email === email || usuario.nombreUsuario === nombreUsuario
        )
        .value();
      if (ocupada) return res.status(409).json({});
      const sal = randomBytes(16).toString("hex");
      const usuario = {
        id: `usuario-${randomUUID()}`,
        nombreUsuario,
        email,
        fechaNacimiento,
        aceptaCondiciones: true,
        creadoEn: new Date().toISOString(),
      };
      credenciales.set(usuario.id, { sal, hash: derivar(password, sal) });
      await usuarios.insert(usuario).write();
      return res.status(201).json(publica(usuario));
    }

    if (req.method === "POST" && req.path === "/login") {
      const { email, password } = req.body ?? {};
      const usuario =
        typeof email === "string"
          ? usuarios.find({ email }).value()
          : undefined;
      const credencial = usuario ? credenciales.get(usuario.id) : undefined;
      let correcta = false;
      if (credencial && typeof password === "string") {
        const esperado = Buffer.from(credencial.hash, "hex");
        const recibido = Buffer.from(derivar(password, credencial.sal), "hex");
        correcta =
          esperado.length === recibido.length &&
          timingSafeEqual(esperado, recibido);
      }
      if (!usuario || !correcta) return res.status(401).json({});
      const token = randomBytes(32).toString("hex");
      sesiones.set(token, {
        usuarioId: usuario.id,
        expira: Date.now() + DURACION_SESION_MS,
      });
      res.set(
        "Set-Cookie",
        `syntia_sesion=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${DURACION_SESION_MS / 1000}`
      );
      return res.status(200).json(publica(usuario));
    }

    if (req.method === "POST" && req.path === "/logout") {
      if (!sesionActual(req)) return res.status(401).json({});
      sesiones.delete(leerCookieSesion(req));
      res.set(
        "Set-Cookie",
        "syntia_sesion=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0"
      );
      return res.status(200).json({});
    }

    if (req.method === "GET" && req.path === "/me") {
      const sesion = sesionActual(req);
      const usuario = sesion
        ? usuarios.getById(sesion.usuarioId).value()
        : undefined;
      if (!usuario) return res.status(401).json({});
      return res.status(200).json(publica(usuario));
    }

    return res.status(404).json({});
  };
};
