# Auditoría de accesibilidad — Hito 5

Alcance: SPA de Syntia, [H5-02 · #42](https://github.com/ifonlob/Syntia/issues/42), con [H5-01 · #40](https://github.com/ifonlob/Syntia/issues/40) integrada. Referencias: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [Accesible.es](https://accesible.es/pautas) y [APG: diálogo modal](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Este informe describe el alcance comprobado, sin declarar conformidad WCAG completa.

## Incrementos y evidencia

| Incremento                             | Aceptación y escenario de error                                                                                                                                    | Evidencia                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Preparación                            | H5-01 conserva el arreglo aprobado. Una diferencia con el commit aprobado impide dar la integración por verificada.                                                | `git diff --exit-code df8f52f 3efb914`; PR #41 e issue #40.                                                                          |
| Semántica y foco                       | Un `h1` por vista; nombres únicos de regiones y acciones contextuales; Escape devuelve el foco. Un registro que desaparece durante la consulta no abre el diálogo. | Playwright: nombres por rol, secuencia Tab/Mayús+Tab, Escape, estado de error y foco.                                                |
| Navegación, recuperación y formularios | Se mantienen título, ruta, enlace activo y foco; carga y resultados tienen regiones de estado. Ante error de API, reintentar no deja el foco en el documento.      | Casos de Inicio, Historial, Perfil, redirección de sesión, formulario de contacto, vuelta y recarga.                                 |
| Contraste y adaptación                 | Texto normal ≥4,5:1 y componentes pertinentes ≥3:1. Una tabla ancha debe desplazarse dentro de su región, sin desbordar la página.                                 | Luminancia calculada sobre CSS computado; reflow y espaciado a 320/375/640/768/1024/1440 px; colores forzados y movimiento reducido. |
| Verificación y entrega                 | Las rutas normales no deben producir errores de JavaScript o consola. Una infracción de axe, un fallo de la batería o un documento sin formato hace fallar la CI.  | Playwright, axe-core, ESLint, Prettier y flujo `Accesibilidad` en PR.                                                                |

### Reproducir la línea base y el resultado

Desde esta rama, después de `npm ci` y `npx playwright install chromium`:

```bash
base=$(mktemp -d)
git archive 3efb914 | tar -x -C "$base"
AUDITORIA_BASE="$base" npx playwright test tests/accesibilidad.spec.mjs \
  --output="$base/resultados" --reporter=json > "$base/antes.json"
npx playwright test --reporter=json > "$base/despues.json"
```

La primera ejecución debe fallar: sirve para observar el problema en el código de partida. Si se usa un Chromium local, `CHROMIUM_EJECUTABLE` admite su ruta, tanto para la línea base como para el código actual. La CI usa el Chromium de Playwright. Cada resultado de axe adjunta infracciones y puntos que requieren revisión; esos puntos no se silencian. Las pruebas no leen ni modifican la base de trabajo.

### Antes y después

- En 42 combinaciones de ruta, tema y estado, la línea base registró 48 incidencias `label-content-name-mismatch`, 30 `page-has-heading-one` y 4 `landmark-unique`. Las cifras cuentan nodos por ejecución, no defectos únicos. También marcó para revisión siete fechas de Evolución con `aria-label` y pares de contraste con fondos degradados.
- La batería incluye 69 pruebas, con 42 combinaciones de ruta, tema y estado, y recorridos de alta o envío en Registro, Contacto, Medicación, Síntomas y Nueva entrada. Al bloquear los controles durante el envío, el foco permanece en el aviso de estado; los casos prueban validación, confirmación y escritura ficticia. No quedaron infracciones de axe en las combinaciones auditadas ni en el diálogo abierto. Las comprobaciones de consola no detectaron errores de la aplicación en el recorrido normal.
- Las marcas y los enlaces mantienen su texto visible en el nombre accesible. Las fechas de Evolución usan texto completo disponible al árbol de accesibilidad y la región de desplazamiento tiene un nombre distinto de «Detalle diario».
- El anillo de la barra claro pasaba de 2,50:1 frente al fondo base a 9,57:1 con el token de navegación; el arreglo H5-01 del propio enlace conserva 8,26:1 sobre el panel claro y 9,27:1 en oscuro, tanto en el texto como en el anillo. El borde de campo claro cambia de `--border-subtle` a `--border-default`: el nuevo `#50827e` alcanza 3,72:1 frente a `#e3f0ee`. El campo enfocado usa `--focus-ring`; Playwright mide por separado texto, borde y foco.
- La gráfica semanal ofrece formas diferenciadas y la tabla del mismo modelo como alternativa. El mínimo de las cuatro series contra la superficie fue 6,64:1 en claro y 6,78:1 en oscuro; para el texto de los ejes, 6,09:1 y 9,69:1. Antes, el dato emergente de Chart.js estaba pintado sobre el lienzo y Escape no lo descartaba. Ahora aparece debajo, sin tapar la gráfica, se puede señalar con el puntero y se mantiene hasta salir de la zona o pulsar Escape. La tabla sigue siendo la alternativa por teclado.
- En una segunda pasada se midieron 90 pares (45 por tema) de texto, iconos, bordes y foco, incluidos los degradados de Inicio, Perfil y las pantallas públicas, y estados normal, hover, activo, foco e inválido. Se compusieron las paradas computadas en sRGB contra los fondos inferiores. Mínimos observados: texto **4,63:1 en claro y 4,58:1 en oscuro**, no textual **3,16:1 y 4,46:1**. La evidencia es de los pares muestreados, no una inspección de cada píxel.
- Con zoom nativo (`chrome.tabs.setZoom`) sobre una ventana de 1280 px, 200 % y 400 % reportaron 640 y 320 px CSS sin desplazamiento horizontal de página. Se comprobaron además **808 posiciones de foco en 52 recorridos** (13 rutas × 2 temas × 2 niveles), con Tab y retorno con Mayús+Tab. Las fechas nativas de Historial y Medicación perdían el contorno al enfocar uno de sus segmentos: ahora conservan el anillo con `:focus-within`. La prueba verifica el contorno computado y la visibilidad del centro de la parte visible del objetivo; no afirma que todo el perímetro quede siempre visible.
- Las casillas de Registro, Contacto y confirmación de tomas pasaron a 24 × 24 px. La prueba de 375 px comprueba cada objetivo visible y, en casillas como las de la leyenda, cuenta su etiqueta asociada como área pulsable.

## Matriz WCAG 2.2 A/AA

**Conforme** indica evidencia en los escenarios descritos. **Pendiente** indica una revisión no completada o una cobertura parcial. **No aplicable** indica que no se encontró ese tipo de contenido o interacción en el alcance revisado.

| Criterio                                            | Resultado    | Justificación                                                                                                                                     |
| --------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.1 Contenido no textual                          | Conforme     | Los iconos de controles acompañan nombres accesibles; la gráfica tiene tabla equivalente.                                                         |
| 1.2.1, 1.2.2, 1.2.3, 1.2.4, 1.2.5 Medios temporales | No aplicable | Las vistas revisadas no incluyen audio ni vídeo.                                                                                                  |
| 1.3.1 Información y relaciones                      | Conforme     | Encabezados, regiones, etiquetas, grupos de formulario y encabezados de tabla verificados.                                                        |
| 1.3.2 Secuencia significativa                       | Conforme     | Orden del DOM, recorrido principal y foco del diálogo verificados.                                                                                |
| 1.3.3 Características sensoriales                   | Conforme     | Instrucciones de campos y controles identificables por texto.                                                                                     |
| 1.3.4 Orientación                                   | Conforme     | La interfaz no bloquea la orientación y se comprueba en anchuras estrechas y amplias.                                                             |
| 1.3.5 Propósito de entrada                          | Conforme     | Nombre, correo, teléfono, fecha de nacimiento y credenciales tienen `autocomplete` apropiado.                                                     |
| 1.4.1 Uso del color                                 | Conforme     | Fecha y estado en texto, indicador activo con forma/borde y gráfica con formas y tabla.                                                           |
| 1.4.2 Control de audio                              | No aplicable | No hay reproducción de audio.                                                                                                                     |
| 1.4.3 Contraste mínimo                              | Conforme     | 90 pares computados y compuestos en ambos temas; los pares de texto muestreados quedaron por encima de 4,5:1.                                     |
| 1.4.4 Cambio del tamaño del texto                   | Conforme     | Se verificó el reflow con zoom nativo del navegador al 200 % en las 13 rutas.                                                                     |
| 1.4.5 Imágenes de texto                             | Conforme     | El contenido se representa como texto nativo; la gráfica tiene alternativa.                                                                       |
| 1.4.10 Reflow                                       | Conforme     | No hay desbordamiento de página en las anchuras probadas; la tabla de dos dimensiones tiene desplazamiento propio.                                |
| 1.4.11 Contraste no textual                         | Conforme     | Bordes, iconos, series y anillos de los estados muestreados alcanzaron 3:1.                                                                       |
| 1.4.12 Espaciado de texto                           | Conforme     | Se aplican los cuatro valores WCAG en el recorrido responsive.                                                                                    |
| 1.4.13 Contenido al pasar el puntero o con foco     | Conforme     | Lectura fuera del lienzo, apuntable, persistente y descartable con Escape.                                                                        |
| 2.1.1 Teclado                                       | Conforme     | Navegación, formularios muestreados, diálogo, reintentos y tabla recorridos.                                                                      |
| 2.1.2 Sin trampas de teclado                        | Conforme     | El diálogo confina el foco y se cierra con Escape; la tabla permite salir con Tab.                                                                |
| 2.1.4 Atajos de caracteres                          | No aplicable | No se añadieron atajos globales de una sola tecla de carácter.                                                                                    |
| 2.2.1 Tiempo ajustable                              | No aplicable | Los procesos revisados no imponen un plazo para introducir datos.                                                                                 |
| 2.2.2 Pausar, detener, ocultar                      | No aplicable | No hay contenido en movimiento automático durante más de cinco segundos.                                                                          |
| 2.3.1 Tres destellos                                | Conforme     | No se observaron destellos ni intermitencias en las transiciones revisadas.                                                                       |
| 2.4.1 Evitar bloques                                | Conforme     | Enlace de salto probado con Tab y Enter sin cambiar el hash.                                                                                      |
| 2.4.2 Página titulada                               | Conforme     | Títulos de documento y encabezados probados al montar, volver y recargar.                                                                         |
| 2.4.3 Orden del foco                                | Conforme     | Pruebas de rutas, cierre de diálogo y recuperación ante errores de lectura.                                                                       |
| 2.4.4 Propósito de enlaces                          | Conforme     | Los enlaces revisados tienen texto contextual y los nombres contienen la etiqueta visible.                                                        |
| 2.4.5 Múltiples vías                                | Pendiente    | La navegación y los accesos contextuales se revisaron, sin inventariar vías alternativas de todas las vistas.                                     |
| 2.4.6 Encabezados y etiquetas                       | Conforme     | Se comprueba la jerarquía y el propósito de los encabezados principales y controles muestreados.                                                  |
| 2.4.7 Foco visible                                  | Conforme     | Anillo probado en claro, oscuro y colores forzados.                                                                                               |
| 2.4.11 Foco no oculto                               | Conforme     | 52 recorridos de teclado con zoom nativo, con indicador presente y objetivo sin ocultación completa en las posiciones medidas.                    |
| 2.5.1 Gestos del puntero                            | No aplicable | No se requieren gestos multipunto.                                                                                                                |
| 2.5.2 Cancelación del puntero                       | Conforme     | Las acciones revisadas usan activación nativa, no `pointerdown`.                                                                                  |
| 2.5.3 Etiqueta en el nombre                         | Conforme     | Se eliminan discrepancias de marcas y acciones; axe y nombres por rol verifican los casos.                                                        |
| 2.5.4 Activación con movimiento                     | No aplicable | No se usa el movimiento del dispositivo como entrada.                                                                                             |
| 2.5.7 Movimientos de arrastre                       | No aplicable | No hay acciones que exijan arrastrar un elemento para operar la app.                                                                              |
| 2.5.8 Tamaño mínimo de objetivos                    | Conforme     | Controles visibles en las 13 rutas a 375 px: 24 × 24 px o etiqueta asociada pulsable; cierre de 44 × 44.                                          |
| 3.1.1 Idioma de la página                           | Conforme     | Documento con `lang=\"es\"`.                                                                                                                      |
| 3.1.2 Idioma de las partes                          | No aplicable | No se encontraron pasajes redactados en otro idioma; nombres propios y datos de usuario no se modifican.                                          |
| 3.2.1 Al recibir el foco                            | Conforme     | En las interacciones probadas, enfocar no cambia la ruta.                                                                                         |
| 3.2.2 Al introducir datos                           | Conforme     | Los cambios revisados actualizan contenido en la vista; no navegan sin activar una acción.                                                        |
| 3.2.3 Navegación coherente                          | Conforme     | Se conserva el orden del menú y su indicación de ruta activa.                                                                                     |
| 3.2.4 Identificación coherente                      | Conforme     | Controles repetidos conservan su texto visible y añaden el registro como contexto.                                                                |
| 3.2.6 Ayuda coherente                               | Pendiente    | Contacto está disponible en navegación móvil y vistas de acceso; falta comprobar la posición relativa de mecanismos de ayuda en todo el conjunto. |
| 3.3.1 Identificación de errores                     | Conforme     | Contacto anuncia errores con texto y `aria-invalid`; lectura fallida y recuperación probadas.                                                     |
| 3.3.2 Etiquetas o instrucciones                     | Conforme     | Etiquetas y referencias verificadas; el mensaje de Contacto expone el requisito de longitud.                                                      |
| 3.3.3 Sugerencia ante errores                       | Conforme     | Instrucciones de formato y condiciones de validación visibles en los campos examinados.                                                           |
| 3.3.4 Prevención de errores de datos                | Pendiente    | Existen confirmaciones de borrado y edición; falta probar la prevención en todos los flujos de persistencia.                                      |
| 3.3.7 Entrada redundante                            | Pendiente    | Contacto reutiliza los datos recordados; falta examinar flujos completos para descartar reintroducción innecesaria.                               |
| 3.3.8 Autenticación accesible                       | Conforme     | Acceso simulado sin CAPTCHA ni acertijos, compatible con autocompletado y entrada de texto.                                                       |
| 4.1.2 Nombre, función, valor                        | Conforme     | Árbol por roles, ARIA, etiquetas, controles nativos e IDs comprobados.                                                                            |
| 4.1.3 Mensajes de estado                            | Conforme     | Orca/Firefox verbalizó carga, error y vacío en Historial y confirmación de envío en Contacto en los escenarios reproducidos.                      |

## Límites operativos

### Comprobación con Orca/Firefox

Se usaron Firefox 162 y Orca 50, en un escritorio Xvfb aislado con su propio
bus D-Bus y registro AT-SPI. Firefox se dirigió con GeckoDriver 0.36. Para
reproducir la prueba, abrir Contacto con un perfil de prueba, cargar una
sesión ficticia, usar una respuesta 503 en `entradasDiarias` y reintentar
con `[]` y `X-Total-Count: 0`. En Contacto, enviar datos ficticios a una
respuesta POST 201. En el registro de `orca --debug --debug-file …` comprobar
las líneas `SPEECH DISPATCHER: Speaking`; distinguirlas de los eventos de
AT-SPI y del resultado visual.

Antes, Orca clasificó los avisos expuestos por Firefox con `role="status"`
como actualizaciones de interfaz (`UI_UPDATE`), aunque registró los cambios.
Los avisos se conservan en su posición y ahora usan `aria-live="polite"`
y `aria-atomic="true"` explícitos; el contador de caracteres de Contacto
es texto ordinario, no una región viva. Se registraron «No se pudo cargar el
historial…», «Cargando…», «0 registros», «Guardando el mensaje…» y
«Tu mensaje se ha guardado correctamente» como texto enviado al sintetizador.
En una pasada, Orca repitió el aviso de guardado al coincidir su anuncio con
el foco que recibe el párrafo durante el envío. El resultado corresponde a
estos recorridos, no a todas las combinaciones de lector y navegador.

La trazabilidad externa en Langfuse queda pendiente: no se encontró una
integración disponible para Syntia. Issue, hashes, resultados de PR y
artefactos de CI documentan el trabajo técnico.
