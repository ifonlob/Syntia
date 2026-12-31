# H5-13 · Depuración con DevTools

[Issue #62](https://github.com/ifonlob/Syntia/issues/62). Base apilada: [H5-12 · PR #65](https://github.com/ifonlob/Syntia/pull/65), `ee00cfe5d0273a5cd8e439db8b57493be2252768`.

`tests/devtools.spec.mjs` inicia Chromium sobre la demo ficticia en memoria, fija la fecha local del navegador y registra los eventos mediante CDP y Playwright. Los archivos de [`evidencias-h5-13/`](evidencias-h5-13/) proceden de una sola ejecución: `devtools.json` y tres capturas de página. Las capturas visuales de los paneles quedan como comprobación manual.

## Reproducir la evidencia automatizada

```sh
npm ci
npx playwright install chromium
PLAYWRIGHT_JSON_OUTPUT_FILE=test-results/devtools-playwright.json \
  npx playwright test tests/devtools.spec.mjs --reporter=list,json
```

El informe contiene cuatro adjuntos: `evidencia-devtools` (JSON), `inicio-demo`, `historial-error-503` e `historial-recuperado` (PNG). Se guardan en el campo `body` en base64, dentro de `attachments`. Por ejemplo, para leer la captura estructurada con `jq`:

```sh
jq -r '.. | objects | select(.name == "evidencia-devtools") | .body | @base64d' \
  test-results/devtools-playwright.json
```

La suite habitual y CI adjuntan las evidencias sin modificar ficheros versionados. El puerto, identificador del alta y tiempos varían. `inicio` es una marca monótona de Chromium en segundos; `duracionMs` mide desde el evento de petición hasta la recepción de las cabeceras, no hasta descargar el cuerpo.

## Procedimiento manual

1. Arranca la demo (`npm run demo`) y abre `http://127.0.0.1:3300/` en una ventana privada nueva. Si ya hay sesión, pulsa **Cerrar sesión**. Abre DevTools (F12 o `Ctrl+Shift+I`) antes de iniciar sesión.
2. **Sources.** Abre `/assets/js/peticiones.js`, busca `const operacion = crearOperacion` dentro de `solicitarRespuesta` y pon un breakpoint en esa línea. Envía el login como `Demo Alba` / `alba@example.test`. Al pausar, _Call Stack_ muestra `solicitarRespuesta ← solicitar ← obtenerTodos ← manejador de submit de login.js`; en _Scope → Local_, expande `url` para ver la consulta a `/api/usuarios`. Pulsa _Step over_ (F10): la siguiente línea ejecutable es `const contexto = …`. Quita el breakpoint y continúa (F8). El JSON guarda ambas posiciones reales y la URL comparada con Network.
3. **Network.** Activa _Preserve log_, selecciona _Fetch/XHR_ y filtra `entradasDiarias`. En **Nueva entrada**, selecciona ayer (queda libre en una demo recién arrancada), completa 7 horas de sueño, energía 6 y estrés 4 y guarda. Abre `POST /api/entradasDiarias`: revisa _Headers_ (método y 201), _Payload_, _Response_ y _Timing_. El JSON incluye el cuerpo enviado y devuelto por el alta automatizada, además del intervalo hasta cabeceras medido por CDP.
4. **Console.** Desde una vista ya cargada, activa el bloqueo de solicitudes de DevTools con `*/api/entradasDiarias*`, usa el enlace **Historial** sin recargar y abre Console. Observa el error de red y el `console.error` «No se pudo cargar el historial…». Quita el bloqueo y pulsa **Reintentar**; aparecen 15 registros si completaste el alta. El bloqueo (igual que _Offline_) no entrega una respuesta HTTP. Para reproducir exactamente el 503 y su clasificación, ejecuta la prueba automatizada, que intercepta la consulta con `page.route`.
5. **Application.** Abre _Application → Session Storage →_ origen de la demo. Comprueba `usuarioActivo` con `{"id":"demo-alba","nombreUsuario":"Demo Alba"}` y, después de **Cerrar sesión**, que la clave desaparece. El JSON recoge ambos estados. Para comprobar aparte la cookie de Contacto, envía un mensaje ficticio y consulta _Application → Cookies →_ origen de la demo: tras confirmar el envío, se guardan automáticamente nombre y correo durante 30 días, con una clave distinta por cuenta o para invitados. Cerrar sesión no borra esa cookie. La comprobación de cookies es manual.

## Diagnóstico reproducido: Historial con un 503 inducido

| Campo        | Detalle                                                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Síntoma      | Historial no muestra registros; consola con `Failed to load resource … 503` y `No se pudo cargar el historial: ErrorPeticion: El servidor no está disponible…`.    |
| Causa        | La consulta paginada a `/api/entradasDiarias` recibe 503. `peticiones.js` la clasifica (`errorHttp`) y `historial.js` captura el error, avisa y ofrece Reintentar. |
| Recuperación | La misma `GET /api/entradasDiarias?...&_page=1&_limit=10` devuelve 503 y, tras retirar la intercepción y pulsar Reintentar, 200 con 15 registros.                  |
| Verificación | `historial-error-503.png`, `historial-recuperado.png` y aserciones de UI y Network en `tests/devtools.spec.mjs`.                                                   |

El 503 es un fallo controlado sobre la demo para verificar la recuperación ya implementada. `ERR_NETWORK_CHANGED` no se reprodujo en este recorrido. Siguen pendientes la comprobación manual con lectores de pantalla, la verificación de Langfuse y la recuperación de la Parte 3.

## Prueba y auditoría

El control inicial falló porque el registro anterior no incluía la pausa del paso siguiente. La prueba final exige ese paso, el mismo objeto ficticio en el envío y la respuesta `201`, la desaparición de la sesión y la secuencia `503 → 200` de la misma consulta tras reintentar. La auditoría independiente repitió el recorrido tres veces y ejecutó 42 pruebas junto con las regresiones HTTP, de carga y cancelación, sin fallos. Sus hallazgos sobre duraciones variables, el significado de un bloqueo de red y la fecha disponible en la demo quedaron corregidos en esta guía. El SHA y la validación del clon limpio y de CI se registran en la PR.
