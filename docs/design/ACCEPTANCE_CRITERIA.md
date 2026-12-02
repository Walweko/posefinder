# Pose Finder · Criterios de aceptación v1.0

Cada criterio debe registrarse como aprobado, fallido, bloqueado o no aplicable, con evidencia (comando, captura, prueba o resultado). No marcar aprobado por inspección estática cuando exige ejecución.

| ID | Criterio verificable | Evidencia |
|---|---|---|
| B01 | Arranque documentado en entorno limpio con dependencias compatibles y rutas reales | Comandos/logs y versiones |
| B02 | Tres flujos verificados con medios/peso/índice autorizados | Resultados y tiempos; fixtures diferenciados |
| V01 | Paleta, tipografía, bordes y espaciado conforme a tokens | CSS y capturas |
| V02 | Tres espacios claramente diferenciados, estética monocromática, visor dominante en editor | Capturas 1440×900 y 1280×720 |
| V03 | Todo texto visible en español, salvo nombre propio e identificadores técnicos necesarios | Revisión de pantallas y estados |
| V04 | Sin overflow horizontal global a 1024×768 y 390×844; paneles accesibles | Playwright y capturas |
| V05 | Mockups usados como referencia de composición, sin controles ficticios ni datos inventados | Comparativa visual razonada |
| F01 | Navegar entre espacios no pierde pose, consulta ni resultados | Prueba de navegación |
| F02 | Presets, articulaciones, arrastre, sliders, bloqueo, espejo, reset y cámara mantienen comportamiento acordado | Pruebas de edición |
| F03 | Misma pose/cámara genera la misma proyección 2D y ranking del baseline dentro de tolerancia documentada | Fixtures y comparación numérica |
| F04 | Deshacer/rehacer agrupa gestos; nueva edición invalida redo; atajos no afectan campos | Prueba manual/automatizada |
| F05 | Exportar/importar JSON conserva pose y bloqueos; entrada inválida no muta estado | Round-trip y casos negativos |
| F06 | Las tres modalidades muestran carga, vacío, error y resultado real | E2E y fixtures de estados |
| F07 | Respuestas obsoletas no reemplazan resultados de otra consulta/modalidad | Prueba de concurrencia |
| F08 | Comparador conserva snapshot original aunque se edite después | Prueba de estado |
| F09 | Overlay usa vista ganadora y espejo correctos; puntos ausentes no se inventan | Fixtures de recorte/espejo/oclusión |
| F10 | Video salta al timestamp seleccionado; no muestra progreso ficticio | Prueba con clip compatible |
| M01 | Similitud etiquetada como escala derivada, no probabilidad; ángulo en grados | Capturas y fórmula |
| M02 | Cobertura direccional y distancia compuesta correctas; valores faltantes visibles como no disponibles | Contratos y pruebas |
| M03 | No se presenta reconstrucción o comparación humana 3D como funcionalidad real | Revisión textual y visual |
| A01 | Controles operables por teclado, foco visible, nombres y etiquetas asociados | Recorrido teclado y auditoría |
| A02 | Texto normal 4.5:1, grande 3:1 y controles esenciales 3:1 | Medición de contraste |
| A03 | Carga/error/resultados anunciados; reduced-motion respetado | Pruebas DOM y configuración |
| A04 | Fallo WebGL no inutiliza búsqueda por foto | Simulación de error |
| Q01 | API existente conserva compatibilidad; extensiones documentadas y validadas | Pruebas de contrato |
| Q02 | No regresión significativa de rendimiento según baseline; umbrales fijados tras medir | Tiempos comparables, hardware y configuración |
| Q03 | No exposición de rutas arbitrarias, medios o pesos por nuevas rutas estáticas | Pruebas de rutas |
| Q04 | Licencias/procedencia de activos y medios documentadas antes de publicación | Inventario |

## Evidencia final requerida
Capturas de los tres espacios, estados de error/carga/vacío, comparación overlay, tamaños objetivo, comandos de prueba, resultado por criterio, diferencias respecto de mockups justificadas y lista de pendientes. La ausencia de peso o índice bloquea la validación real de inferencia, no autoriza simularla como aprobada. No usar una captura atractiva como sustituto de la validación funcional.
