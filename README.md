# Pose Finder

## Descripción del proyecto

Pose Finder es una aplicación local para encontrar referencias de poses humanas. Permite construir una pose con un maniquí 3D, buscar imágenes similares a una fotografía y localizar la pose del maniquí dentro de un video. Incluye un editor articulado y un comparador visual 2D, con interfaz en español.

El rediseño está integrado en `main`. La aplicación utiliza el checkpoint original recuperado **YOLO11s-pose, variante `ajustado_B`**, conservado como `activos/best.pt`. Los activos se obtienen por separado del código; clonar el repositorio no basta para ejecutar las búsquedas.

## Funcionalidades

- Búsqueda en el catálogo por la pose del maniquí o por una fotografía.
- Búsqueda dentro de un video a partir de una o varias vistas del maniquí, con resultados por instante y acceso al fotograma.
- Consultas con espejo y controles de búsqueda según la modalidad.
- Editor 3D con trece articulaciones, manipulación directa, rotación por eje, bloqueos, espejo, poses predefinidas y controles de cámara.
- Historial de 50 operaciones, guardado de poses en el navegador e importación/exportación JSON validada.
- Comparador con consulta y coincidencia, vista ganadora, métricas, esqueletos y superposición normalizada con diferencias por segmento.
- Búsqueda fotográfica y comparación 2D disponibles cuando el visor 3D no puede inicializarse.

Las comparaciones conservan una instantánea de la consulta: una edición posterior del maniquí no altera los resultados anteriores. Fotografías, videos y resultados no se guardan en `localStorage`; ese almacenamiento se utiliza para las poses.

## Arquitectura técnica

| Capa | Implementación y responsabilidad |
| --- | --- |
| Interfaz | HTML, CSS y módulos ES de JavaScript nativo; sin framework ni compilación de frontend. |
| Visor y editor | Three.js 0.169.0 cargado desde `esm.sh`; rig humanoide procedural y proyección a puntos COCO. |
| Servidor | Flask sirve la interfaz y la API desde un solo proceso. |
| Imágenes | Ultralytics/PyTorch detecta personas y 17 keypoints COCO; OpenCV procesa imágenes y recortes. |
| Recuperación | NumPy construye descriptores y compara direcciones, coordenadas normalizadas y cobertura, con opción de espejo. |
| Video | Muestreo de fotogramas, selección angular, confirmación a mayor resolución y selección de coincidencias. |
| Geometría | Metadatos reproducibles y superposiciones 2D para explicar las comparaciones. |

La búsqueda por maniquí compara sus puntos proyectados contra descriptores del índice, sin ejecutar YOLO sobre el maniquí. Fotografía y video requieren inferencia. El modelo se carga de forma diferida en la primera consulta que lo necesita; el servidor verifica su hash contra el índice antes de cargarlo.

Rutas principales: `GET /api/estado`, `POST /api/buscar`, `POST /api/imagen`, `POST /api/video`, `GET /api/recorte/<id>` y `GET /api/video/frame/<sesion>/<archivo>`.

## Modelo de inteligencia artificial utilizado

El modelo seleccionado es **YOLO11s-pose ajustado_B**, con 9.902.940 parámetros según el registro experimental. Produce 17 puntos en el formato COCO. El descriptor del buscador usa principalmente hombros, codos, muñecas, caderas, rodillas y tobillos; la confianza de detección condiciona qué puntos se utilizan.

Identidad del checkpoint original, registrada en [modelo_elegido.json](eval/mpii_01/modelo_elegido.json):

```text
Archivo: activos/best.pt
SHA-256: e266b1340a924a8f4e842a0fb99cbdc150ac33dfd3bf03b91728d830365fc051
```

El hash local fue comprobado y coincide también con `best_sha256` de [completado.json](eval/mpii_01/ajustes/yolo11s-pose_ajustado_B/completado.json). No se debe sustituir por un modelo preentrenado genérico ni renombrar otro checkpoint como si fuera el original. Carga únicamente pesos de confianza: los archivos `.pt` pueden contener serialización ejecutable.

## Entrenamiento y resultados experimentales

Son tres procesos distintos:

| Proceso | Qué hace | Cuándo se necesita |
| --- | --- | --- |
| Entrenamiento | Ajusta parámetros del modelo usando datos etiquetados. | Investigación histórica; no es necesario para instalar o usar la aplicación. |
| Inferencia | Ejecuta `best.pt` sobre una imagen o fotograma para estimar puntos. | Consultas por fotografía/video e indexación inicial. No modifica los pesos. |
| Indexación | Ejecuta inferencia sobre el catálogo y guarda poses, procedencia y hash del checkpoint en JSON. | Solo si falta el índice, cambia el catálogo o cambia el checkpoint autorizado. |

Los notebooks de investigación están en `notebooks/`; los registros históricos del experimento `mpii_01` están en `eval/mpii_01/`. Ese nombre no identifica el catálogo recuperado: su `seleccion.json` declara imágenes de COCO 2017. No se ha demostrado aquí que ese catálogo sea el mismo dataset usado en el entrenamiento histórico.

La [configuración experimental](eval/mpii_01/configuracion.json) registra variantes YOLO11n/YOLO11s, ajustes A y B, 40 épocas, `imgsz=640`, batch 16, semilla 42, AdamW, `freeze=10` y `pose=20.0` en el ajuste B. El registro del modelo seleccionado informa 40 épocas completadas.

| Medida histórica de `ajustado_B` | Valor registrado |
| --- | --- |
| mAP50 de pose, validación | 0,9339 |
| mAP50–95 de pose, validación | 0,6768 |
| Latencia media de `predict` | 12,52 ms |
| Latencia p95 de `predict` | 15,24 ms |
| GPU del benchmark | Tesla T4 |

Estas son **métricas históricas de validación del modelo**, no resultados verificados de la aplicación actual, del ranking de búsqueda ni de una ejecución CPU. El notebook mide `predict` con imágenes en memoria y lote 1; excluye lectura de disco, dibujo y el flujo completo de la aplicación.

El criterio registrado selecciona la mayor mAP50–95 entre los modelos **ajustados** que cumplen el objetivo de latencia. La [comparación de validación](eval/mpii_01/comparacion_validacion.json) registra 0,6938 para YOLO11s original, por encima del ajuste B: no se debe afirmar una mejora general frente al preentrenado. El registro deja pendientes la revisión manual mínima de 20 muestras, la prueba final reservada y la velocidad de la aplicación.

Durante el desarrollo del rediseño se utilizó un entorno provisional CPU, un YOLO11s-pose oficial preentrenado, dos imágenes y un clip controlado. Ese entorno es un antecedente de pruebas de integración; sus resultados no validan la calidad del modelo recuperado ni sustituyen el catálogo original.

## Requisitos del sistema

- Windows con Python **3.11 de 64 bits**, `pip` y `venv`.
- Git para clonar el repositorio, o una copia descargada de su código.
- Checkpoint, selección, índice compatible e imágenes organizados como se indica abajo.
- Navegador moderno con **WebGL 2** y aceleración gráfica para el maniquí; acceso a `esm.sh` para cargar Three.js.
- Conexión a Internet para instalar dependencias. El visor 3D no garantiza funcionamiento sin conexión.
- Espacio para el entorno Python, dependencias, activos y fotogramas temporales de video. Los activos recuperados ocupan aproximadamente 272 MiB incluyendo el respaldo local del índice; el entorno requiere espacio adicional.

Una GPU no es obligatoria: las instrucciones instalan PyTorch para CPU. No hay mínimos medidos de RAM, CPU o GPU ni un tiempo de respuesta garantizado. Node.js y Edge se utilizan en verificadores de desarrollo; no son necesarios para arrancar Flask.

## Instalación desde cero en Windows, sin Conda

Instala Python 3.11 x64 con su lanzador `py` y Git. En PowerShell:

```powershell
git clone https://github.com/Walweko/posefinder.git
cd posefinder
py -3.11 --version
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install torch==2.7.1 torchvision==0.22.1 --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r requirements-runtime.txt
.\.venv\Scripts\python.exe -m pip check
```

Todos los comandos siguientes se ejecutan desde la raíz del repositorio y usan directamente el ejecutable del entorno: no requieren activar scripts ni cambiar la política de PowerShell. Si ya tienes el código, comienza en `py -3.11 --version` desde su carpeta.

`requirements-runtime.txt` fija las dependencias principales de ejecución. `requirements.txt` añade herramientas de investigación, notebooks y exportación; no hace falta instalarlo para utilizar la interfaz. Ninguno es un lock completo de dependencias transitivas. Esta auditoría verificó el entorno `.venv` existente y sus comandos; no realizó una instalación limpia desde cero.

## Obtención y organización de los activos

Obtén del responsable del proyecto una copia autorizada del checkpoint original y del catálogo recuperado. **No hay un enlace de descarga del paquete de activos documentado y verificado en este repositorio.** Las dependencias de Python no incluyen esos archivos. Descargar otro modelo no recupera el ajuste original.

```text
activos/
├── best.pt
└── catalogo/
    ├── seleccion.json
    ├── indice_poses.json
    └── images/
        └── train/
            └── ... imágenes originales del catálogo ...
```

Conserva los nombres de las imágenes y sus rutas relativas al índice. El manifiesto `seleccion.json` recuperado contiene 1.500 registros `train`, 200 `val` y 200 `test`; para indexar y ejecutar la galería solo se necesitan las imágenes `train`. No es necesario obtener las imágenes de validación/prueba para usar la aplicación.

### Estado verificado de los activos recuperados

Auditoría local del 2 de diciembre de 2026:

| Activo | Tamaño en bytes | Comprobación |
| --- | ---: | --- |
| `activos/best.pt` | 20.169.672 | SHA-256 coincidente con el registro del modelo seleccionado. |
| `activos/catalogo/seleccion.json` | 4.668.358 | 1.900 registros; las 1.500 imágenes `train` existen. |
| `activos/catalogo/indice_poses.json` | 3.983.263 | `train`, `best.pt`, hash correcto e `imgsz=640`; 2.909 poses de 1.357 imágenes. |
| `activos/catalogo/images/train/` | 251.169.288 en total | 1.500 imágenes; ninguna referencia del índice apunta a un archivo ausente. |
| `activos/catalogo/indice_poses.respaldo.json` | 5.129.769 | Respaldo local con otro hash; incompatible con el checkpoint recuperado. |

El índice actual **ya declara el checkpoint correcto y puede cargarse con el código actual**; no requiere regenerarse para esta copia. El respaldo declara `a2954c8fb7881d8135bd0325a714254d8ab7ee0644c2b074e36953c59e65259a` y no debe usarse para inferencia con el modelo recuperado. La aplicación carga 2.886 poses utilizables tras filtrar las referencias del índice; ese conteo puede diferir de los 2.909 registros JSON.

Se comprobó una búsqueda por puntos y una consulta fotográfica con el checkpoint recuperado mediante el cliente de pruebas Flask. Es una comprobación funcional acotada, no una evaluación de precisión. La coincidencia del hash en la metadata acredita compatibilidad declarada; no demuestra por sí sola cómo se generó cada punto ni la integridad de cada imagen. No se volvió a calcular el catálogo completo.

### Verificar una copia recibida

```powershell
$esperado = (Get-Content 'eval/mpii_01/modelo_elegido.json' -Raw | ConvertFrom-Json).peso_sha256
$actual = (Get-FileHash 'activos/best.pt' -Algorithm SHA256).Hash.ToLowerInvariant()
$indice = Get-Content 'activos/catalogo/indice_poses.json' -Raw | ConvertFrom-Json
if ($actual -ne $esperado) { throw 'El checkpoint no coincide con el original registrado.' }
if ($indice.modelo_sha256 -ne $actual) { throw 'El índice no corresponde al checkpoint.' }
$indice | Select-Object particion, modelo_archivo, modelo_sha256, imgsz
```

Un error detiene la comprobación; no autoriza sustituir pesos ni sobrescribir el índice. Mantén los activos inmutables mientras el servidor esté en ejecución.

## Generación del índice, únicamente cuando sea necesaria

**Omite esta sección si conservas el índice compatible descrito arriba.** Solo genera un índice si falta, es incompatible o cambió el catálogo, y después de autorizar expresamente esa operación y preservar externamente el índice anterior. Esta auditoría no lo regeneró.

El indexador necesita `seleccion.json` y `images/train/`. Lee `records` con `split: "train"` y `filename` sin subcarpetas; conserva `flickr_url` o `coco_url`, `license_name` y `license_url` cuando existen. No necesita etiquetas de entrenamiento para detectar las poses.

Comando de referencia, **solo para una indexación autorizada**:

```powershell
$env:YOLO_AUTOINSTALL = 'false'
.\.venv\Scripts\python.exe -B src/buscador_poses.py indexar --datos 'activos/catalogo' --pesos 'activos/best.pt' --device cpu --imgsz 640
```

Este comando ejecuta inferencia sobre todas las imágenes `train` y **reemplaza** `activos/catalogo/indice_poses.json` al terminar correctamente. No entrena, no ajusta ni modifica `best.pt`. Una imagen sin personas con suficientes puntos fiables puede no aportar referencias; el número de poses no tiene que coincidir con el de imágenes.

## Ejecución de la aplicación

Con las dependencias y los activos verificados:

```powershell
$env:YOLO_AUTOINSTALL = 'false'
.\.venv\Scripts\python.exe -B src/server.py --indice 'activos/catalogo/indice_poses.json' --pesos 'activos/best.pt' --host 127.0.0.1 --port 5091
```

Abre **http://127.0.0.1:5091/**. Detén el servidor con `Ctrl+C`. Se pasan ambas rutas explícitamente porque los valores predeterminados del código aún apuntan a ubicaciones históricas. El servidor no ofrece una opción `--device`; la instalación CPU anterior determina la disponibilidad de cómputo.

Desde otra terminal:

```powershell
Invoke-RestMethod http://127.0.0.1:5091/api/estado
```

`listo: true` confirma la carga del índice, no la carga del modelo ni una inferencia correcta. La primera búsqueda por fotografía o video puede tardar más debido a la carga diferida del checkpoint. Flask sirve también los archivos de la interfaz; no abras `app/index.html` directamente.

## Guía de uso de las tres modalidades de búsqueda

### 1. Buscar referencias con el maniquí

1. Prepara la pose en el visor o aplica una pose predefinida.
2. Selecciona una o varias vistas y configura la cantidad de resultados y el espejo según los controles disponibles.
3. Ejecuta la búsqueda y abre una coincidencia para comparar.

La consulta utiliza la proyección del rig 3D, no una fotografía. En consultas con varias vistas se conserva la mejor distancia por imagen.

### 2. Buscar referencias con una fotografía

1. Cambia a **Fotografía** y selecciona una imagen local con una persona visible.
2. Ejecuta la búsqueda; el servidor estima sus puntos y consulta el catálogo. Usa la persona de mayor caja entre las detecciones utilizables.
3. Revisa la consulta anotada, los resultados y el comparador.

Una imagen sin suficientes puntos fiables puede rechazarse. Una foto con varias personas no permite elegir libremente la persona desde esta interfaz.

### 3. Localizar una pose en un video

1. Prepara la pose del maniquí y las vistas de consulta.
2. Cambia a **Video**, carga el archivo y selecciona la tolerancia disponible.
3. Ejecuta el análisis; revisa los instantes encontrados y salta a sus fotogramas.

La consulta es la pose del maniquí: el video es el medio donde se busca. Se muestrean fotogramas y se confirman candidatos; no se garantiza detectar todos los instantes ni todos los códecs. Cambiar de modalidad no inicia automáticamente una consulta.

## Editor de poses y comparador

En el **Editor de poses**, selecciona articulaciones desde el visor o el inspector. Usa la manipulación 3D, los ejes de rotación, los bloqueos y el espejo para construir la postura. Guarda una pose en el navegador o exporta JSON para conservarla fuera de ese perfil; importar requiere un archivo de pose válido.

`Ctrl+Z` deshace; `Ctrl+Y` o `Ctrl+Shift+Z` rehace fuera de campos de texto. Con el visor enfocado, las flechas desplazan la cámara, `Ctrl` + flechas la orbitan y `+` / `−` controlan el zoom. El inspector permite editar sin arrastrar articulaciones.

Abre el **Comparador** desde una coincidencia para ver consulta y referencia, cambiar entre resultados de esa búsqueda y activar esqueletos o superposición normalizada. Las diferencias por segmento son medidas 2D; no representan ángulos anatómicos 3D ni reconstruyen el cuerpo de la fotografía.

La similitud mostrada **no es una probabilidad de acierto**. En la galería, el ranking usa una distancia compuesta de direcciones, coordenadas normalizadas y cobertura. La cobertura es direccional de consulta a referencia. Video usa su selección angular y confirmación; una métrica ausente se muestra como «No disponible».

## Estructura del repositorio

```text
app/
├── index.html                 Interfaz en español
├── styles.css                 Diseño visual adaptable
├── app.js                     Inicialización
└── modules/                   Rig, editor, estado, medios, búsqueda y comparación
src/
├── server.py                  Servidor Flask y API local
├── buscador_poses.py           Indexación, descriptores y búsqueda de imágenes
├── buscador_video.py           Muestreo y confirmación de coincidencias
└── pose_geometry.py           Geometría y metadata de comparación
activos/                       Checkpoint y catálogo locales; excluidos de Git
data/                          Preparación de datos y temporales de video
notebooks/                     Exploración y entrenamiento históricos
eval/mpii_01/                  Configuración, selección y resultados históricos
docs/design/                   Especificaciones de interfaz y documentación de diseño
outputs/                       Evidencias de desarrollo locales; excluidas de Git
requirements-runtime.txt       Dependencias de ejecución
requirements.txt               Dependencias ampliadas de investigación
```

Consulta las especificaciones versionadas del [sistema de diseño](docs/design/DESIGN_SYSTEM.md), la [interfaz](docs/design/UI_SPECIFICATION.md) y los [patrones de interacción](docs/design/INTERACTION_PATTERNS.md). Los informes locales no versionados no son requisitos de instalación ni se enlazan como documentación publicada.

## Limitaciones conocidas

- **Uso local:** Host y Origin se restringen a direcciones locales. El servidor de desarrollo Flask no incorpora autenticación ni aislamiento de trabajos; no está preparado para exposición pública.
- La precisión depende de oclusiones, perspectiva, escala, puntos visibles y diversidad del catálogo. La similitud geométrica no interpreta intención ni garantiza equivalencia anatómica.
- El hash del índice identifica el checkpoint declarado, pero no verifica por sí solo cambios en las imágenes. Un paquete distribuido necesita su propio manifiesto de integridad de medios.
- El rendimiento completo del modelo recuperado en la aplicación y la prueba final experimental siguen sin evaluación acreditada.
- Cancelar desde el navegador descarta los efectos de la respuesta en la interfaz, pero no detiene una inferencia que ya se está ejecutando en el servidor.
- Los fotogramas se guardan en `data/video_frames/`; las sesiones caducan tras una hora. La limpieza física se realiza al procesar nuevos videos.
- El visor depende de WebGL 2 y del CDN. Una recarga puede perder el historial y los cambios no guardados.

| Entrada | Límite del servidor |
| --- | --- |
| JSON de búsqueda | 1 MiB; de 1 a 16 poses y hasta 30 resultados solicitados. |
| Fotografía | 20 MiB; 24 megapíxeles; 12.000 píxeles por lado. |
| Video | 500 MiB; cinco minutos; mismo límite de dimensiones por fotograma. |

Los límites no proporcionan protección completa contra archivos o decodificadores hostiles. Utiliza medios y checkpoints de confianza.

## Activos, `.gitignore` y publicación en GitHub

El `.gitignore` ya excluye `activos/`, `**/indice_poses.json`, pesos `*.pt`, entornos, videos, datos voluminosos y `outputs/`. Se conserva sin cambios. Una exclusión no retira archivos previamente versionados: hay imágenes de evaluación históricas ya rastreadas que requieren revisión de derechos antes de redistribuirlas.

| Elementos | Recomendación |
| --- | --- |
| Código, requisitos, README y especificaciones | Versionar; revisar los documentos locales antes de incorporarlos. |
| `best.pt` | Mantener fuera del Git ordinario y distribuir como activo autorizado con hash y condiciones aplicables. Su tamaño no exige Git LFS. |
| Selección e índice | Distribuir con el catálogo y el checkpoint compatible; no incorporarlos automáticamente al repositorio. Sus tamaños permiten Git, pero contienen metadata derivada y procedencia que requieren revisión. |
| Imágenes originales | Distribuir externamente solo tras comprobar derechos, autoría y atribución por imagen; preservar la procedencia. |
| Respaldo incompatible del índice | Conservar como antecedente local; no distribuirlo como índice operativo. |
| Entornos, cachés, videos y evidencias generadas | Mantener fuera del repositorio de código. |

El manifiesto declara 1.205 registros «Attribution License» y 695 «Attribution-ShareAlike License», con URLs BY 2.0/BY-SA 2.0. Son los datos declarados en la selección completa, no una auditoría de derechos de cada imagen. No basta con copiar la etiqueta de licencia para cumplir todos los requisitos de atribución. Los términos de Ultralytics para código y modelos deben revisarse por separado: su proveedor ofrece [AGPL-3.0 y licencia Enterprise](https://www.ultralytics.com/license). No se ha acreditado aquí una licencia Enterprise ni existe un archivo `LICENSE` general del proyecto; este README no concede una licencia nueva.

Según los [límites de GitHub](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github), Git advierte por encima de 50 MiB y bloquea archivos mayores de 100 MiB; la carga desde navegador admite hasta 25 MiB por archivo. En la auditoría no se detectaron archivos de 50 MiB o más fuera de `.git/` y `.venv/`. El catálogo suma aproximadamente 240 MiB en imágenes, pero ninguna imagen individual supera 427.307 bytes: el límite se aplica a cada archivo, no al total de la carpeta. No se midió ni auditó el historial completo de Git.

También se detectaron **45 archivos locales no rastreados** en `docs/design/` y su subcarpeta `baseline/`: informes, pruebas, verificadores, benchmarks y fixtures; suman 732.207 bytes y el mayor ocupa 56.316 bytes. Ninguno supera los límites citados. Deben revisarse por contenido y vigencia antes de subirlos; no forman parte automáticamente de la documentación publicada.

## Solución de problemas

| Problema | Acción |
| --- | --- |
| `py -3.11` no se reconoce | Instala Python 3.11 x64 y su lanzador. Si `python --version` confirma 3.11, puedes crear el entorno con `python -m venv .venv`. |
| PowerShell bloquea la activación | Usa directamente `.\.venv\Scripts\python.exe`, como en los comandos anteriores. |
| Faltan dependencias o hay conflictos | Confirma el ejecutable de `.venv`, instala `requirements-runtime.txt` y ejecuta `-m pip check`. No mezcles instalaciones de OpenCV que proporcionen `cv2`. |
| No existe el índice o se busca en una ruta histórica | Arranca desde la raíz e indica explícitamente `--indice` y `--pesos`. Obtén el catálogo compatible antes de plantear indexarlo. |
| Error de checkpoint incompatible | Compara los hashes con la sección de verificación. No uses el respaldo incompatible; recupera el índice correcto o autoriza una indexación preservando el anterior. |
| `/api/estado` está listo pero falla una fotografía | El modelo se carga después del índice. Revisa la ruta, hash, permisos y el registro del servidor. |
| Puerto ocupado | Cambia `--port`, por ejemplo a `5092`, y utiliza esa misma dirección en el navegador. |
| Visor 3D vacío o pérdida de contexto | Comprueba WebGL 2, aceleración gráfica y acceso a `esm.sh`. Guarda/exporta antes de recargar cuando sea posible. La búsqueda fotográfica sigue disponible. |
| Fotografía sin resultados | Comprueba que hay una persona visible con suficientes puntos; el catálogo puede no contener una pose compatible. |
| Video rechazado o sin reproducción | Comprueba tamaño, duración, dimensiones y compatibilidad de códec con navegador y OpenCV. |
| Fotograma devuelve 404 | La sesión puede haber caducado; vuelve a analizar el video para obtener una nueva sesión. |
| Avisos de configuración de Ultralytics | Comprueba permisos de escritura en su directorio de configuración del usuario. En la auditoría el sandbox bloqueó esos escritos auxiliares, aunque la consulta fotográfica respondió correctamente. |
