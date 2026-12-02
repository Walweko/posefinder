# Pose Finder · Sistema de diseño v1.0

Estado: especificación propuesta para implementación, 1 de diciembre de 2026. Alcance funcional aprobado; medidas y detalles visuales son decisiones de diseño propuestas. Referencias: `references/` y `TECHNICAL_AUDIT.md` (SHA 839ec8eaf6c6fa7dff3730d71fcba228a55654da). Los mockups en inglés son referencias de composición, no contratos de funcionalidades.

## Dirección artística
Minimalist 3D Workspace: herramienta profesional de edición visual, monocromática, compacta, con el contenido como protagonista. Sin gradientes ornamentales, neón, sombras intensas, tarjetas superfluas ni glassmorphism. El nombre Pose Finder no se traduce; textos, estados, ayudas y errores visibles en español.

## Tokens CSS
```css
:root {
  color-scheme: dark;
  --bg: #0a0a0a;
  --surface: #171717;
  --surface-raised: #202020;
  --border: #262626;
  --border-control: #737373;
  --interactive: #404040;
  --text: #f5f5f5;
  --muted: #a3a3a3;
  --primary: #f5f5f5;
  --on-primary: #0a0a0a;
  --focus: #d4d4d4;
  --danger: #fca5a5;
  --font: Geist, Inter, system-ui, sans-serif;
  --mono: ui-monospace, Consolas, monospace;
  --space-1: 4px; --space-2: 8px; --space-3: 12px;
  --space-4: 16px; --space-5: 24px; --space-6: 32px;
  --radius-sm: 4px; --radius-md: 6px; --radius-lg: 8px;
  --transition: 180ms ease;
}
```
El rojo se reserva para errores semánticos; no es acento de marca. Estados éxito/advertencia con texto e icono, sin depender del color. Bordes decorativos discretos; los límites necesarios para reconocer controles deben alcanzar contraste 3:1. Texto normal mínimo 4.5:1, texto grande 3:1; comprobar sobre estados reales. No utilizar fuentes remotas obligatorias; fallback de sistema o fuente local con licencia.

## Tipografía y densidad
| Uso | Tamaño / interlineado | Peso |
|---|---|---|
| Nombre de producto | 16/24 px | 600 |
| Título de espacio | 20/28 px | 600 |
| Encabezado de panel | 13/20 px | 600 |
| Texto y controles | 14/20 px | 400–500 |
| Metadatos | 12/18 px | 400 |
| Métrica principal | 28/36 px | 600 |

Números tabulares; monospace para coordenadas, ángulos y tiempos, no para párrafos. Iconos SVG lineales 16–20 px (Lucide si se aprueba su distribución local; no dependencia obligatoria). Botones de icono con nombre accesible y tooltip. No usar emojis como iconografía.

## Estructura
Barra superior 52–56 px, panel izquierdo 240–280 px, inspector derecho 280–320 px, área central flexible. Separadores de 1 px, padding de panel 12–16 px. Barra inferior de estado 28–32 px. En 1440×900 el visor es dominante. En menos de 1200 px se permite colapsar inspector; bajo 980 px, reorganizar paneles y priorizar contenido activo. Sin anchos mínimos que produzcan scroll horizontal global. Timeline solo si existe video; no presentar pistas de animación ficticias.

## Componentes
| Componente | Reglas |
|---|---|
| Navegación de espacios | Texto + icono opcional; activo mediante subrayado/fondo y estado programático |
| Botón primario | Fondo claro, texto oscuro; una acción dominante por panel |
| Botón secundario | Superficie oscura, borde visible; hover y focus diferenciados |
| Botón de herramienta | 36–40 px, área táctil preferentemente 44 px; aria-pressed cuando sea toggle |
| Campo/selector | Etiqueta visible asociada, error contextual, unidades explícitas |
| Slider | Valor numérico editable, teclado, límites del rig, unidad ° |
| Tarjeta de pose | Miniatura, posición/rango, selección con borde claro, métricas reales |
| Panel | Título, contenido y acciones discretas; sin sombra ornamental |
| Diálogo | Foco inicial, cierre Escape, retorno de foco; confirmar acciones destructivas |
| Estado | Carga indeterminada cuando no hay progreso real, vacío con siguiente acción, error recuperable |

## Visor 3D
Maniquí gris claro con iluminación suave, suelo y cuadrícula tenue, articulaciones visibles y selección con anillo claro. Controles de cámara, orientación y zoom discretos; conservar topología, pivotes y proyección del rig. No asumir que un modelo decorativo nuevo es compatible. Si se usa geometría externa, licencia y regresión de proyección obligatorias. Superposición de esqueleto opcional, distinguible por línea y marcadores. Sin profundidad humana inferida ficticia.

## Accesibilidad y movimiento
Foco visible de 2 px con separación, controles nativos siempre que sea posible, lectura de resultados mediante aria-live, navegación por teclado y alternativa al arrastre. Transiciones 150–250 ms; respetar prefers-reduced-motion. El canvas requiere descripción y controles equivalentes para editar. No ocultar inputs de archivo de forma que pierdan acceso por teclado.
