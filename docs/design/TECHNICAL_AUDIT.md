# Auditoría técnica de Pose Finder

**Revisión auditada** · `839ec8eaf6c6fa7dff3730d71fcba228a55654da`, revisión visible de `main`, 1 de diciembre de 2026. [Repositorio] · [Revisión auditada]

## Resumen ejecutivo

Pose Finder ya tiene un **editor de maniquí 3D** y tres flujos conectados a un servidor local: buscar en la galería desde el maniquí, buscar desde una foto y encontrar coincidencias del maniquí en un video cargado. El maniquí conserva sus rotaciones en tres dimensiones. Para buscar se proyecta a 2D, el mismo espacio de los puntos detectados por YOLO. Esta distinción define el alcance del rediseño. [Visor y rig] · [Proyección] · [API]

**Workspace** puede reutilizar las búsquedas y las miniaturas. **Pose Editor** puede ampliar el visor Three.js y su inspector con complejidad media si se conserva el maniquí procedural. **Comparison View** puede empezar mostrando una consulta y una referencia enfrentadas con las métricas existentes. Una superposición dinámica o un desglose por segmento requiere exponer datos que hoy quedan en el servidor. La recuperación fiel de profundidad, rotaciones óseas y geometría humana desde los puntos 2D actuales requiere otro pipeline y una validación independiente. [Comparador] · [Búsqueda HTTP] · [Resultados web]

La prioridad técnica es reproducir el arranque y verificar los tres flujos con peso, índice y medios de prueba acordados. Flask se importa en el servidor, pero carece de versión en el manifiesto. El peso y los datos generados se gestionan fuera del código versionado. El README de datos describe COCO, mientras el script auditado genera un conjunto MPII en formato compatible con YOLO Pose. [Dependencias declaradas] · [Arranque] · [Exclusiones Git] · [README de datos] · [Preparación MPII]

### Alcance y certeza

- **Verificado en código** identifica contratos, llamadas, datos y comportamiento deducible del flujo implementado. La categoría «Implementada y operativa» de la matriz indica un camino conectado bajo sus prerrequisitos.
- **Evidencia registrada** identifica cifras y observaciones guardadas por el proyecto. Su reproducción queda pendiente.
- **Inferencia** identifica un efecto razonado a partir del código, pendiente de confirmación en ejecución. **Propuesta** identifica alcance futuro y estimaciones relativas.
- Revisión estática de archivos fijados al SHA y de su historial inmediato mediante GitHub. El índice, las imágenes de galería y el peso binario de referencia no estuvieron disponibles para una prueba de extremo a extremo. La sesión local reportó Python 3.10.11 y ausencia de Flask, OpenCV y Ultralytics en ese intérprete. No se probaron renderizado en navegador, accesibilidad con tecnologías de asistencia, códecs ni tiempos de respuesta. Se ejecutaron tres comprobaciones aisladas del descriptor con NumPy 1.26.4: invariancia a traslación y escala, asimetría de cobertura (0,636 y 1,000) y rechazo de una pose vacía. La revisión de UI usa la skill instalada `web-design-guidelines`.

## 1. Stack tecnológico

| Capa | Verificado en la revisión |
| --- | --- |
| Interfaz | HTML5, CSS y JavaScript nativo en un módulo ES. DOM imperativo, eventos, `fetch`, `FormData`, `structuredClone` y URLs de objeto. La entrada web carga el módulo directamente. [HTML] · [Búsqueda web] · [Entradas web] |
| Render 3D | Three.js **0.169.0** y `OrbitControls` importados desde `esm.sh`. `WebGLRenderer`, cámara de perspectiva, mallas primitivas, matrices, cuaterniones, raycasting, luces, suelo, cuadrícula y sombras. El render limita la densidad a 2× y corre en un bucle de `requestAnimationFrame`. [Imports web] · [Visor y rig] · [Arrastre] · [Bucle de render] |
| Servidor activo | Python, objetivo **3.11 de 64 bits**, y **Flask** sin pin en `requirements.txt`. Sirve el frontend y rutas HTTP/JSON, multipart y JPEG. Usa módulos estándar y estado en proceso. El arranque usa el servidor de desarrollo Flask con hilos. [Dependencias declaradas] · [Servidor] · [Arranque] |
| Inferencia y cálculo | `ultralytics==8.3.203`, `torch==2.7.1`, `torchvision==0.22.1`, `numpy==1.26.4` y `opencv-python==4.10.0.84` declarados. Ultralytics ejecuta el peso pose, NumPy describe y compara, OpenCV decodifica medios y genera JPEG. [Dependencias declaradas] · [Detector] · [Comparador] · [Video] |
| Preparación y exploración | `pandas==2.2.3`, `matplotlib==3.9.4`, `Pillow==11.3.0`, `PyYAML==6.0.2`, `ipykernel==6.29.5`. SciPy se importa para leer las anotaciones MPII y para el emparejamiento de evaluación. Su versión directa no figura en el manifiesto. [Dependencias declaradas] · [Preparación MPII] · [Evaluación de recuperación] · [Notebook de exploración] |
| Declaradas fuera del camino HTTP activo | `fastapi==0.121.2`, `uvicorn==0.38.0`, `pydantic==2.12.4`, `python-multipart==0.0.20`, `onnx==1.17.0` y `onnxruntime==1.20.1`. El historial muestra que la revisión auditada retira `src/Video_poses.py`, que usaba FastAPI y MediaPipe; los flujos actuales invocan Flask y Ultralytics con peso local. [Dependencias declaradas] · [Revisión auditada] · [Servidor] · [Detector] |

El manifiesto fija dependencias principales y deja abiertas las transitivas. El experimento versionado registra un entorno diferente: Python 3.13, Torch `2.14.1+cu130`, Torchvision `0.29.1+cu130`, NumPy `2.4.6` y Ultralytics `8.3.203`. Son valores registrados en la configuración experimental, con compatibilidad pendiente frente al entorno objetivo de la aplicación. [Dependencias declaradas] · [Configuración experimental]

## 2. Arquitectura actual

| Área | Archivos y responsabilidad |
| --- | --- |
| `app/` | `index.html` organiza una pantalla; `styles.css` define el layout y los estados visuales; `app.js` contiene presets, rig, cámara, edición, proyección, estado, peticiones y renderizado de resultados. [HTML] · [CSS] · [JS] |
| `src/` | `server.py` sirve UI y API. `buscador_poses.py` prepara descriptores, carga el detector, indexa, busca y ofrece una CLI y evaluación offline. `buscador_video.py` aplica el mismo descriptor a fotogramas y conserva JPEG por sesión. [Servidor] · [Buscador de poses] · [Video] |
| `data/` | `preparar_datos.py` descarga o acepta insumos locales de MPII, divide por grupo de origen, convierte etiquetas, prepara oclusiones sintéticas en train y escribe imágenes, etiquetas, selección y manifiestos. `README.md` describe un flujo COCO anterior. [Preparación MPII] · [README de datos] |
| `notebooks/` y `eval/mpii_01/` | Exploración del dataset, entrenamiento y selección de YOLO, experimentos de oclusión, tablas y configuración. El notebook de entrenamiento usa rutas de Colab/Drive y tiene una celda que indexa y prueba una foto. [Notebook de exploración] · [Notebook de entrenamiento] · [Modelo elegido] · [Oclusión] |
| Raíz y documentación | `requirements.txt` y reglas Git. `docs/a` es un archivo vacío. Los datos procesados, muchos directorios de salida, videos y extensiones de pesos se excluyen por reglas de Git. [Dependencias declaradas] · [Exclusiones Git] · [Marcador docs] |

### Ejecución y estado

1. **Preparación e indexación.** `python data/preparar_datos.py` genera por defecto `data/processed/posefinder_mpii`. La CLI `python src/buscador_poses.py indexar --datos RUTA_DATASET --pesos RUTA.pt` lee `RUTA_DATASET/seleccion.json` y crea allí `indice_poses.json`. Ese JSON contiene referencias y metadatos; los descriptores se calculan al cargarlo. [CLI de datos] · [Indexación] · [CLI de poses]
2. **Arranque de la app.** `python src/server.py --indice RUTA_DATASET/indice_poses.json --pesos RUTA.pt` abre por defecto `127.0.0.1:5000`. Los defaults del servidor son `data/indice_poses.json` y `eval/mpii_01/modelo_elegido.pt`. Con la salida MPII predeterminada hay que indicar el índice. `main` requiere un índice válido antes de servir la página y mantiene sus arrays NumPy en memoria. Importar el objeto Flask por sí solo deja `INDICE` sin inicializar. El peso se carga al solicitar imagen o video. [Arranque] · [Servidor] · [Carga del modelo]
3. **Estado cliente.** El módulo mantiene `pose`, `locked`, `selected`, `hovered`, `selectedCategory`, archivos seleccionados y `searchToken` en memoria. `updateUI` actualiza controles y llama a `syncRig`, que aplica rotaciones y materiales y escribe lecturas al DOM. Las tres búsquedas escriben en `referenceImagesArea`. `pose-search-requested`, `pose-media-loaded` y `window.applyDetectedPose` son puntos de extensión expuestos. En el flujo web auditado nadie consume esos eventos para reconstruir una pose detectada. [Estado web] · [Sincronización y edición] · [Búsqueda web] · [Entradas web]
4. **Acoplamiento.** La frontera HTTP permite conservar el Python al rediseñar. Dentro del frontend, escena, inspector y DOM se conocen directamente por IDs y estado compartido. Cambiar la cámara o su proyección puede alterar el significado de una consulta. En Python, `buscador_video.py` depende de ayudantes privados de `buscador_poses.py`, incluidos `_espejo` y `_comparar`. El modelo y el bloqueo son globales al proceso; índice y fotogramas usan memoria y sistema de archivos local. [Proyección] · [Sincronización y edición] · [Servidor] · [Video]

### Diagrama de la arquitectura actual

```mermaid
flowchart LR
    subgraph client ["Navegador"]
        web["HTML y CSS · app.js"]
        rig["Three.js · edición y proyección 2D"]
        results["Galería, foto y fotogramas"]
    end
    subgraph service ["Proceso Python local"]
        flask["Flask · server.py"]
        poseSearch["buscador_poses.py · NumPy"]
        videoSearch["buscador_video.py · OpenCV"]
        model["YOLO Pose · Ultralytics"]
    end
    subgraph offline ["Preparación y evaluación"]
        prep["preparar_datos.py"]
        notebook["Notebooks · Colab"]
        cli["CLI buscador_poses.py indexar"]
    end
    subgraph datastore ["Archivos locales"]
        dataset["seleccion.json e images por partición"]
        weights["Peso .pt"]
        gallery["indice_poses.json"]
        frames["Temporal de subida y JPEG por sesión"]
    end
    cdn["esm.sh · Three.js 0.169.0"]

    web -->|"Eventos DOM"| rig
    cdn -.->|"Módulos ES"| rig
    flask -->|"Sirve HTML, CSS y JS"| web
    rig -->|"POST puntos 2D"| flask
    web -->|"POST foto o video con puntos"| flask
    flask -->|"JSON, miniaturas y JPEG"| results
    flask -->|"Cargar índice y buscar"| poseSearch
    flask -->|"Analizar video"| videoSearch
    videoSearch -->|"Extraer y comparar poses"| poseSearch
    poseSearch -->|"Inferencia"| model
    weights -->|"Cargar peso local"| model
    gallery -->|"Construir arrays"| poseSearch
    flask <-->|"Guardar subida y servir JPEG"| frames
    videoSearch -->|"Leer temporal y guardar JPEG"| frames
    prep -->|"Generar dataset"| dataset
    dataset -->|"Entrenar y evaluar"| notebook
    notebook -->|"Exportar peso elegido"| weights
    dataset -->|"Leer referencias train"| cli
    weights -->|"Inferir puntos para el índice"| cli
    cli -->|"Escribir JSON"| gallery
    dataset -->|"Leer imagen para recorte"| flask
```

Las cajas de Flask, búsqueda, video y modelo representan módulos del mismo proceso durante el uso web. La preparación y el entrenamiento se ejecutan fuera de ese proceso. [Servidor] · [Indexación] · [Video] · [Notebook de entrenamiento]

### Contratos web

| Ruta | Entrada, salida y efectos |
| --- | --- |
| `GET /` y `GET /<nombre>` | HTML y lista permitida `index.html`, `styles.css` y `app.js`. [Servidor] |
| `GET /api/estado` | JSON `listo` y `referencias`, con el número de poses válidas en memoria, no necesariamente imágenes únicas. [Estado HTTP] |
| `POST /api/buscar` | JSON `poses` con 1 a 16 matrices finitas `17×3`, `top` de 1 a 30 y `espejo`. Devuelve `resultados` con `id`, ruta relativa, distancia, ángulo, cobertura, espejo, índice de vista y metadatos de fuente/licencia. El frontend solicita 12 y activa espejo. [Búsqueda HTTP] · [Búsqueda web] |
| `GET /api/recorte/<id>` | JPEG con recorte alrededor de la caja, margen del 15 % del lado mayor, sobreimpresión opcional `esqueleto`, espejo opcional y altura limitada a 480 px. `id` corresponde a la posición dentro de las referencias persistidas. [Recortes] |
| `POST /api/imagen` | Multipart `imagen`, `top` y `espejo`. OpenCV decodifica la imagen; el error sugiere JPG, PNG o WebP. Responde con los resultados de galería, cantidad de personas utilizables y previsualización JPEG en data URL con la detección elegida. [Imagen HTTP] |
| `POST /api/video` | Multipart `video`, `poses` como JSON, `tolerancia` y `espejo`. Responde al terminar con sesión, contadores y frames con segundos, ángulo, similitud, vista, espejo y URL. La decodificación depende de OpenCV y sus códecs disponibles. [Video HTTP] · [Video] · [OpenCV VideoCapture] |
| `GET /api/video/frame/<sesion>/<archivo>` | JPEG de una coincidencia, con nombre de frame y formato de sesión validados. Su disponibilidad depende de los archivos temporales y la limpieza de sesiones. [Video HTTP] · [Video] |

## 3. Inteligencia artificial y visión por computadora

### Datos, modelos y evidencia de evaluación

- **Verificado en código.** `data/preparar_datos.py` usa MPII Human Pose, con 1 500 imágenes reales de entrenamiento, 200 de validación y 200 de prueba por defecto. Mapea 12 articulaciones de extremidades a un esquema de 17 posiciones COCO. Los cinco puntos faciales quedan con visibilidad 0. Las etiquetas YOLO guardan caja y coordenadas normalizadas más visibilidad 0/1/2. En inferencia, la tercera columna pasa a ser confianza en [0,1]. Los registros de entrenamiento incluyen las copias sintéticas generadas si están habilitadas y el indexador toma todos los registros `train`. [Preparación MPII] · [Etiquetas MPII] · [Selección MPII] · [CLI de datos] · [Indexación] · [Validación de pose]
- **Evidencia registrada.** El notebook evalúa `yolo11n-pose` y `yolo11s-pose` originales y ajustados A/B. Selecciona `yolo11s-pose ajustado_B` por el criterio de mAP50–95 de pose entre ajustados sujetos a la latencia objetivo. Figura con 9 902 940 parámetros, 40 épocas, mAP50 0,9339, mAP50–95 0,6768 y predicción media/p95 de 12,52/15,24 ms en Tesla T4. El `yolo11s-pose` original registra mAP50–95 de 0,6938. La prueba final, la velocidad de la aplicación y el mínimo de 20 revisiones manuales figuran pendientes. [Notebook de entrenamiento] · [Modelo elegido] · [Validación registrada]
- **Evidencia registrada.** El resumen de oclusión registra PCK de 68,12 % en puntos ocultos y 87,07 % en visibles para el ajuste B seleccionado, frente a 73,04 % y 92,74 % para el YOLO11s original en ese experimento. Estos valores describen detección de puntos en la muestra experimental. `evaluar_recuperacion` es un evaluador aparte. Compara un ranking ideal con keypoints anotados contra uno predicho, empareja cajas por IoU mediante asignación óptima y calcula `recall_at_K`, ángulo recuperado e ideal. Parte de consultas con predicción utilizable. Sus resultados y su equivalencia con la deduplicación y el umbral de cobertura de producción quedan pendientes de verificación. [Oclusión] · [Evaluación de recuperación] · [Búsqueda de poses]

### Flujo de inferencia y representación

1. **Detección.** `cargar_modelo` exige un archivo local y llama a `YOLO(..., task="pose")`. `_personas` llama a `predict` con `imgsz` configurable, `conf=0.25`, `iou=0.7` y `half=False`. Extrae `boxes.xyxy`, `keypoints.xy` y `keypoints.conf`. `extraer_poses` exige caja válida y al menos seis puntos corporales con confianza ≥ 0,4. El descriptor hace una validación adicional de coordenadas útiles. La foto web toma la persona utilizable con mayor área y verifica el SHA del peso contra el índice si hay huella. [Detector] · [Descriptor] · [Imagen HTTP]
2. **Rig 3D a COCO 2D.** `JOINTS` enumera cuello y seis pares bilaterales. El estado almacena tres rotaciones Euler por articulación y los grupos hijos heredan la transformación del padre. `rigKeypoints` proyecta 12 pivotes más una nariz sintética a píxeles, con Y hacia abajo y confianza 1. Ojos y orejas quedan a cero. La proyección asigna confianza a esos pivotes sin prueba de visibilidad, oclusión o encuadre. `buildQueryPoses` usa la cámara presente o recorre ocho azimuts de 45° a elevación y distancia fijas. Esta opción cubre varias direcciones horizontales; los otros ángulos dependen de la vista manual. [Articulaciones] · [Visor y rig] · [Sincronización y edición] · [Proyección]
3. **Galería.** `crear_indice` corre YOLO sobre train y persiste una entrada por persona con ruta, caja, puntos, origen/licencia opcionales, SHA del peso e `imgsz`. `cargar_indice` exige partición train y rutas relativas en `images/train`. `_construir` descarta cajas con altura menor a 64 px o descriptores inválidos y almacena arrays densos. El orden de referencias fija los IDs de recorte de ese índice. [Indexación] · [Construcción del índice] · [Recortes]
4. **Video.** OpenCV usa FPS y conteo declarados por el archivo; si el FPS es inválido, usa 30. El primer pase toma unas cuatro muestras por segundo con `imgsz=640`. Por frame busca la mejor persona y vista por ángulo, con cobertura ≥ 0,60 y tolerancia de 15°/22°/30°. Guarda hasta 400 candidatos. La confirmación usa `imgsz=960` y el 80 % del umbral inicial. Deduplica candidatos por pose con cobertura ≥ 0,50 y diferencia ≤ 6°, priorizando los de menor ángulo en todo el clip. La salida se ordena por coincidencia y ofrece timestamps estimados como frame/FPS. Se guardan frames completos en JPEG, sin keypoints ni trayectoria de seguimiento en la respuesta. [Video] · [Procesamiento de frames] · [Respuesta de video]

### Métricas y búsqueda

| Concepto | Definición y consecuencia |
| --- | --- |
| Descriptor | `descriptor` añade centro de hombros y pelvis cuando ambos extremos son fiables. Centra por pelvis, hombros o promedio fiable y divide por longitud de torso con alternativas de escala. Genera 19 puntos y 14 direcciones unitarias de segmentos. Pesos de segmentos combinan confianza del extremo menos fiable, peso anatómico y reducción por escorzo. [Descriptor] |
| Ángulo medio | Media ponderada de `acos(dot)` en grados entre direcciones 2D de segmentos comunes. Mide direcciones proyectadas. Una rotación en profundidad o una diferencia de cámara puede cambiar el valor. [Comparador] · [Proyección] |
| Distancia para ranking | `0,7 × d_ang + 0,3 × d_co + (1 − cobertura)` por defecto. `d_ang` usa la media ponderada de `1 − cos`. `d_co` usa distancia cuadrática media ponderada entre puntos normalizados. Ponderación por la confianza de ambas poses. Comparaciones sin segmentos comunes reciben distancia infinita. [Comparador] |
| Cobertura | Fracción ponderada de segmentos presentes en la consulta que aparecen en la referencia. Es direccional. Galería exige ≥ 0,50 después de elegir variante espejo por menor distancia. Puede servir para explicar cuánta evidencia respalda una coincidencia. [Comparador] · [Búsqueda de poses] |
| Búsqueda exhaustiva | NumPy compara el índice completo por vista y, si se pide, una variante con X negada e índices izquierda/derecha intercambiados. `buscar_pose` ordena de forma estable, deduplica por imagen y corta a `top`. El servidor reúne las vistas por imagen, conserva la menor distancia y vuelve a ordenar. El coste para N poses y V vistas incluye comparación O(VN) y ordenaciones O(VN log N), con número de articulaciones fijo. [Construcción del índice] · [Comparador] · [Búsqueda de poses] · [Búsqueda HTTP] |
| Porcentajes de UI | Galería y video muestran `round(max(0, 1 − ángulo/60) × 100)`, con redondeo en sus lenguajes respectivos. Es una escala visual derivada del ángulo. Las sugerencias locales usan otra escala, basada en la diferencia Euler media de ejes desbloqueados dividida por 175, y devuelven 100 % si todos están bloqueados. La búsqueda de galería puede mostrar un porcentaje menor por encima de otro porque ordena por distancia compuesta. [Sugerencias] · [Resultados web] · [Respuesta de video] |

**Inferencia.** La proyección y el descriptor reducen efectos de traslación y escala 2D, pero las diferencias de cámara, oclusión y escorzo pueden dominar una comparación. Una misma proyección admite varias configuraciones 3D. Para una comparación reproducible deben conservarse la vista enviada, el espejo que ganó, la cobertura y el conjunto de puntos usado. [Proyección] · [Descriptor] · [Comparador] · [Búsqueda HTTP]

## 4. Matriz de capacidades funcionales

Estados basados en la revisión estática. Una capacidad técnicamente inviable requiere otro tipo de datos o un cambio de arquitectura. La comprobación de ejecución queda definida en el alcance.

| Capacidad | Estado | Evidencia y alcance |
| --- | --- | --- |
| Manipular y visualizar maniquí 3D | Implementada y operativa | Pivotes y primitivas Three.js, órbita, botones frente/lado/espalda, raycast y sliders. [Visor y rig] · [Sincronización y edición] · [Arrastre] |
| Aplicar presets, sugerencias, espejo, reset y bloqueos | Implementada y operativa | 5 presets, 11 sugerencias locales en 10 categorías, hasta 4 visibles. Presets y reset respetan bloqueos. En espejo, si se bloquea un lado de un par se omite el par. [Presets] · [Sincronización y edición] · [Sugerencias] |
| Búsqueda de galería por maniquí | Implementada y operativa | Una u ocho proyecciones, mezcla por distancia y resultados con recortes. Requiere índice válido y archivos de galería. [Proyección] · [Búsqueda HTTP] · [Recortes] |
| Búsqueda de galería por foto | Implementada y operativa | Vista previa, detección de la persona mayor y resultados. Requiere además OpenCV, Ultralytics y el peso compatible con el índice. [Imagen HTTP] · [Entradas web] |
| Selección de persona en una foto | Parcialmente implementada | `buscar_imagen`/CLI permite elegir la persona utilizable ordenada por tamaño; la web elige la de mayor caja. [Búsqueda CLI] · [CLI de poses] · [Imagen HTTP] |
| Buscar la pose del maniquí en video cargado | Implementada y operativa | Dos pases, deduplicación, tolerancia y salto en el reproductor al pulsar un frame. Petición HTTP larga, requiere peso, códec utilizable y espacio temporal. [Video HTTP] · [Video] · [UI video] |
| Indexar y evaluar offline | Implementada y operativa | CLI de índice; función `evaluar_recuperacion` y evaluación del detector en notebook como puntos de entrada distintos. Prueba final y revisión manual siguen pendientes en el informe del modelo. [CLI de poses] · [Evaluación de recuperación] · [Modelo elegido] |
| Filtrar sugerencias por categoría | Implementada y operativa | Filtra los presets locales y aplica la primera sugerencia de la categoría si existe. [Sugerencias] · [Categorías] |
| Explorar toda la galería y filtrar por texto o categoría | No implementada | Las rutas devuelven un top de coincidencias; el menú local cambia el maniquí y las sugerencias. No existe metadato de categoría en el índice de búsqueda actual. [Indexación] · [Búsqueda HTTP] · [Categorías] |
| Transferir una detección al maniquí | Parcialmente implementada | `applyDetectedPose` acepta rotaciones del rig ya preparadas. Los endpoints web de foto y video no devuelven esas rotaciones ni invocan un adaptador. [Sincronización y edición] · [Imagen HTTP] · [Video HTTP] |
| Mostrar métricas agregadas y esqueleto en referencias | Implementada y operativa | Tarjetas con ángulo o porcentaje, indicador de espejo y recorte JPEG anotado; la API de galería también devuelve distancia y cobertura. [Recortes] · [Resultados web] · [Búsqueda HTTP] |
| Comparación dedicada, selección A/B, overlay, métricas por segmento | No implementada | El algoritmo contiene datos intermedios reutilizables. La API envía métricas agregadas y los puntos de referencias quedan en el índice. [Comparador] · [Búsqueda HTTP] · [Resultados web] |
| Guardar, importar o exportar poses editadas, historial y deshacer | No implementada | Estado cliente en memoria. En el flujo revisado la CLI admite un JSON COCO 2D para consulta, separado del estado Euler del editor. [Estado web] · [CLI de poses] |
| Webcam, seguimiento temporal, progreso granular y cancelación | No implementada | Input de archivo, reproductor local, procesamiento síncrono de frames independientes y respuesta al terminar. [HTML] · [Video HTTP] · [Procesamiento de frames] |
| Comparar profundidad real de humanos o recuperar exactamente un rig 3D de una sola proyección | Técnicamente inviable con la arquitectura actual | Los puntos llevan X, Y y confianza. La profundidad, escala métrica y orientación ósea 3D no están observadas. La estimación aproximada exige otro modelo o restricciones; la reconstrucción métrica exige información adicional según el alcance. [Detector] · [Proyección] · [Comparador] |

## 5. Interfaz gráfica actual

La única pantalla presenta el maniquí a la izquierda con un viewport de 250 px, selección de articulaciones, sliders, presets, bloqueos, espejo, reset, categorías y sugerencias. En el centro hay dos elementos funcionales: el botón de búsqueda y la superficie compartida de resultados. A la derecha están las entradas de foto y video, sus vistas previas y su estado. La barra superior muestra «Buscar Pose» como única pestaña; el código no la conecta a un enrutador ni a otras pantallas. Los resultados de galería muestran tarjetas y enlace a fuente si existe. Las tarjetas de video saltan al timestamp en el reproductor. [HTML] · [CSS] · [Resultados web] · [UI video]

El CSS implementa una cuadrícula de tres columnas (340 px / flexible / 320 px), dos bajo 1 200 px y una bajo 980 px. Usa fuente de sistema, azul oscuro, acentos cian, turquesa y ámbar, bordes y radios repetidos, colores literales y estilos inline. Las primitivas reutilizables son clases de botones, paneles, tarjetas, filas y grids; `renderResults` y `renderVideoResults` comparten estilos, con lógica DOM duplicada para la tarjeta. La UI de estado, el ciclo de vida de la escena y su renderizado viven en el mismo archivo. [CSS] · [HTML] · [Resultados web] · [UI video] · [Bucle de render]

### Hallazgos de UI y accesibilidad

- [app/index.html:10][Encabezado] — La página carece de `h1` y enlace de salto al área principal.
- [app/index.html:31][Visor HTML] — El canvas carece de descripción alternativa. El inspector nativo sí ofrece edición por teclado; la órbita libre se opera por puntero, con tres vistas discretas como alternativa.
- [app/index.html:72][Sliders] — Las etiquetas adyacentes de Pitch, Roll y Yaw carecen de asociación con los inputs. Los selectores de preset, vista y tolerancia dependen de `title`. [Selectores] · [Video HTML]
- [app/styles.css:394][Inputs ocultos] — Los inputs de archivo usan `display:none` y la etiqueta no es un control enfocable. La carga mediante teclado queda sin un punto de tabulación nativo.
- [app/index.html:114][Resultados HTML] — La región de resultados y los estados de carga/error se actualizan por DOM sin región viva. El área central comienza vacía. [Entradas web] · [UI video]
- [app/app.js:1003][Tarjeta clicable] — El salto al fotograma cuelga del `click` de un `article` sin control interactivo ni manejo de teclado.
- [app/app.js:408][Sincronización y edición] — Selección y bloqueos se comunican por clase, color y texto parcial. Las opciones seleccionadas y los botones de vista deberían exponer su estado y tener foco visible y contrastado. El CSS se apoya en foco nativo y declara estilos de hover.
- [app/app.js:872][Búsqueda web] — El desplazamiento suave al buscar o abrir un fotograma no consulta `prefers-reduced-motion`. [Tarjeta clicable]
- [app/app.js:803][Resultados web] — Recortes con texto alternativo genérico y resultados sin dimensiones intrínsecas declaradas en HTML. La altura CSS de 220 px ya reserva espacio. El área usa carga diferida para todas las miniaturas. [CSS de resultados]
- [app/index.html:138][Video HTML] — El texto promete detectar y reflejar la pose. El flujo enviado busca la pose del maniquí en el clip. La etiqueta «Categorías de referencia» también puede sugerir que cambia el índice, aunque solo filtra sugerencias y aplica presets. [UI video] · [Categorías]

## 6. Matriz de viabilidad del rediseño

**Propuesta.** Minimalist 3D Workspace combina una distribución orientada a tareas — barra de espacios, viewport o resultados como zona principal e inspector contextual — con superficies monocromáticas, tipografía de sistema y estados de alta legibilidad. Los estados de foco, selección y bloqueo deben tener señales además del color. En pantalla estrecha, la prioridad cambia con el espacio activo y los paneles secundarios se disponen después o se colapsan. Esta dirección incorpora principios de las referencias visuales aportadas por el usuario sin requerir un nuevo framework.

| Espacio y alcance | Reutilizar | Desarrollar | Dependencias adicionales | Restricciones y complejidad | Alternativa incremental |
| --- | --- | --- | --- | --- | --- |
| **Workspace** · Elegir consulta y buscar | Presets, sugerencias, `buildQueryPoses`, recortes, resultados y las tres rutas existentes. [Sugerencias] · [Proyección] · [API] | Navegación entre espacios, selector explícito de consulta (pose/foto/video), galería y selección de referencia, estados de carga/vacío/error, reproducción contextual. Inicializar la salud mediante `/api/estado` si aporta un estado accionable. | Ninguna para el MVP. DOM, CSS, Fetch y controles nativos. Flask correctamente declarado y artefactos son prerrequisitos operativos. | **Media.** La API da top fijo desde la UI, sin paginación, catálogo o filtro semántico. La categoría actual solo afecta presets. El video bloquea una petición durante el análisis. | Presentar el top actual en un panel con controles existentes. Mantener la API y posponer catálogo, filtros del corpus y trabajos asíncronos hasta que se aprueben. |
| **Pose Editor** · Maniquí procedural interactivo | `JOINTS`, pivotes, `syncRig`, `applyPoseToMannequin`, arrastre y OrbitControls; presets, bloqueos, espejo y cámara. [Visor y rig] · [Sincronización y edición] · [Arrastre] | Viewport dominante, inspector accesible, modos de cámara y selección, ciclo de vida de escena, reproducción del estado entre espacios y política de límites coherente. Vistas adicionales e historial según alcance aprobado. | Ninguna para el rig existente. Si se aprueba un personaje con malla y huesos, considerar `GLTFLoader` desde la misma versión de Three.js y un activo glTF/GLB autorizado con mapa de articulaciones. Solver adicional solo si controles con cadenas lo requieren. [Módulos Three.js r169] | **Media** con primitivas y reglas actuales; **alta** con malla skinned, retargeting, cinemática inversa multieslabón o control de contactos. Arrastre en plano de cámara; pivotes fijos y límites parciales. La nueva geometría debe preservar la proyección COCO. | Redimensionar y reutilizar una sola escena, vista y estado. Mantener la topología del rig. Usar el inspector como alternativa al arrastre. Evaluar el modelo skinned en una fase aislada. |
| **Comparison View** · Consulta contra coincidencia | Foto anotada, recortes, frame, distancia, ángulo, cobertura, vista/espejo de galería y datos de frame. [Resultados web] · [Búsqueda HTTP] · [Imagen HTTP] · [Video HTTP] | Selección A/B, instantánea de consulta y vista ganadora, dos paneles, unidades, cobertura y origen. Para overlay y desglose, contrato con puntos y confianza, crop/transformación de espejo, geometría de alineación y contribuciones por segmento. Añadir datos de inferencia para foto/video si se incluye esa variante. | Ninguna para comparación 2D agregada o SVG/Canvas 2D. Un overlay dinámico requiere datos y contrato adicional, con NumPy y Three.js reutilizables. | **Media** con métricas agregadas y recortes. **Alta** con overlay o comparación arbitraria entre dos referencias. En video la API omite cobertura y keypoints. Los IDs del índice se pueden reasignar al regenerarlo. Los porcentajes de sugerencias y búsqueda tienen escalas distintas. | Primera versión con consulta y referencia lado a lado usando las respuestas vigentes. Capturar localmente la vista consultada del maniquí y mostrar datos agregados. Exponer puntos 2D por ID y diagnósticos en una ampliación solo si se confirma el overlay. |
| **Comparison View** · Comparación espacial humana | La escena 3D sirve para visualizar un segundo rig manual. El comparador actual aporta un baseline 2D. [Visor y rig] · [Comparador] | Estimación o captura 3D, convenciones de unidades y cámara, retargeting, control de incertidumbre y validación en poses representativas. | Modelo de estimación 3D o entrada multivista/de profundidad según el requisito. Elegir un peso y su runtime tras un prototipo autorizado. | **Muy alta.** Los contratos y el índice actuales carecen de coordenadas Z. Una estimación monocular produce una solución plausible con supuestos. | Comparar humanos en 2D o comparar dos poses sintéticas del rig en 3D si ambas tienen estado Euler conocido. |

### Límites técnicos para un MVP

- **Workspace.** Cada resultado debe conservar su consulta y modalidad aunque el usuario siga editando. El backend puede mantenerse local y servir los mismos recursos. La navegación puede usar hash o estado de URL para el espacio y controles compartibles; archivos subidos y estado efímero permanecen en la sesión del cliente. [Estado web] · [Búsqueda web] · [Entradas web]
- **Pose Editor.** Distinguir cámara editorial de cámara de consulta, o definir y hacer visible una relación explícita. Congelar la proyección en «Coincidir vista» al iniciar la búsqueda. El criterio de regresión es repetir la misma pose y cámara con el mismo índice y comprobar proyección, resultados y métricas. [Proyección] · [Búsqueda HTTP]
- **Comparison View.** Preservar puntos y encuadre en el mismo sistema para cada panel. El servidor voltea el JPEG de recorte cuando se solicita espejo; una superposición calculada por separado debe transformar las coordenadas y la semántica izquierda/derecha de forma consistente. Una comparación entre referencias requiere un orden de consulta definido porque la cobertura es direccional. [Recortes] · [Comparador]
- **Criterios comunes propuestos.** Medir con set fijo de consultas, misma revisión del índice, mismos pesos y clientes objetivo. Registrar latencia de extremo a extremo por modalidad, degradación por cobertura/oclusión, navegación por teclado y comportamiento WebGL en el hardware objetivo. Definir los umbrales de aceptación después de medir el baseline. [Modelo elegido] · [Evaluación de recuperación] · [Bucle de render]

## 7. Riesgos y restricciones

| Prioridad | Evidencia e impacto | Tratamiento propuesto |
| --- | --- | --- |
| Alta · Arranque reproducible | El manifiesto omite Flask y no fija SciPy como dependencia directa. Los datos/peso tienen rutas predeterminadas distintas de la salida de preparación y el peso seleccionado se originó en Drive. Un entorno limpio depende de insumos ajenos al checkout. [Dependencias declaradas] · [CLI de datos] · [Arranque] · [Modelo elegido] | Documentar y probar una instalación con versiones aprobadas, SHA del peso, ruta del índice, datos y un caso por modalidad. |
| Alta · Contrato de pose | Las tres rotaciones del rig, COCO 2D y la visibilidad de anotaciones son representaciones distintas. El arrastre aplica límites a algunos ejes; los sliders y `applyPoseToMannequin` asignan valores por otra vía. Esto puede producir resultados inconsistentes al importar o editar. [Sincronización y edición] · [Arrastre] · [Proyección] · [Etiquetas MPII] | Especificar convenciones, restricciones por articulación y casos de paridad para los puntos 2D antes de cambiar el viewport. |
| Alta · Concurrencia cliente | `searchToken` protege únicamente maniquí contra maniquí. Foto y video escriben en la misma región de resultados y el selector puede cambiar durante una solicitud. **Inferencia:** una respuesta previa puede sustituir resultados nuevos o quedar asociada a otra previsualización. Las URLs de objeto se crean al cambiar archivo sin revocación visible. [Búsqueda web] · [Entradas web] · [UI video] | Una identidad por consulta y modalidad. Liberar recursos al cambiar archivo o desmontar el panel. Revisar el aborto en el cliente independientemente del trabajo en servidor. |
| Alta · Carga de video | Petición síncrona, límite de solicitud de 500 × 1024² bytes, duración estimada con metadatos (300 s), máximo 400 candidatos y lock de inferencia compartido con foto dentro de un proceso. La carga perezosa del modelo ocurre antes de ese lock. **Inferencia:** concurrencia inicial, esperas largas y recorte de la cobertura temporal al llegar al tope. [Servidor] · [Carga del modelo] · [Video HTTP] · [Procesamiento de frames] | Medir carga, memoria y disco. Emparejar el preview activo con la consulta. Si se pide progreso, cancelación real o uso compartido, definir trabajos, sus estados y su ciclo de vida. |
| Alta · Procedencia, privacidad y exposición | El manifiesto actual de MPII aporta origen pero no los campos Flickr/COCO/licencia que lee el indexador. Algunos resultados podrían ser copias sintéticas. La app guarda frames en disco y limpia sesiones antiguas al analizar otro video. El código configura CORS abierto y escucha local por defecto. [Selección MPII] · [Salidas MPII] · [Indexación] · [Servidor] · [Video HTTP] · [Limpieza video] | Confirmar derechos de uso y catálogo autorizado antes de publicar imágenes o pesos. Para uso compartido, decidir acceso, aislamiento de medios, retención y despliegue. |
| Media · Coherencia de modelo y ranking | Foto valida SHA contra el índice si existe; video no hace esa comprobación y usa `imgsz` propio. La validación de detección y el PCK registrado muestran diferencias según peso y visibilidad. **Inferencia:** resultados de foto y video pueden variar por motivo distinto al cambio de modalidad. [Imagen HTTP] · [Video HTTP] · [Video] · [Validación registrada] · [Oclusión] | Versionar modelo, índice, parámetros y métrica por modalidad. Comparar recuperación y latencia con ejemplos reales antes de ajustar umbrales. |
| Media · Dependencia del runtime gráfico | Los imports de CDN y la inicialización temprana del renderer ocurren en el módulo que conecta los eventos de toda la pantalla. **Inferencia:** un fallo de red/CDN o de contexto WebGL puede dejar también sin interacción el flujo de foto. El bucle continuo con sombras requiere medición en móviles o GPUs integradas. [Imports web] · [Visor y rig] · [Bucle de render] | Aislar el arranque del editor, indicar incompatibilidad y conservar el flujo de foto cuando falte WebGL. Evaluar distribución local si se requiere modo sin conexión. |
| Media · Escalabilidad de catálogo | La búsqueda ordena distancias exhaustivas y sirve miniaturas generadas a demanda. El UI de video muestra todos los frames devueltos en el mismo grid. **Inferencia:** corpus o clips más grandes pueden penalizar memoria, tiempo y lectura visual. [Búsqueda de poses] · [Recortes] · [UI video] | Medir volumen y perfiles antes de valorar paginación, caché adicional, optimización de ranking o virtualización. |

## 8. Decisiones pendientes y recomendaciones

1. **Restablecer una línea base reproducible.** Alinear preparación MPII, entorno Python, Flask/SciPy, peso, índice y licencias. Fijar un conjunto de pruebas de maniquí, foto y video. Conservar las salidas con el SHA de los insumos. Esto permite distinguir cambios de interfaz de variaciones del detector y del catálogo. [Arranque] · [Dependencias declaradas] · [Indexación] · [Modelo elegido]
2. **Conservar la frontera HTTP para el primer rediseño.** Aprovechar el mismo Flask y Three.js, con estado de consulta explícito y módulos de visor, inspector, cliente API y resultados que puedan verificarse por separado. Introducir rutas o paneles para los tres espacios una vez aprobada la navegación. El acoplamiento principal actual está dentro de `app.js` y en la proyección, por lo que una migración de framework o de backend tiene poco retorno en el MVP. [JS] · [API] · [Proyección]
3. **Definir el contrato de comparación antes de diseñar el detalle.** Mostrar ángulo, cobertura y espejo con unidades y disponibilidad por modalidad. Si se conserva el porcentaje, atribuirlo a la escala derivada del ángulo. Mantener la distancia compuesta como criterio de orden del catálogo. Acordar si el overlay requiere datos de consulta, referencia y frame, y qué normalización se verá. [Comparador] · [Búsqueda HTTP] · [Resultados web] · [Respuesta de video]
4. **Priorizar controles accesibles y regresiones en varios tamaños.** Asociar etiquetas, permitir activación con teclado, restaurar foco al cambiar de espacio, anunciar estados, respetar movimiento reducido y conservar equivalentes del arrastre. Probar viewport y tarjetas con contenido ancho, nombres largos y estados de error. [HTML] · [CSS] · [Arrastre] · [Tarjeta clicable]
5. **Decidir el nivel de edición y persistencia con ejemplos.** Separar el costo del maniquí procedural del costo de una malla con rig. Si se aprueba guardar o exportar, versionar el formato de pose del editor, convenciones y cámara antes de elegir almacenamiento. Mantener el JSON de consulta COCO como contrato independiente. [Articulaciones] · [Estado web] · [Proyección] · [CLI de poses]

### Preguntas que requieren aprobación del usuario

| Decisión | Pregunta |
| --- | --- |
| Alcance de Workspace | ¿La primera versión debe preservar foto y video además de la consulta por maniquí? ¿La selección se limita a sugerencias y coincidencias o requiere explorar un catálogo completo? |
| Nivel de Pose Editor | ¿Se acepta el maniquí procedural como modelo principal o se requiere una malla humana con rig? ¿Qué interacciones y persistencia son obligatorias: sliders, arrastre, deshacer, guardar o exportar? |
| Alcance de Comparison View | ¿Basta consulta contra referencia con métricas y recortes, o se requiere overlay 2D, comparación entre dos referencias, desglose por articulación o alguna forma de comparación 3D? |
| Métrica expuesta | ¿Se aprueba mostrar grados y cobertura como lectura principal y dejar el porcentaje como indicador auxiliar derivado? ¿Se conservará el orden actual por distancia compuesta? |
| Entorno y medios | ¿El producto seguirá siendo local o se compartirá por red? ¿Se requiere uso sin conexión? ¿Qué dispositivos, códecs, latencias y política de retención deben aceptarse? |
| Datos y derechos | ¿Qué peso, revisión del índice y colección se autorizan como referencia? ¿Se pueden mostrar imágenes de MPII y variantes sintéticas, o debe utilizarse otra galería con licencias y atribución confirmadas? |

Las propuestas de implementación quedan sujetas a estas decisiones.

[API]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L63-L341
[Arranque]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L344-L368
[Arrastre]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L481-L656
[Articulaciones]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L4-L18
[Bucle de render]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L1061-L1077
[Buscador de poses]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py
[Búsqueda CLI]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L251-L268
[Búsqueda HTTP]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L82-L131
[Búsqueda de poses]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L227-L248
[Búsqueda web]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L833-L878
[CSS]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/styles.css
[CSS de resultados]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/styles.css#L403-L451
[Carga del modelo]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L195-L200
[Categorías]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L1040-L1059
[CLI de datos]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/data/preparar_datos.py#L571-L590
[CLI de poses]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L418-L451
[Comparador]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L98-L124
[Configuración experimental]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/eval/mpii_01/configuracion.json
[Construcción del índice]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L80-L95
[Dependencias declaradas]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/requirements.txt
[Descriptor]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L38-L71
[Detector]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L128-L170
[Encabezado]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/index.html#L10-L24
[Entradas web]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L881-L955
[Estado HTTP]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L76-L91
[Estado web]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L184-L194
[Etiquetas MPII]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/data/preparar_datos.py#L244-L274
[Evaluación de recuperación]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L314-L415
[Exclusiones Git]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/.gitignore#L26-L57
[HTML]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/index.html
[Imagen HTTP]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L203-L285
[Imports web]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L1-L2
[Indexación]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L173-L223
[Inputs ocultos]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/styles.css#L376-L396
[JS]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js
[Limpieza video]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_video.py#L179-L187
[Marcador docs]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/docs/a
[Modelo elegido]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/eval/mpii_01/modelo_elegido.json
[Notebook de entrenamiento]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/notebooks/02_entrenamiento.ipynb
[Notebook de exploración]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/notebooks/01_exploracion.ipynb
[Oclusión]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/eval/mpii_01/pruebas_oclusion_modelos/oclusion_resumen.csv
[Preparación MPII]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/data/preparar_datos.py#L24-L41
[Presets]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L20-L182
[Procesamiento de frames]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_video.py#L74-L150
[Proyección]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L726-L773
[README de datos]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/data/README.md
[Recortes]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L134-L186
[Respuesta de video]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_video.py#L153-L176
[Resultados HTML]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/index.html#L104-L115
[Resultados web]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L778-L831
[Salidas MPII]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/data/preparar_datos.py#L537-L568
[Selección MPII]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/data/preparar_datos.py#L420-L481
[Selectores]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/index.html#L39-L52
[Servidor]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L23-L79
[Sincronización y edición]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L364-L479
[Sliders]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/index.html#L67-L77
[Sugerencias]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L658-L724
[Tarjeta clicable]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L988-L1006
[UI video]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L957-L1038
[Validación de pose]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_poses.py#L26-L34
[Validación registrada]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/eval/mpii_01/comparacion_validacion.csv
[Video]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/buscador_video.py
[Video HTML]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/index.html#L134-L151
[Video HTTP]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/src/server.py#L288-L341
[Visor HTML]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/index.html#L24-L37
[Visor y rig]: https://github.com/Walweko/posefinder/blob/839ec8eaf6c6fa7dff3730d71fcba228a55654da/app/app.js#L190-L359
[Repositorio]: https://github.com/Walweko/posefinder
[Revisión auditada]: https://github.com/Walweko/posefinder/commit/839ec8eaf6c6fa7dff3730d71fcba228a55654da
[Módulos Three.js r169]: https://github.com/mrdoob/three.js/tree/r169/examples/jsm
[OpenCV VideoCapture]: https://docs.opencv.org/4.10.0/d8/dfe/classcv_1_1VideoCapture.html
