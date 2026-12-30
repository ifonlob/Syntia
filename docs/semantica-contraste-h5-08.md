# H5-08 — Semántica y contraste

[Issue #54](https://github.com/ifonlob/Syntia/issues/54). Base `hito5@51f7664c95e52580d9c26e7ed04c1082726a1a25`. Referencias: [WCAG 2.2](https://www.w3.org/TR/WCAG22/) y [auditoría H5-02](accesibilidad-hito5.md). Los resultados corresponden a los escenarios indicados.

## Plan, aceptación y error

1. Reutilizar la matriz de rutas de H5-02 y los recorridos de H5-03 a H5-07. Revisar resultados de axe, árbol, nombres y estilos computados. Una infracción o un resultado incompleto no equivale automáticamente a una conformidad o un incumplimiento.
2. Reproducir y corregir los defectos acreditados. Durante una lectura de Mensajes debe exponerse el anuncio fuera del contenido ocupado; al devolver un `503`, debe quedar una región de error con nombre, descripción y acción disponible, sin una carga residual.
3. Contrastar con la revisión independiente; comprobar clon limpio, inventario acumulado y SHA exacto de CI. Las PR apiladas conservan el job de Accesibilidad con sus dos ramas base explícitas y el mismo checkout del HEAD.

## Criterio × vista × estado × evidencia

| WCAG 2.2                   | Vista                                                                                | Estado revisado                                    | Evidencia                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1.1.1, 1.3.1, 2.4.6, 4.1.2 | Inicio, Historial, Medicación, Mensajes, Nueva entrada, Perfil, Síntomas y Evolución | Habitual y vacío, claro y oscuro                   | `accesibilidad.spec.mjs`: h1 único, jerarquía, referencias ARIA, axe y muestras de árbol                                                         |
| 1.3.1, 2.4.4, 3.3.2, 4.1.2 | Contacto, Login, Registro, Editar perfil, 404                                        | Habitual, claro y oscuro                           | `accesibilidad.spec.mjs`: enlaces, etiquetas, descripciones, estructura y axe                                                                    |
| 1.4.1, 1.4.11, 4.1.2       | Navegación principal, Historial                                                      | Página actual, claro, oscuro y colores forzados    | `semantica-contraste.spec.mjs`: `aria-current`, marca computada y subrayado alternativo                                                          |
| 1.4.3, 1.4.11              | Inicio, Perfil, Contacto, Login, Registro y gráfica semanal                          | Reposo, hover, activo, foco, inválido; ambos temas | `presentacion.spec.mjs`: luminancia de colores computados, capas y paradas; mínimo conservador en degradados                                     |
| 1.3.1, 3.3.1, 4.1.3        | Mensajes                                                                             | GET retenido → HTTP 503; ambos temas               | `semantica-contraste.spec.mjs`: árbol de ambos estados, región de error descrita, limpieza de `aria-busy`, axe en error                          |
| 1.3.1, 4.1.2, 4.1.3        | Detalle de Historial, errores de formulario, alta, carga, vacío y recuperación       | Estados interactivos                               | `interaccion.spec.mjs`, `errores-http.spec.mjs`, `estados-carga.spec.mjs`, `estados-vacios.spec.mjs`; alcances de foco y reflow en H5-09 y H5-10 |

## Medición reproducible

En claro, la marca de 3 px del enlace actual usaba `rgb(240, 120, 94)` sobre `rgb(29, 98, 101)`: **2,53:1**. Al reutilizar `--accent-mark` (`rgb(246, 160, 140)`), pasa a **3,46:1** sobre el mismo fondo estable. En oscuro la pareja de tokens se conserva. El icono tiene su propio contraste y ya se comprobaba; el texto conserva el nombre accesible. En colores forzados se pierde la sombra que dibuja la franja, por lo que un subrayado diferencia el enlace actual sin desactivar los colores del sistema.

El umbral usado es 4,5:1 para texto normal, 3:1 para texto grande y para la señal visual no textual aplicable. Bordes puramente decorativos y controles inactivos se distinguen de los límites necesarios para reconocer un control activo. Las formas de la gráfica y la tabla acompañan al color; en Inicio las barras de actividad tienen alturas distintas y texto por día para tecnologías de asistencia.

El artefacto de H5-07 conserva las 42 ejecuciones de axe de la base: cero infracciones y 14 ejecuciones con `color-contrast` para revisión. Los 90 pares ya medidos en los degradados muestran mínimos de 4,63:1 y 4,58:1 para texto y de 3,16:1 y 4,46:1 para componentes, en claro y oscuro respectivamente. En la revisión manual de estilos computados se compusieron las paradas sobre los fondos para muestras adicionales: enlace del último registro 6,02:1 / 5,27:1, texto de sesión en Contacto 10,70:1 / 13,15:1, enlace de registro en Login 6,64:1 / 6,85:1 y enlace de ayuda en Registro 6,02:1 / 5,27:1. Son pares muestreados, incluido el peor fondo compuesto de cada muestra; los avisos de revisión se conservan en los artefactos.

## Auditoría independiente y regresiones

La auditoría en Chromium examinó formularios, errores, modal y gráfica con una API ficticia. La ayuda «Ej.: cansancio» del buscador usaba un gris de agente de usuario: **4,61:1 en claro y 3,15:1 en oscuro**; ahora usa el token de texto auxiliar y se comprueba en reposo, hover y foco. Se añadió contorno a los reintentos de Evolución: la silueta previa llegaba a **1,09:1** en claro. Las series y etiquetas de la gráfica conservan sus pares medidos. Las líneas de rejilla son auxiliares: las marcas, series, valores de ejes y tabla contienen la información.

Playwright y el árbol de Chromium reprodujeron un teléfono simultáneamente opcional y obligatorio, una dosis de solo lectura anunciada como obligatoria y un `banner` dentro del diálogo. Se corrigieron los atributos nativos y el contenedor interno del modal. El error de condiciones de Registro ahora actualiza una región `polite` asociada al campo; el test confirma la descripción y el atributo, no el audio. Evolución solo solicita Chart.js después de obtener registros y oculta su aviso de error mientras no esté disponible la tabla de la semana: un fallo simultáneo ya no ofrece consultar una tabla sin filas. Se conserva la regresión de H5-06 que verifica la tabla y el reintento tras el timeout de Chart.js.

## Límites

La suite automatizada y los árboles no equivalen a conformidad completa ni a una prueba auditiva. Orca 50.3 y Firefox están instalados, pero no se dispone del entorno aislado Xvfb/GeckoDriver usado en H5-02. El informe anterior conserva la evidencia de audición de esa versión; no se atribuye esa locución a este SHA.

Se conservan los límites de H5-03 a H5-07: causa de `ERR_NETWORK_CHANGED` sin confirmar, arranque dependiente del documento y su script, sesión simulada, diarios limitados a la vista montada y escrituras inciertas sin reenvío. `minimatch@11.0.8` con aviso moderado en la cadena de desarrollo y `connect-pause@0.1.1` obsoleto; dependencias intactas. Langfuse sin verificar y Parte 3 del enunciado pendiente.
