# H5-10 — Responsive y movimiento reducido

[Issue #56](https://github.com/ifonlob/Syntia/issues/56). Base apilada: [H5-09 · PR #58](https://github.com/ifonlob/Syntia/pull/58), `735f964f35a37abf2549e320939b18121b03810a`.

## Plan, aceptación y error

1. Reutilizar reflow con espaciado de texto, zoom nativo 200/400% y objetivos de H5-02. Explorar 320 px vertical, 667 px horizontal, tablet y escritorio en las 13 rutas, estados habituales y vacíos.
2. Comprobar que ninguna página se desplaza horizontalmente, que la tabla ancha solo se desplaza en su región, que el diálogo cabe en el viewport y que el foco permanece visible. Con movimiento reducido no debe haber animaciones, transiciones con duración ni desplazamientos al hover.
3. Contrastar la auditoría independiente; validar clon limpio y CI del SHA exacto. La identidad visual, ITCSS, BEM y tokens se conservan.

## Criterio × vista × estado × evidencia

| WCAG 2.2                             | Vista                           | Estado revisado                                        | Evidencia                                                                                                                        |
| ------------------------------------ | ------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| 1.3.4, 1.4.10                        | Las 13 rutas                    | 320×640, 667×375, 768×1024 y 1024×768                  | `responsive-movimiento.spec.mjs`: desplazamiento de página ≤1 px y ningún control fuera del viewport                             |
| 1.4.10, 1.4.12                       | Las 13 rutas                    | 320–1440 px con espaciado de texto WCAG                | `presentacion.spec.mjs`                                                                                                          |
| 1.4.4, 2.4.11                        | Las 13 rutas                    | Zoom nativo 200% y 400%, Tab y Mayús+Tab               | `zoom.spec.mjs`                                                                                                                  |
| 2.5.8                                | Las 13 rutas                    | Objetivos visibles a 320 px (casillas por su etiqueta) | `responsive-movimiento.spec.mjs`; a 375 px en `presentacion.spec.mjs`                                                            |
| 1.4.10                               | Evolución                       | Tabla ancha a 320 px                                   | Región con nombre, `tabindex=0` y desplazamiento interno; desplazamiento de página 0                                             |
| 1.4.10, 2.1.1, 2.4.11                | Historial                       | Diálogo a 320×640 y 667×375                            | Rect dentro del viewport, foco en Cerrar, Tab/Mayús+Tab, cierra con Enter                                                        |
| 2.3.3 (práctica AAA aplicada), 2.2.2 | Inicio y navegación             | Movimiento reducido: duración computada y hover        | `responsive-movimiento.spec.mjs`: sin animaciones ni transiciones >0, `scroll-behavior: auto`, `transform: none` al hover/activo |
| 2.3.1                                | Spinner y aparición de tarjetas | Movimiento reducido y colores forzados                 | Animaciones solo con `prefers-reduced-motion: no-preference`; gráfica con `animation: false`                                     |

## Hallazgo y corrección

Con movimiento reducido las duraciones ya eran `0s` mediante tokens, pero las reglas de hover y activo seguían aplicando `transform` de forma instantánea (p. ej. `matrix(1, 0, 0, 1, 2.4, 0)` en el enlace actual). Se añadió una regla única al final de la última capa de componentes que pone `transform: none` en los selectores con desplazamiento al hover/activo. La primera ubicación, en la capa genérica, perdía frente a las reglas de componentes; la regresión lo confirmó antes de recolocarla.

## Auditoría independiente y regresiones

Chromium reprodujo que el contenido enfocado del diálogo quedaba recortado por el propio diálogo y que el botón de cerrar desaparecía al desplazar el contenido, especialmente a 320 px y en horizontal. Ahora el diálogo es una columna flex solo cuando está abierto: la cabecera queda fuera del desplazamiento y `#contenido-detalles` concentra el scroll. Las regresiones desplazan el contenido al fondo en 320×640 y 667×375 y comprueban la cabecera y la región dentro del diálogo.

También se reprodujo que, al tabular hasta un campo pegado al borde inferior, el contorno quedaba fuera del viewport. Los campos de formulario reservan `scroll-margin-block: 1rem`; la regresión llega con Tab real hasta `#entrada-fecha` a 1024×768 y comprueba el margen y el espacio para el contorno. Ampliar esa reserva a enlaces y botones interfería con la barra lateral en el recorrido de zoom, por lo que se limitó a campos editables. En la tabla de Evolución no hubo desbordamiento de página; la columna fija ocupa parte del ancho visible a 320 px, limitación documentada sin cambiar el modelo de datos.

## Límites

Las mediciones son de Chromium automatizado y del zoom nativo del navegador; no equivalen a conformidad WCAG completa ni a contraste con lectores de pantalla. Orca/Firefox están instalados sin el entorno aislado Xvfb/GeckoDriver de H5-02; no se atribuye locución de este SHA. Persisten los límites conocidos: causa de `ERR_NETWORK_CHANGED` sin confirmar, aviso moderado de `minimatch` en desarrollo, `connect-pause` obsoleto en la API simulada, arranque dependiente del documento, sesión simulada, diarios en la vista montada, escrituras inciertas sin reenvío, Langfuse sin verificar y Parte 3 del enunciado pendiente. H5-11 queda fuera.
