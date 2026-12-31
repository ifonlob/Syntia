const { readFileSync } = require("node:fs");
const { randomBytes } = require("node:crypto");
const { join } = require("node:path");
const jsonServer = require("json-server");
const protegerRegistros = require("../borrado-registros.cjs");

const raiz = join(__dirname, "..");

const crearDatos = (fechaReferencia) => {
  const referencia = new Date(`${fechaReferencia}T00:00:00Z`);
  if (
    Number.isNaN(referencia.valueOf()) ||
    referencia.toISOString().slice(0, 10) !== fechaReferencia
  ) {
    throw new Error(
      "La fecha de referencia debe ser una fecha válida YYYY-MM-DD."
    );
  }
  const fechaHace = (dias) => {
    const fecha = new Date(referencia);
    fecha.setUTCDate(fecha.getUTCDate() - dias);
    return fecha.toISOString().slice(0, 10);
  };
  const sello = (fecha) => `${fecha}T00:00:00.000Z`;
  const usuarios = ["Alba", "Bruno", "Cero"].map((nombre) => ({
    id: `demo-${nombre.toLowerCase()}`,
    nombreUsuario: `Demo ${nombre}`,
    email: `${nombre.toLowerCase()}@example.test`,
    fechaNacimiento: "1990-06-15",
    aceptaCondiciones: true,
    creadoEn: sello(fechaHace(30)),
    actualizadoEn: sello(fechaHace(30)),
  }));
  const entradasDe = (usuario, dias) =>
    dias.map((dia, indice) => {
      const fecha = fechaHace(dia);
      return {
        id: `${usuario.id}-entrada-${indice + 1}`,
        usuarioId: usuario.id,
        fecha,
        horasSueno: 6 + (indice % 4) * 0.5,
        nivelEnergia: 4 + (indice % 5),
        nivelEstres: 3 + (indice % 4),
        notas:
          indice % 2 === 0
            ? "Paseo de demostración"
            : "Lectura de demostración",
        creadoEn: sello(fecha),
        actualizadoEn: sello(fecha),
      };
    });
  const entradasDiarias = [
    ...entradasDe(usuarios[0], [
      0,
      ...Array.from({ length: 13 }, (_, i) => i + 2),
    ]),
    ...entradasDe(usuarios[1], [0, 3]),
  ];
  const definicionesSintomas = [
    { id: "demo-fatiga", nombre: "Fatiga", categoria: "general", activo: true },
    {
      id: "demo-tension",
      nombre: "Tensión muscular",
      categoria: "muscular",
      activo: true,
    },
  ].map((sintoma) => ({
    ...sintoma,
    descripcion: "Definición ficticia para la demostración.",
    creadoEn: sello(fechaHace(30)),
    actualizadoEn: sello(fechaHace(30)),
  }));
  const medicamentos = [
    {
      id: "demo-medicamento",
      nombre: "Preparado ficticio A",
      dosisPrescritaTexto: "1 unidad de ejemplo",
    },
    {
      id: "demo-puntual",
      nombre: "Preparado ficticio B",
      dosisPrescritaTexto: "2 unidades de ejemplo",
    },
  ];
  const aparicionesSintomas = entradasDiarias
    .filter((_, indice) => indice % 3 !== 2)
    .map((entrada, indice) => {
      const definicion =
        definicionesSintomas[indice % definicionesSintomas.length];
      return {
        id: `demo-aparicion-${indice + 1}`,
        entradaId: entrada.id,
        definicionSintomaId: definicion.id,
        nombreRegistrado: definicion.nombre,
        intensidad: 2 + (indice % 5),
        creadoEn: sello(entrada.fecha),
      };
    });
  const tratamientos = [
    {
      id: "demo-tratamiento",
      medicamentoId: medicamentos[0].id,
      vecesAlDia: 1,
      horas: ["09:00"],
      fechaInicio: fechaHace(30),
      fechaFin: null,
      creadoEn: sello(fechaHace(30)),
    },
  ];
  const tomasMedicacion = [entradasDiarias[1], entradasDiarias[2]].map(
    (entrada, indice) => ({
      id: `demo-toma-${indice + 1}`,
      entradaId: entrada.id,
      medicamentoId: medicamentos[indice].id,
      nombreMedicamentoRegistrado: medicamentos[indice].nombre,
      dosisTexto: medicamentos[indice].dosisPrescritaTexto,
      hora: indice === 0 ? "09:00" : "15:30",
      estado: "tomada",
      creadoEn: sello(entrada.fecha),
    })
  );
  const mensajes = usuarios.slice(0, 2).map((usuario) => ({
    id: `${usuario.id}-mensaje`,
    usuarioId: usuario.id,
    nombre: usuario.nombreUsuario,
    email: usuario.email,
    telefono: "",
    prefiereLlamada: false,
    motivo: "otra-consulta",
    mensaje: `Consulta ficticia de ${usuario.nombreUsuario} para la demostración.`,
    creadoEn: sello(fechaHace(2)),
  }));
  return {
    usuarios,
    entradasDiarias,
    definicionesSintomas,
    aparicionesSintomas,
    medicamentos,
    tratamientos,
    tomasMedicacion,
    mensajes,
  };
};

const arrancarDemostracion = async ({
  puerto = 3300,
  fechaReferencia = new Date().toLocaleDateString("sv-SE"),
} = {}) => {
  const servidor = jsonServer.create();
  // Un objeto activa el adaptador en memoria; una ruta activaría el de disco.
  const api = jsonServer.router(crearDatos(fechaReferencia));
  servidor.db = api.db;
  const html = readFileSync(join(raiz, "index.html"), "utf8").replace(
    "<head>",
    '<head>\n    <meta name="syntia-api" content="/api" />'
  );
  servidor.disable("x-powered-by");
  servidor.use((_req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Frame-Options": "DENY",
    });
    next();
  });
  servidor.get("/", (_req, res) => {
    // El módulo de arranque está en el documento para poder avisar si falla main.js.
    const nonce = randomBytes(18).toString("base64");
    res.set(
      "Content-Security-Policy",
      [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}'`,
        "connect-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'none'",
      ].join("; ")
    );
    res
      .type("html")
      .send(
        html.replace(
          '<script type="module">',
          `<script type="module" nonce="${nonce}">`
        )
      );
  });
  servidor.get("/favicon.ico", (_req, res) => res.sendStatus(204));
  servidor.get("/assets/*", (req, res) => {
    res.sendFile(req.params[0], {
      root: join(raiz, "assets"),
      dotfiles: "deny",
    });
  });
  const autenticacion = require("./autenticacion.cjs")(
    () => api.db,
    [
      { usuarioId: "demo-alba", password: "Demo-Alba-21" },
      { usuarioId: "demo-bruno", password: "Demo-Bruno-21" },
      { usuarioId: "demo-cero", password: "Demo-Cero-21" },
    ]
  );
  servidor.use(
    "/api/auth",
    jsonServer.bodyParser,
    require("./error-json.cjs"),
    autenticacion
  );
  servidor.use(
    "/api",
    jsonServer.bodyParser,
    autenticacion.proteger,
    protegerRegistros,
    require("./error-json.cjs"),
    api
  );
  // Fuera de /api también se evita el HTML de diagnóstico por defecto.
  servidor.use((_req, res) => res.status(404).json({}));
  servidor.use(require("./error-json.cjs"));
  return new Promise((resolver, rechazar) => {
    const http = servidor.listen(puerto, "127.0.0.1");
    // Solo para las pruebas del mismo proceso: estado sin pasar por la API.
    http.db = api.db;
    http.once("error", rechazar);
    http.once("listening", () => resolver(http));
  });
};

if (require.main === module) {
  arrancarDemostracion()
    .then(() => console.log("Demostración ficticia: http://127.0.0.1:3300/"))
    .catch((error) => {
      console.error(`No se pudo iniciar la demostración: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = { arrancarDemostracion };
