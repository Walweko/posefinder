# Pose Finder · Patrones de interacción v1.0

## Estado y navegación
Un estado compartido de pose (rotaciones del rig, bloqueos, articulación seleccionada), cámara, modalidad y resultado de consulta. Separar estado editorial mutable de instantánea inmutable de búsqueda. Al navegar conservar ambos. Al abrir Comparador restaurar foco en encabezado o panel activo; botón de retorno a resultados.

## Edición
- Click en articulación selecciona; drag conserva comportamiento del rig existente. Sliders y campos numéricos son alternativa de teclado. No interceptar atajos al escribir en campos.
- Vistas frente/lado/espalda y órbita; indicar claramente si la cámara actual define consulta. En búsqueda multivista congelar las ocho proyecciones realmente enviadas, incluida su correspondencia con el índice de vista.
- Bloqueo impide cambios conforme a semántica existente (presets, reset, espejo); comprobar todas las rutas de edición. Evitar cambiar reglas sin decisión explícita.
- Deshacer/rehacer: una transacción por gesto completo, preset, espejo, reset o importación; no una entrada por frame. Capturar pose y bloqueos, no cambios de cámara de navegación. Nueva edición invalida redo. Límite propuesto 50 transacciones en sesión. Ctrl+Z, Ctrl+Shift+Z/Ctrl+Y, con botones equivalentes. No interceptar edición nativa de texto.

## Persistencia local
Guardar en almacenamiento local del navegador con aviso de alcance local; exportar JSON descargable e importar mediante selector. Esquema propuesto versionado, a concretar usando nombres reales del rig: `schemaVersion`, `rigVersion`, `name`, `rotations` (clave de articulación y tres valores numéricos en grados), `locked`, `camera` opcional con convenciones documentadas. No confundir con JSON COCO 17×3 de búsqueda. Validar versión, articulaciones, finitud, unidades y límites; rechazar errores sin mutación parcial. Confirmar sustitución de cambios no guardados. No persistir fotos/videos en localStorage.

## Consultas
1. Validar entrada y servicio; congelar identidad, modalidad, parámetros y snapshot de pose/vistas/archivo.
2. Crear identificador único de consulta compartido entre modalidades. Ignorar respuestas obsoletas aunque lleguen después; liberar URLs de objeto cuando ya no se necesiten.
3. Mostrar estado indeterminado y desactivar duplicación de la misma petición. Permitir editar nueva pose sin mutar snapshot. Cancelación cliente no equivale a cancelación servidor.
4. Renderizar resultados asociados exclusivamente a su consulta. Conservar el criterio de orden de API. Vacío y error explican siguiente acción/reintento.
5. Al seleccionar coincidencia, abrir comparador con snapshot y referencia; conservar scroll al regresar. En video, saltar al tiempo disponible y permitir play/pause nativos.

## Comparación
Mostrar primero lado a lado. Overlay en coordenadas comunes: usar descriptor/normalización documentados, transformar recorte/espejo correctamente y respetar puntos ausentes o de baja confianza. Usar la vista ganadora exacta; no reproyectar con cámara editorial posterior. Para foto preservar la persona detectada elegida; para video preservar persona/frame del resultado. No insinuar correspondencia 3D ni precisión métrica. Si faltan puntos, desactivar overlay con explicación. Leyenda distingue consulta y referencia por trazo/forma además de color. Cobertura direccional: consulta → referencia.

## Estados accesibles
Foco visible, tabulación lógica, aria-pressed/selected donde corresponda, etiquetas asociadas, anuncios de carga/error/resultados. Escape cierra diálogo, retorno de foco al control origen. Motion reducido sin scroll animado. Mantener contraste y alternativas para acciones de puntero.
