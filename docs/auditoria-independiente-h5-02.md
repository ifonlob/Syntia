# Auditoría independiente final — H5-02

Candidato inicialmente auditado: `04b920e68f903f02a65ddf7ad7dc751a6cc80187` (PR #43). Correcciones de auditoría: `21f5284395d8a635380b6944e4d83a4242708cbf`. Este informe se incorpora después; el SHA final de la rama es el que muestre GitHub en la PR.

Método: worktree aislado en ese SHA, instalación limpia con `npm ci`, batería existente, lectura adversarial del código y sondas nuevas de teclado, paginación, reintento de búsqueda, separación entre cuentas y borrado de cuenta. No se modificó el `db.json` local del área de trabajo principal.

## Requisitos

| Área                                                                   | Resultado                                                                                                                                                                           |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2.4.5 Múltiples vías                                                   | Conforme en los escenarios reproducidos: menú, marca, accesos contextuales a Nuevo registro y Mensajes, URL directa e historial.                                                    |
| 3.2.6 Ayuda coherente                                                  | Conforme en los escenarios reproducidos: «Ayuda y contacto» tras la navegación principal en escritorio y móvil, y en el pie de acceso; en Contacto hay enlaces a Inicio y Mensajes. |
| 3.3.4 Prevención de errores                                            | Conforme en los recorridos probados: confirmaciones, validación, duplicado de entrada, edición sin cambios, fallo parcial y reintento.                                              |
| 3.3.7 Entrada redundante                                               | Conforme en los recorridos probados: perfil e entrada precargados, duplicado que muestra la entrada existente y Contacto reutilizado por invitado/cuenta.                           |
| Contraste, foco con zoom, gráfica, diálogos, formularios, SPA y reflow | Sin nuevos defectos reproducidos tras las correcciones; se mantiene el alcance descrito en [la matriz](accesibilidad-hito5.md).                                                     |

## Pruebas y falsos positivos

- Candidato original, entorno limpio: ESLint, Prettier y **80/80** pruebas Playwright superadas.
- Sondas de auditoría sobre el candidato: **3 fallos reproducidos** de foco (abajo). Tras corregirlos y añadir separación entre cuentas: **4/4**.
- Batería corregida: **84/84** pruebas superadas en el worktree.
- Cada prueba recibe un contexto y un doble de API propios. El usuario ficticio se clona en cada preparación. Se reforzó el doble para aplicar `PUT` y `_sort/_order`; antes, una restauración por `PUT` podía pasar sin aplicarse.
- Limitaciones de evidencia: el zoom comprueba el centro visible del objetivo enfocado, no todo su perímetro; axe deja pares sobre degradados como «revisar»; la API interceptada no sustituye `json-server`; Orca se verificó en los recorridos documentados, no en todas las combinaciones.

## Hallazgos corregidos

| Severidad        | Hallazgo                                                                                                                   | Corrección                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Media            | Al paginar Historial, ambos botones se deshabilitan durante la carga y el foco quedaba en el documento.                    | Tras cargar otra página, el foco va al indicador «Página X de Y» si la paginación sigue visible.                      |
| Media            | Al reintentar la comprobación de fecha, el botón se deshabilita durante la búsqueda y el foco quedaba en el documento.     | El foco va al título del resumen durante la búsqueda y después al título visible o al primer campo si no hay entrada. |
| Media            | Al iniciar el borrado de cuenta se deshabilitaba el botón enfocado y el foco quedaba en el documento durante la operación. | El foco se mueve antes al aviso «Eliminando la cuenta…»; tras un fallo vuelve al botón.                               |
| Baja (evidencia) | El doble de API ignoraba `PUT` y el orden `_sort/_order`.                                                                  | El doble sustituye con `PUT` y ordena antes de paginar.                                                               |

## Langfuse y veredicto

No se encontró integración de Langfuse configurada ni autorizada en el repositorio. Según `AGENTS.md`, la trazabilidad en Langfuse solo aplica si esa integración existe; queda registrado como limitación no bloqueante, con issue, hashes, PR y artefactos de CI como trazabilidad técnica.

**Veredicto: GO para integrar la PR #43 tras superar la CI del commit corregido.** Esta auditoría no fusiona la PR ni cierra la issue #42. No declara conformidad WCAG completa más allá de los escenarios y límites descritos.
