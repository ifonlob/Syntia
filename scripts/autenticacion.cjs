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
module.exports = (obtenerDb, credencialesIniciales = []) => {
  const credenciales = new Map();
  for (const { usuarioId, password } of credencialesIniciales) {
    const sal = randomBytes(16).toString("hex");
    credenciales.set(usuarioId, { sal, hash: derivar(password, sal) });
  }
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
    if (!obtenerDb().get("usuarios").getById(sesion.usuarioId).value()) {
      sesiones.delete(token);
      return null;
    }
    return sesion;
  };

  const rutas = async (req, res) => {
    // Defensa CSRF: un navegador siempre envía Origin en estas peticiones;
    // solo se acepta el propio origen del servidor.
    const hostValido = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(
      req.headers.host ?? ""
    );
    if (!hostValido) return res.status(403).json({});
    const origen = req.headers.origin;
    if (origen) {
      let urlOrigen;
      try {
        urlOrigen = new URL(origen);
      } catch {
        return res.status(403).json({});
      }
      const puertoReal = String(req.socket.localPort ?? "");
      if (
        !["localhost", "127.0.0.1"].includes(urlOrigen.hostname) ||
        urlOrigen.port !== puertoReal
      )
        return res.status(403).json({});
    }
    const segura = req.protocol === "https" ? "; Secure" : "";
    const db = obtenerDb();
    const usuarios = db.get("usuarios");

    if (req.method === "POST" && req.path === "/registro") {
      if (!datosRegistroValidos(req.body)) return res.status(422).json({});
      const { email, password, fechaNacimiento } = req.body;
      const nombreUsuario = req.body.nombreUsuario.trim();
      const ocupada = usuarios
        .some(
          (usuario) =>
            usuario.email?.toLowerCase() === email.toLowerCase() ||
            usuario.nombreUsuario?.trim().toLowerCase() ===
              nombreUsuario.toLowerCase()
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
          ? usuarios
              .find(
                (candidato) =>
                  candidato.email?.toLowerCase() === email.toLowerCase()
              )
              .value()
          : undefined;
      const credencial = usuario ? credenciales.get(usuario.id) : undefined;
      let correcta = false;
      if (!credencial && typeof password === "string")
        derivar(password, "0".repeat(32));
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
        `syntia_sesion=${token}; HttpOnly${segura}; Path=/; SameSite=Lax; Max-Age=${DURACION_SESION_MS / 1000}`
      );
      return res.status(200).json(publica(usuario));
    }

    if (req.method === "POST" && req.path === "/logout") {
      if (!sesionActual(req)) return res.status(401).json({});
      sesiones.delete(leerCookieSesion(req));
      res.set(
        "Set-Cookie",
        `syntia_sesion=; HttpOnly${segura}; Path=/; SameSite=Lax; Max-Age=0`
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

  // Incrementos 3-4 (#72): titularidad por recurso con sesión obligatoria.
  // Sin cookie solo pasa el alta anónima de mensajes de contacto.
  const PERSONALES = ["entradasDiarias", "mensajes"];
  const POR_ENTRADA = ["aparicionesSintomas", "tomasMedicacion"];

  rutas.proteger = (req, res, next) => {
    if (req.method === "OPTIONS") return next();
    const token = leerCookieSesion(req);
    const [coleccion, idCrudo] = req.path.split("/").filter(Boolean);
    if (!token) {
      // Único alta pública: el formulario de contacto sin sesión,
      // siempre sin propietario atribuible por el cliente.
      if (req.method === "POST" && coleccion === "mensajes" && !idCrudo) {
        if (req.body && typeof req.body === "object") delete req.body.usuarioId;
        return next();
      }
      return res.status(401).json({});
    }
    const sesion = sesionActual(req);
    if (!sesion) return res.status(401).json({});

    const db = obtenerDb();
    if (coleccion === "db") return res.status(403).json({});
    if (coleccion === "usuarios") {
      let id;
      try {
        id = idCrudo ? decodeURIComponent(idCrudo) : undefined;
      } catch {
        return res.status(400).json({});
      }
      const propio =
        id === sesion.usuarioId &&
        ["GET", "PATCH", "DELETE"].includes(req.method);
      if (!propio) return res.status(403).json({});
      if (req.method === "PATCH") {
        const ajeno = db
          .get("usuarios")
          .some(
            (usuario) =>
              usuario.id !== sesion.usuarioId &&
              ((req.body?.email &&
                usuario.email?.toLowerCase() ===
                  String(req.body.email).trim().toLowerCase()) ||
                (req.body?.nombreUsuario &&
                  usuario.nombreUsuario?.trim().toLowerCase() ===
                    String(req.body.nombreUsuario).trim().toLowerCase()))
          )
          .value();
        if (ajeno) return res.status(409).json({});
      }
      return next();
    }

    const propietarioDe = (coleccionFila, fila) => {
      if (!fila) return undefined;
      if (PERSONALES.includes(coleccionFila)) return fila.usuarioId;
      const entrada = fila.entradaId
        ? db.get("entradasDiarias").getById(fila.entradaId).value()
        : undefined;
      return entrada?.usuarioId;
    };
    const esPersonal = (nombre) =>
      PERSONALES.includes(nombre) || POR_ENTRADA.includes(nombre);

    if (!idCrudo && (req.method === "GET" || req.method === "HEAD")) {
      if (PERSONALES.includes(coleccion)) {
        const pedido = req.query?.usuarioId;
        if (pedido !== undefined && String(pedido) !== sesion.usuarioId)
          return res.status(403).json({});
        const consulta = new URLSearchParams(
          req.originalUrl.split("?").slice(1).join("?")
        );
        consulta.set("usuarioId", sesion.usuarioId);
        req.url = `${req.path}?${consulta}`;
        // Express ya parseó req.query al entrar; hay que fijarlo ahí.
        if (req.query && typeof req.query === "object")
          req.query.usuarioId = sesion.usuarioId;
      } else if (POR_ENTRADA.includes(coleccion)) {
        const entradas = req.query?.entradaId;
        const lista = entradas === undefined ? [] : [].concat(entradas);
        if (!lista.length) return res.status(403).json({});
        for (const entradaId of lista) {
          const entrada = db.get("entradasDiarias").getById(entradaId).value();
          if (!entrada || entrada.usuarioId !== sesion.usuarioId)
            return res.status(403).json({});
        }
      }
      return next();
    }

    if (idCrudo) {
      if (esPersonal(coleccion)) {
        let id;
        try {
          id = decodeURIComponent(idCrudo);
        } catch {
          return res.status(400).json({});
        }
        const fila = db.get(coleccion).getById(id).value();
        if (fila && propietarioDe(coleccion, fila) !== sesion.usuarioId)
          return res.status(403).json({});
      }
      return next();
    }

    if (req.method === "POST") {
      if (PERSONALES.includes(coleccion)) {
        if (req.body && typeof req.body === "object")
          req.body.usuarioId = sesion.usuarioId;
      } else if (POR_ENTRADA.includes(coleccion)) {
        const entrada = req.body?.entradaId
          ? db.get("entradasDiarias").getById(req.body.entradaId).value()
          : undefined;
        // Sin entrada existente responde el contrato (409); ajena, 403.
        if (entrada && entrada.usuarioId !== sesion.usuarioId)
          return res.status(403).json({});
      }
    }
    return next();
  };

  return rutas;
};
