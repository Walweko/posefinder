# Pose Finder

Herramienta local de búsqueda visual y edición de poses humanas. Permite construir una pose con un maniquí tridimensional, buscar referencias a partir de una fotografía y localizar una pose en un video.

La interfaz está en español y combina un espacio de trabajo, un editor articulado y un comparador con análisis visual 2D. Está construida con **Flask, JavaScript nativo y Three.js 0.169.0**, sin frameworks de frontend ni proceso de compilación.

## Funcionalidades

| Espacio | Funciones |
| --- | --- |
| Espacio de trabajo | Búsqueda por maniquí o fotografía en una galería indexada; búsqueda de la pose del maniquí dentro de un video; consultas de una o varias vistas y resultados con métricas y procedencia disponible. |
| Editor de poses | Maniquí humanoide procedural, esqueleto, trece articulaciones, selección directa, manipulación 3D, rotación por eje, bloqueos, espejo, presets y controles de cámara. |
| Comparador | Consulta original y coincidencia lado a lado, perspectiva ganadora, métricas, esqueletos SVG sobre imágenes y superposición 2D normalizada con diferencias por segmento. |

El editor incluye deshacer/rehacer con un historial de 50 operaciones, guardado de poses en el navegador e importación/exportación JSON validada. Las comparaciones conservan una instantánea de la consulta: editar la pose o sustituir un medio después de buscar no modifica esa comparación.

La búsqueda fotográfica y su comparación 2D siguen disponibles cuando WebGL o Three.js no pueden inicializarse.

## Estado del proyecto

La implementación y auditoría se han validado con un **entorno provisional en CPU**, el modelo oficial preentrenado `yolo11s-pose.pt` y un catálogo reducido de dos imágenes. Los pesos entrenados originales, su índice y el dataset procesado no están disponibles en esta distribución.

Los resultados provisionales comprueban la integración y la interfaz; no acreditan la precisión ni el rendimiento del modelo original. El rendimiento sobre hardware representativo y sus umbrales de aceptación siguen pendientes. La aplicación está destinada a ejecución local.

## Requisitos

- Python **3.11 de 64 bits**, con `pip` y el módulo estándar `venv`.
- Un checkpoint YOLO Pose compatible con **17 keypoints COCO**, de procedencia confiable.
- Un índice generado con ese mismo checkpoint y sus imágenes de referencia.
- Un navegador con **WebGL 2** para el maniquí y acceso a `esm.sh` para cargar Three.js.
- Node.js y Microsoft Edge para las pruebas de navegador; no son necesarios para arrancar Flask.

No necesitas Conda ni Anaconda. Las instrucciones siguientes utilizan un entorno virtual local `.venv` y PyTorch para CPU; no requieren una GPU dedicada. La validación histórica se realizó en Windows con Conda. La instalación completa desde cero mediante `venv` todavía debe verificarse; este cambio de documentación no implica que se haya ejecutado esa instalación.

## Instalación

Instala Python 3.11 de 64 bits. Desde la raíz del repositorio, en PowerShell, comprueba la versión y crea el entorno:

```powershell
py -3.11 --version
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install torch==2.7.1 torchvision==0.22.1 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements-runtime.txt
python -m pip check
```

`requirements-runtime.txt` declara las dependencias de ejecución. `requirements.txt` incluye además herramientas de investigación, notebooks y exportación. Los manifiestos fijan las dependencias principales, pero no son un lock completo de las transitivas.

Instalar primero las ruedas CPU selecciona la variante de PyTorch usada en la validación. Las dependencias quedan aisladas en `.venv/`, excluido de Git. En cada terminal nueva, activa el entorno con `.\.venv\Scripts\Activate.ps1`. Para salir, ejecuta `deactivate`.

Si PowerShell bloquea la activación, puedes utilizar el entorno sin cambiar la política de ejecución: sustituye `python` por `.\.venv\Scripts\python.exe` en los comandos de instalación, indexación, arranque y pruebas. Por ejemplo:

```powershell
.\.venv\Scripts\python.exe -m pip check
```

## Modelo y catálogo

Los pesos, imágenes, videos e índices generados se gestionan por separado del código. Puedes utilizar un catálogo autorizado existente o crear uno con tus propias imágenes, sin entrenar el modelo.

### Usar un índice existente

Conserva esta estructura relativa al índice:

```text
activos/
├── modelo.pt
└── catalogo/
    ├── indice_poses.json
    └── images/
        └── train/
            ├── referencia-01.jpg
            └── referencia-02.jpg
```

Los nombres anteriores son ejemplos. El campo `modelo_sha256` del índice debe coincidir con el SHA-256 del checkpoint. El servidor comprueba esa correspondencia antes de cargar el modelo para inferencia.

### Crear un índice propio

Coloca imágenes autorizadas en `activos/catalogo/images/train/` y crea `activos/catalogo/seleccion.json`. Este es un ejemplo mínimo del manifiesto:

```json
{
  "records": [
    { "split": "train", "filename": "referencia-01.jpg" },
    { "split": "train", "filename": "referencia-02.jpg" }
  ]
}
```

Cada nombre debe corresponder a una imagen real, sin subcarpetas. Añade la procedencia y licencia reales mediante los campos opcionales `coco_url` o `flickr_url`, `license_name` y `license_url`. La etiqueta `train` identifica la partición que lee el indexador; este comando **no entrena ni ajusta el modelo**.

```powershell
$peso = 'activos/modelo.pt'
$catalogo = 'activos/catalogo'
$env:YOLO_AUTOINSTALL = 'false'
python -B src/buscador_poses.py indexar --datos $catalogo --pesos $peso --device cpu --imgsz 640
```

Se genera `indice_poses.json` dentro del catálogo. La indexación requiere detectar personas con suficientes puntos fiables y reemplaza el índice de esa carpeta si ya existe. Conserva una copia si necesitas preservar un índice anterior. Al cambiar de checkpoint, regenera su índice sobre una copia autorizada del catálogo.

Para reproducir el conjunto provisional, consulta [la preparación de insumos y sus atribuciones](docs/design/ENVIRONMENT_SETUP.md#insumos-provisionales). Esa guía incluye la fuente oficial del checkpoint, su SHA-256, las imágenes y el clip controlado. La instalación de dependencias por sí sola no proporciona estos activos.

## Ejecutar la aplicación

Con el entorno `.venv` activo y el índice disponible:

```powershell
$env:YOLO_AUTOINSTALL = 'false'
python -B src/server.py --indice 'activos/catalogo/indice_poses.json' --pesos 'activos/modelo.pt' --host 127.0.0.1 --port 5091
```

Abre **http://127.0.0.1:5091/**. Flask sirve la interfaz y la API desde el mismo proceso; no necesitas iniciar otro servidor web. Detén el servidor con `Ctrl+C`.

Puedes comprobar su estado desde otra terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:5091/api/estado
```

El índice se carga durante el arranque. El modelo se carga de forma diferida al usar fotografía o video, por lo que la primera inferencia puede tardar más. El estado del índice no garantiza por sí solo que el checkpoint pueda cargarse.

## Uso

1. **Buscar con el maniquí:** selecciona una pose o edítala, elige los parámetros disponibles y ejecuta la búsqueda. La galería muestra referencias del catálogo.
2. **Buscar con una fotografía:** cambia a Fotografía, selecciona una imagen y ejecuta la búsqueda. Examina la consulta, su anotación cuando esté disponible y las coincidencias.
3. **Buscar en un video:** prepara la pose del maniquí, cambia a Video, carga el archivo y ejecuta el análisis. Los resultados indican instantes reales y permiten saltar al fotograma encontrado.
4. **Editar y guardar:** abre Editor de poses para manipular articulaciones, aplicar bloqueos y utilizar el historial. Guarda en el navegador o exporta un JSON para conservar una pose fuera de la sesión.
5. **Comparar:** abre una coincidencia desde los resultados. Puedes revisar la consulta original, cambiar entre coincidencias de esa consulta y activar los esqueletos o la superposición normalizada.

Cambiar de modalidad no inicia una búsqueda automáticamente. Las fotografías, videos y resultados de búsqueda no se guardan en `localStorage`; el guardado local corresponde a poses.

En el Editor, `Ctrl+Z` deshace y `Ctrl+Y` o `Ctrl+Shift+Z` rehace, sin interceptar campos de texto. Con el visor enfocado, las flechas desplazan la cámara, `Ctrl` + flechas la orbitan y `+` / `−` controlan el zoom. El inspector ofrece una alternativa a la manipulación mediante arrastre.

### Interpretación de las métricas

La **similitud derivada no es una probabilidad de acierto**. En las búsquedas de galería, el orden se determina por la distancia compuesta, que combina diferencias direccionales, coordenadas normalizadas y cobertura; no solo por el porcentaje mostrado. La cobertura es direccional, de consulta a referencia.

Video utiliza su selección angular y confirmación de fotogramas. Las métricas ausentes se muestran como «No disponible». Las diferencias entre segmentos de la superposición son medidas **2D**, no ángulos anatómicos tridimensionales ni una reconstrucción 3D de la fotografía.

## Arquitectura y archivos

```text
app/
├── index.html             Interfaz
├── styles.css             Sistema visual y distribución adaptable
├── app.js                 Inicialización
└── modules/               Estado, rig, editor, medios, búsquedas y Comparador
src/
├── server.py              Servidor Flask y contratos HTTP
├── buscador_poses.py       Indexación, descriptores y búsqueda de galería
├── buscador_video.py       Detección, confirmación y selección de fotogramas
└── pose_geometry.py        Metadatos geométricos reproducibles
docs/design/               Especificaciones, entorno e informes locales
docs/design/baseline/      Pruebas, verificadores CDP y benchmarks
data/                      Preparación de datos y temporales locales
notebooks/                 Investigación
eval/                      Metadatos y resultados experimentales históricos
outputs/                   Evidencias locales generadas, excluidas de Git
```

El frontend usa módulos ES nativos. La pose del editor y las instantáneas de búsqueda tienen ciclos de vida separados. El backend extrae keypoints COCO con YOLO Pose y compara descriptores; el maniquí utiliza la proyección de su rig, sin inferencia de imagen.

## Pruebas

Desde la raíz, con el entorno activo y Node.js instalado, puedes ejecutar las pruebas de módulos y contratos sin arrancar el servidor:

```powershell
New-Item -ItemType Directory -Force outputs | Out-Null
python -B docs/design/baseline/test_audit07.py
node docs/design/baseline/test_ui07.mjs
python -B docs/design/baseline/test_geometry06.py
python -B docs/design/baseline/test_contract06.py
node docs/design/baseline/test_geometry06.mjs
node docs/design/baseline/test_editor04.mjs
node docs/design/baseline/test_comparison05.mjs
```

Ejecuta `test_contract06.py` antes de `test_geometry06.mjs`: genera un fixture que utiliza la prueba JavaScript. Los verificadores de API y estáticos usan fixtures locales; las pruebas reales de navegador necesitan además el servidor estándar, Edge y los insumos provisionales.

El procedimiento completo de regresión CDP y los benchmarks están en el [checklist de validación](docs/design/RELEASE_CHECKLIST.md#procedimiento-de-ejecución-y-validación). Se conservan las comprobaciones de proyección, ranking, concurrencia, historial, persistencia, comparación, geometría, degradación gráfica y recursos. Las evidencias se generan en `outputs/`.

## Solución de problemas

| Problema | Comprobación |
| --- | --- |
| `py -3.11` no se reconoce | Comprueba que Python 3.11 y su lanzador estén instalados. Si `python --version` confirma 3.11, puedes usar `python -m venv .venv`. |
| PowerShell bloquea `Activate.ps1` | Utiliza directamente `.\.venv\Scripts\python.exe` como se indica en la instalación. |
| El servidor indica que no existe el índice | Comprueba `--indice` y genera el índice antes de arrancar. Ejecuta los comandos desde la raíz del repositorio. |
| Modelo incompatible o inferencia no disponible | Comprueba la ruta `--pesos`, el SHA del checkpoint y su correspondencia con el índice. Consulta el registro local. |
| El visor 3D no carga | Comprueba WebGL 2, la aceleración gráfica del navegador y acceso a `esm.sh`. La modalidad Fotografía permanece disponible. |
| Se pierde el contexto gráfico | Recarga para recuperar el Editor. No se garantiza recuperar el historial o estado no guardado; guarda o exporta las poses antes de una recarga cuando sea posible. |
| Una foto no devuelve coincidencias | Revisa el mensaje: puede faltar una persona con puntos suficientes o no existir una referencia compatible. |
| Un video no abre o no se procesa | Comprueba que el navegador y OpenCV admiten su códec y que respeta los límites. No todos los contenedores/códecs están garantizados. |
| Un fotograma antiguo devuelve 404 | Las sesiones caducan tras una hora; vuelve a analizar el video si necesitas una nueva sesión. |

## Límites y seguridad local

| Entrada | Límite |
| --- | --- |
| JSON de búsqueda | 1 MiB |
| Fotografía | 20 MiB, 24 megapíxeles y 12.000 píxeles por lado |
| Video | 500 MiB, cinco minutos y el mismo límite de dimensiones por fotograma |

El servidor utiliza loopback y restringe Host y Origin. **No está preparado para exposición pública:** el servidor de desarrollo de Flask no incluye autenticación ni aislamiento de trabajos. Los límites de entrada no garantizan protección completa frente a decodificadores o archivos hostiles.

Utiliza checkpoints de confianza: cargar un archivo `.pt` puede ejecutar código de serialización. Mantén inmutables el índice y sus imágenes durante una sesión. El hash del índice no detecta por sí solo cambios en los JPEG; conserva y verifica un manifiesto de imágenes al distribuir un catálogo.

Cancelar una consulta en el navegador descarta sus efectos en la interfaz, pero no detiene una inferencia ya iniciada en el servidor. Los fotogramas se guardan en `data/video_frames/`, caducan tras una hora y su eliminación física se realiza al analizar otros videos. El visor depende del CDN; no se garantiza funcionamiento 3D sin conexión.

## Documentación y licencias

- [Registro del entorno validado, insumos provisionales y recuperación del modelo original](docs/design/ENVIRONMENT_SETUP.md). Sus comandos Conda documentan la validación histórica; para instalar sin Conda, utiliza las instrucciones de este README.
- [Sistema de diseño](docs/design/DESIGN_SYSTEM.md) y [especificación de interfaz](docs/design/UI_SPECIFICATION.md).
- [Informe técnico final](docs/design/FINAL_TECHNICAL_REPORT.md), [auditoría final](docs/design/PHASE_07_REPORT.md) y [checklist de release](docs/design/RELEASE_CHECKLIST.md).

Los informes y evidencias de las fases se conservan localmente. Pesos, datasets, entornos y archivos generados quedan fuera de la distribución de código prevista.

El repositorio no incluye actualmente un archivo `LICENSE` que establezca una licencia general del código. Revisa por separado los términos de las dependencias, checkpoints y medios. Las atribuciones del conjunto provisional están en la guía de entorno; las muestras históricas de entrenamiento/evaluación ya versionadas requieren revisión de derechos antes de redistribuir el repositorio completo.
