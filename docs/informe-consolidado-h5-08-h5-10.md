# Informe consolidado — H5-08, H5-09 y H5-10

Cadena apilada sin fusionar en `hito5`, que permanece en `51f7664c95e52580d9c26e7ed04c1082726a1a25`.

| Incremento                    | Issue                                              | PR (base)                                                     | SHA                                                                            | Pruebas acumuladas | Veredicto  |
| ----------------------------- | -------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------ | ---------- |
| H5-08 Semántica y contraste   | [#54](https://github.com/ifonlob/Syntia/issues/54) | [#57](https://github.com/ifonlob/Syntia/pull/57) (`hito5`)    | `69c039de32cb87cbf864503b1618f9c4594c0dac`                                     | 195/195 clon y CI  | GO técnico |
| H5-09 Foco, teclado y modales | [#55](https://github.com/ifonlob/Syntia/issues/55) | [#58](https://github.com/ifonlob/Syntia/pull/58) (`feat/54…`) | `735f964f35a37abf2549e320939b18121b03810a`                                     | 207/207 clon y CI  | GO técnico |
| H5-10 Responsive y movimiento | [#56](https://github.com/ifonlob/Syntia/issues/56) | [#59](https://github.com/ifonlob/Syntia/pull/59) (`feat/55…`) | Este informe se añade sobre el anterior; el SHA exacto es el del HEAD de la PR | 220/220 clon y CI  | GO técnico |

Las tres PR conservan el workflow Accesibilidad con el checkout verificado contra el SHA del HEAD. Ninguna se ha fusionado; la integración requiere la defensa conjunta superada y autorización expresa posterior.

## Matriz criterio × vista × estado × evidencia

| WCAG 2.2                           | Alcance                                                                          | Evidencia principal                                                                                                                                                                                              |
| ---------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.1, 1.3.1, 2.4.6, 4.1.2         | Las 13 rutas, claro/oscuro, habitual y vacío; formularios y error de Mensajes    | axe sin infracciones en 42 combinaciones de H5-02; árbol y roles en `semantica-contraste.spec.mjs`; botones contextuales de Historial/Mensajes                                                                   |
| 1.4.1, 1.4.3, 1.4.11               | Navegación, degradados, gráfica, campos y estados interactivos                   | Marca actual 2,53→3,46:1 (7,13:1 oscuro) y subrayado en colores forzados; buscador 4,61/3,15→6,09/8,17:1; borde de reintento 4,13:1; 90 pares previos con mínimos 4,63/4,58:1 (texto) y 3,16/4,46:1 (no textual) |
| 2.1.1, 2.4.1, 2.4.3, 2.4.7, 2.4.11 | Salto, SPA, formularios, modal, paginación, borrados, reintentos y zoom 200/400% | `interaccion`, `auditoria`, `zoom` y `foco-teclado`: destinos, Tab/Mayús+Tab, Escape, restauración y guardas frente a respuestas tardías                                                                         |
| 2.5.8                              | Las 13 rutas                                                                     | Objetivos ≥24×24 px a 320 y 375 px, con etiqueta en casillas                                                                                                                                                     |
| 1.3.4, 1.4.4, 1.4.10, 1.4.12       | 320 px vertical, 667 px horizontal, tablet y escritorio; zoom                    | `responsive-movimiento` y `presentacion`: sin desplazamiento de página; tabla solo en su región                                                                                                                  |
| 2.2.2, 2.3.1, 2.3.3                | Movimiento reducido en todas las rutas                                           | Duraciones 0, animaciones solo con `no-preference`, scroll automático y `transform: none` al hover/activo                                                                                                        |

Informes por incremento: [H5-08](semantica-contraste-h5-08.md), [H5-09](foco-teclado-h5-09.md), [H5-10](responsive-movimiento-h5-10.md). Auditorías independientes reproducidas con Chromium en los tres incrementos; las correcciones se verificaron con regresiones deterministas.

## Limitaciones

- Automatización en Chromium y árbol de accesibilidad: no acreditan conformidad WCAG completa. Orca/Firefox están instalados sin el entorno aislado Xvfb/GeckoDriver de H5-02; no se atribuye locución de estos SHA.
- Durante dos corridas locales completas aparecieron `ERR_NETWORK_CHANGED` al montar vistas y un timeout del recorrido extenso de zoom bajo contención. Los casos pasaron aislados, y el clon limpio y la CI de cada SHA terminaron en verde. La causa de `ERR_NETWORK_CHANGED` sigue sin confirmar.
- `minimatch@11.0.8` (transitiva de desarrollo de ESLint) mantiene un aviso moderado y otro de severidad baja; `npm audit --omit=dev` reporta 0. `connect-pause@0.1.1` sigue obsoleto en `json-server`. Dependencias sin cambios.
- Persisten los límites de arranque dependiente del documento/script, sesión simulada, diarios limitados a la vista montada y escrituras inciertas sin reenvío automático. El alta de síntomas necesita categorías del catálogo inicial. Langfuse sin verificar y Parte 3 del enunciado pendiente. H5-11 no iniciado.
