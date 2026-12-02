# Pose Finder · Plan de implementación v1.0

## Regla de trabajo
ChatGPT define diseño; Codex implementa y verifica mediante skills disponibles y Playwright. Sin Figma. Usar una rama de rediseño y mantener cambios revisables. No migrar framework, cambiar modelo, ranking, dataset o contratos existentes sin justificación y aprobación. No hacer push por defecto. Referencia técnica: `TECHNICAL_AUDIT.md`; verificar HEAD y diferencias antes de actuar.

| Fase | Entregables | Puerta de salida |
|---|---|---|
| 0. Línea base | Entorno reproducible, pesos/índice autorizados, pruebas de los 3 flujos, capturas y métricas | Baseline registrado o bloqueos explícitos |
| 1. Shell y tokens | CSS tokens, navegación, componentes y estados accesibles | Capturas 1440×900 y responsive; sin regresión |
| 2. Modularización | Rig/escena, proyección, estado, cliente API, resultados, editor | Paridad de puntos y ranking |
| 3. Espacio de trabajo | Tres modalidades, presets, resultados, identidad de consulta | Flujos funcionales y carreras controladas |
| 4. Editor | Visor, inspector, historial, JSON, mejora visual | Edición y round-trip de JSON verificados |
| 5. Comparador básico | Snapshot, comparación lado a lado, métricas disponibles | Vista/espejo/consulta correctos |
| 6. Overlay | Extensión aditiva API y alineación 2D | Fixtures de espejo, oclusión, recorte y video |
| 7. QA | Pruebas visuales, accesibilidad y regresión | Criterios de aceptación y reporte de pendientes |

## Fase 0 detallada
Identificar Python y entorno reales. Auditoría indica objetivo 3.11, Flask sin pin y SciPy no declarado directamente; determinar versiones compatibles antes de modificar manifiesto. Confirmar ruta y SHA del peso, índice y catálogo. No descargar o publicar datos/pesos sin autorización y licencias. Ejecutar servidor con `python src/server.py --indice RUTA/indice_poses.json --pesos RUTA.pt` (rutas reales requeridas). Verificar maniquí, foto, video y endpoints; registrar resultados, tiempos, proyecciones 17×3, ranking y capturas. Si no hay medios reales, usar fixtures sintéticos etiquetados únicamente para pruebas de interfaz/contratos; no confundirlos con E2E de inferencia.

## Arquitectura propuesta (nombres orientativos)
```text
app/
  index.html
  styles.css
  app.js                  # inicialización
  modules/
    state.js              # estado y snapshots
    scene.js              # Three.js, cámara y rig
    projection.js         # consultas 2D existentes
    editor.js             # inspector e historial
    persistence.js        # JSON versionado
    api.js                # fetch e identidad de consulta
    results.js            # tarjetas y estados
    comparison.js         # comparación y overlay
    navigation.js         # shell y espacios
src/
  server.py
  buscador_poses.py
  buscador_video.py
```
El servidor auditado permite servir solo archivos específicos: ampliar de forma segura el servicio de módulos estáticos si se adopta esta estructura, con rutas acotadas al directorio app, sin traversal ni exposición de datos. Mantener Three.js r169 inicialmente. No introducir npm/framework por defecto. Aislar fallo WebGL para que búsqueda por foto siga disponible. Evitar instancias duplicadas de renderer y liberar recursos cuando corresponda.

## Pruebas
Regresión de proyección (misma pose/cámara → mismos puntos dentro de tolerancia numérica documentada), búsqueda (mismo índice/peso → ranking y métricas equivalentes), edición, navegación, solicitudes fuera de orden, archivos inválidos, ausencia de WebGL, carga indeterminada, importación/exportación, espejo y overlay. Capturas de cada espacio con datos representativos a tamaños objetivo. Usar skills de frontend, web-design-guidelines y Playwright si instaladas; registrar las que realmente se usaron.

## Dependencias y alcance excluido
No reconstrucción 3D humana, tracking en tiempo real, catálogo completo, cuentas, despliegue remoto ni trabajos asíncronos en esta versión. Progreso granular/cancelación real requieren arquitectura aparte. Malla skinned/IK avanzada no obligatoria: preservar rig y validar equivalencia. Datos y derechos, dispositivos reales y tolerancias de rendimiento quedan pendientes de confirmación en fase 0.
