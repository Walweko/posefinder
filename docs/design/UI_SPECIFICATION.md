# Pose Finder · Especificación de interfaz v1.0

Base: auditoría técnica y alcance aprobado. Referencias visuales en `references/`. Español en todo el contenido visible. Desktop-first, aplicación local. No Figma.

## Shell común
Barra superior: Pose Finder | Espacio de trabajo | Editor de poses | Comparador. Estado de servicio/índice cuando sea accionable. Mantener una sola escena Three.js y un estado de pose compartido; navegación por hash o estado equivalente sin recarga. Si se usa hash, soportar Atrás/Adelante. En paneles secundarios, colapsar sin perder estado. No inventar cuenta, nube, colecciones, catálogo global ni seguimiento en vivo.

## 1. Espacio de trabajo
Referencia: `workspace.png`.
- Izquierda: modalidad «Maniquí», «Fotografía», «Video»; biblioteca de presets disponibles, sugerencias por categoría (no filtro de galería). En fotografía/video, carga accesible y vista previa.
- Centro: visor 3D dominante para maniquí y video; en fotografía, imagen consultada y vista anotada cuando llegue respuesta. Controles de órbita, vistas frente/lado/espalda y zoom. Resultados en panel inferior o rejilla ampliable que no tape el visor.
- Derecha: opciones de búsqueda, vista actual/múltiples vistas (solo maniquí y video), espejo; tolerancia de video según valores existentes 15°/22°/30°. Acción principal «Buscar poses similares»; para video «Buscar en video». Mostrar únicamente opciones realmente aplicables.
- Resultados: miniatura, rango, similitud derivada, ángulo, cobertura y distancia cuando estén disponibles, indicación de espejo y origen si existe. Mantener orden de ranking del backend. Seleccionar resultado habilita «Comparar». Video: timestamp, reproductor y salto a fotograma; no confundir búsqueda con seguimiento temporal.
- Estados: sin consulta, listo, buscando, resultados, sin coincidencias, error, servicio no disponible. La carga de video es indeterminada mientras el servidor no exponga progreso. No prometer cancelación del trabajo del servidor.

## 2. Editor de poses
Referencia: `pose-editor.png`.
- Izquierda: biblioteca visual con presets y sugerencias reales; lista de articulaciones. Opciones de guardar/importar/exportar JSON.
- Centro: visor dominante, herramientas de selección, órbita y restablecimiento de cámara. Marcadores de articulación y esqueleto activable. Mantener el rig procedural; mejora visual de geometrías sin alterar pivotes.
- Derecha: inspector de articulación seleccionada, Pitch/Roll/Yaw con etiquetas españolas («Inclinación», «Alabeo», «Giro») y nombres técnicos secundarios cuando ayuden; valores en grados, límites coherentes con el rig, bloqueo, espejo y restablecer pose. No inventar límites anatómicos: documentar los reales y cualquier ajuste aprobado.
- Barra de acciones: Deshacer, Rehacer, Guardar pose, Buscar con esta pose. Estado de cambios no guardados. Sin timeline de animación: edición de poses estáticas.

## 3. Comparador
Referencia: `comparison-view.png`.
- Izquierda: instantánea de consulta y lista de coincidencias de esa búsqueda. No sustituir la consulta al editar el maniquí después.
- Centro: consulta y referencia lado a lado; controles de escala/encuadre cuando sean implementables. Modo «Superposición 2D» con puntos alineados, líneas diferenciadas (continua/discontinua) y leyenda. La comparación es de proyecciones 2D; no reconstruye profundidad.
- Derecha: similitud (indicador derivado del ángulo, no confianza del modelo), ángulo medio, cobertura, distancia compuesta, vista ganadora, espejo y fuente cuando disponibles. Usar «No disponible» si faltan campos. No calcular métricas inexistentes ni mostrar confianza inventada.
- Video: reproductor/línea de tiempo y fotogramas seleccionables, con timestamps estimados. La fase de overlay requiere exponer puntos del frame y persona elegida. No reutilizar una miniatura anotada como si contuviera coordenadas exactas.

## Contratos y estados
| Modalidad | Ruta existente | Salida principal |
|---|---|---|
| Maniquí → galería | POST /api/buscar | Ranking, distancia, ángulo, cobertura, vista, espejo |
| Foto → galería | POST /api/imagen | Ranking, preview anotada, personas utilizables |
| Maniquí → video | POST /api/video | Frames, timestamps, ángulo, similitud, vista, espejo |
| Estado | GET /api/estado | Disponibilidad y número de referencias |

Conservar contratos existentes. Para overlay y métricas faltantes, extensión aditiva y documentada: puntos X/Y/confianza, geometría de imagen/recorte, transformación espejo, vista de consulta y versión de índice; en video identificar persona coincidente. No crear una API nueva sin documentar su necesidad. Los porcentajes se derivan del ángulo (escala actual 60°); el ranking usa distancia compuesta, no porcentaje.

## Tamaños objetivo
1440×900: tres paneles completos; 1280×720: colapso de paneles opcional; 1024×768: inspector colapsable; 390×844: una columna, controles y resultados accesibles, sin exigir paridad de comodidad con desktop. Verificar textos españoles largos, errores y listas vacías.
