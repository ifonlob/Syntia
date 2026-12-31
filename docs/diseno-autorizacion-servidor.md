# Diseño · Autenticación y autorización reales en el servidor · #72

**Estado: diseño inicial autorizado por la estudiante el 31-12-2026 (diseñar e implementar en rama separada).** Base: rama de seguridad #70, commit `925731a`. Este documento no sustituye al plan de cada incremento ni autoriza fusionar nada.

## Problema y propuesta

Hoy `login.js` busca la cuenta por nombre y correo con un GET, `sesion.js` guarda `{id, nombreUsuario}` en `sessionStorage` y `json-server` acepta cualquier operación: el filtrado por `usuarioId` es de interfaz, no una autorización (ver `docs/auditoria-seguridad.md`, riesgo P0).

Propuesta de la estudiante: autenticación real en el servidor, con sesiones seguras, y comprobación de titularidad de cada recurso antes de cualquier CRUD, para no depender del cliente ni del `usuarioId` aportado por este.

## Decisiones de diseño

1. **Sin dependencias nuevas.** Derivación de clave con `crypto.scrypt` (sal aleatoria por cuenta) y comparación en tiempo constante con `crypto.timingSafeEqual`, solo en Node. Nada de hashes en el navegador.
2. **Credenciales fuera de las filas públicas.** Las filas de `usuarios` no contendrán contraseña ni hash. El servidor conserva un mapa en memoria `usuarioId → {sal, hash}`; en la demo (router en memoria) vive y muere con el proceso. Persistirlo entre reinicios exigiría un almacén de credenciales separado y protegido: queda como decisión posterior, no se guarda en `db.json` compartido con la SPA.
3. **Sesión de servidor.** Token opaco de 32 bytes, cookie `HttpOnly`, `SameSite=Lax`, `Secure` solo bajo HTTPS, caducidad fija (p. ej. 12 h) y revocación al cerrar sesión. El navegador no guarda token en `localStorage`/`sessionStorage`.
4. **Endpoints propios antes del router:** `POST /api/auth/registro` (crea cuenta y credencial), `POST /api/auth/login` (verifica y emite cookie), `POST /api/auth/logout` (revoca), `GET /api/auth/me` (identidad actual, sin datos sensibles). Generalizar el puerto 5500 sigue aplicando solo al frontal local.
5. **Autorización por recurso en el middleware**, antes de `json-server`:
   - Personales (`entradasDiarias`, `tomasMedicacion` y `aparicionesSintomas` vía su entrada, `mensajes` con propietario): lectura y escritura solo si el recurso pertenece a la sesión; el servidor ignora el `usuarioId` recibido y usa el de la sesión al crear.
   - Catálogos compartidos (`definicionesSintomas`, `medicamentos`, `tratamientos`): lectura y alta con sesión válida; sin mutación de filas ajenas porque no tienen propietario (limitación declarada, coherente con el modelo actual).
   - `usuarios`: sin listado ni lectura directa; el perfil solo mediante `/api/auth/me` y operaciones propias.
   - `mensajes` sin sesión (formulario público de contacto): se conserva el alta anónima sin `usuarioId`, invisible para cualquier cuenta; su lectura exige ser el propietario.
6. **Respuestas minimizadas:** ningún endpoint devuelve contraseña, hash, sal ni token. Errores genéricos (misma respuesta para correo inexistente y contraseña incorrecta).
7. **La SPA** pasará a llamar a los endpoints `auth`; el formulario de registro enviará la contraseña solo al endpoint de registro por HTTPS o loopback, y el inicio de sesión pedirá correo y contraseña. `sessionStorage` dejará de ser la fuente de identidad: la sesión la aporta la cookie y `/me`.

## Incrementos previstos

| #   | Incremento observable                                                                                                                                                                                                                                                                                                          | Caso de error                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| 1   | Registro y login en servidor con credencial derivada; `/me` responde identidad (**hecho**: `scripts/autenticacion.cjs`, montado en la demo; pruebas en `tests/autenticacion.spec.mjs`)                                                                                                                                         | Contraseña incorrecta o correo inexistente: misma respuesta genérica, sin cookie |
| 2   | Logout con revocación inmediata y caducidad (**hecho**: `POST /api/auth/logout` borra la sesión del proceso y limpia la cookie; otra sesión de la misma cuenta no se afecta)                                                                                                                                                   | Reutilizar la cookie revocada: 401                                               |
| 3   | Protección de lectura/escritura de recursos personales y de `usuarios` (**hecho**: `autenticacion.proteger` rechaza lo ajeno con 403, impone el propietario de la sesión al crear (también fijando `req.query` en listados) y bloquea `usuarios` salvo la propia fila)                                                         | `usuarioId` ajeno en cuerpo o consulta: 403 sin mutación                         |
| 4   | Adaptación de la SPA (login/registro/sesión) y regresión completa (**hecho en la demo**: contraseña en el login, registro/login contra `/api/auth/*`, logout remoto y sesión obligatoria; sin cookie solo pasa el alta anónima de mensajes. La CLI con `json-server` sigue sin autenticación por limitación de la herramienta) | Recargar conserva sesión válida; sesión caducada vuelve a login                  |

## Límites y autorización pendiente

- Los hashes en memoria no sobreviven al reinicio del proceso (la demo ya es efímera; la CLI con disco necesitaría un almacén de credenciales decidido aparte).
- Catálogos y pautas siguen compartidos entre cuentas autenticadas.
- No se implementará hasta aprobar el plan del incremento 1 con ficheros y pruebas; ningún cambio de esta rama se fusiona sin certificación propia y aprobación expresa.
- Sin datos personales en pruebas: cuentas ficticias de la demo.
