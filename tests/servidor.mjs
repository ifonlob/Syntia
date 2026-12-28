import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const raiz = resolve(process.env.AUDITORIA_BASE || ".");
const tipos = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
};

createServer(async (peticion, respuesta) => {
  const { pathname } = new URL(peticion.url, "http://127.0.0.1");
  if (pathname === "/favicon.ico") {
    respuesta.writeHead(204).end();
    return;
  }
  const fichero = resolve(
    raiz,
    `.${pathname === "/" ? "/index.html" : pathname}`
  );
  if (
    fichero !== resolve(raiz, "index.html") &&
    !fichero.startsWith(resolve(raiz, "assets") + sep)
  ) {
    respuesta.writeHead(404).end();
    return;
  }
  try {
    const bytes = await readFile(fichero);
    respuesta
      .writeHead(200, {
        "Content-Type": tipos[extname(fichero)] ?? "application/octet-stream",
      })
      .end(bytes);
  } catch {
    respuesta.writeHead(404).end();
  }
}).listen(5531, "127.0.0.1");
