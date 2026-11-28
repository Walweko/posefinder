# Preparación de datos de PoseFinder

`preparar_datos.py` descarga un subconjunto de COCO Keypoints 2017, convierte sus
anotaciones al formato de YOLO Pose y separa entrenamiento, validación y prueba.
Usa solamente bibliotecas incluidas en **Python 3.11 o posterior**. No requiere
GPU, cuenta de COCO ni instalar las dependencias de entrenamiento.

## 1. Archivos que debes colocar

| Archivo | Acción en tu repositorio |
|---|---|
| `preparar_datos.py` | Agregar como `data/preparar_datos.py`. |
| Este `README.md` | Reemplazar el antiguo `data/README.md`. |

El `README.md` de la raíz y los demás archivos no se cambian en esta etapa.

## 2. Ejecutar desde la raíz del proyecto

Abre una terminal en la carpeta `posefinder`, donde está el README principal.
Comprueba primero la versión de Python:

```bash
python --version
```

Para preparar el subconjunto inicial:

```bash
python data/preparar_datos.py
```

Si tu equipo utiliza `python3` en lugar de `python`, sustituye el nombre en los
comandos. En Windows también puedes usar `py -3.11` si tienes esa versión instalada.

La selección predeterminada tiene estas cantidades:

| Partición del proyecto | Imágenes | Procedencia |
|---|---:|---|
| Entrenamiento | 1 500 | COCO `train2017`. |
| Validación | 200 | Una selección de COCO `val2017`. |
| Prueba final reservada | 200 | Otra selección, separada, de COCO `val2017`. |

La prueba del proyecto no es el conjunto `test2017` oficial: sus etiquetas no
se distribuyen para una evaluación local normal. Validación y prueba se separan
antes de entrenar; no usar la prueba para elegir arquitectura, épocas o umbrales.

El script utiliza semilla 42, selecciona imágenes con al menos una persona con
seis puntos anotados y conserva las anotaciones válidas de las personas de esas
imágenes. El mínimo cuenta puntos visibles y puntos anotados aunque estén ocluidos.
La clase es `person`; no se crean categorías de posturas inventadas.

### Prueba pequeña opcional

Para comprobar primero el proceso con 100 imágenes en una carpeta independiente:

```bash
python data/preparar_datos.py --train 60 --val 20 --test 20 --salida data/processed/posefinder_piloto
```

Aunque selecciones pocas imágenes, la primera ejecución descarga el paquete
oficial de anotaciones, de aproximadamente **241 MB**. Después descarga únicamente
las fotografías seleccionadas, no el ZIP completo de todas las imágenes.
Necesitas espacio adicional para las anotaciones extraídas y las imágenes.
La velocidad y el espacio final dependen de la selección y de tu conexión.

## 3. Dónde se guarda cada cosa

| Ruta | Contenido |
|---|---|
| `data/cache/coco2017/` | ZIP y JSON oficiales de anotaciones, reutilizables. |
| `data/processed/posefinder/images/train/` | Fotografías de entrenamiento. |
| `data/processed/posefinder/images/val/` | Fotografías de validación. |
| `data/processed/posefinder/images/test/` | Fotografías de prueba reservada. |
| `data/processed/posefinder/labels/` | Etiquetas `.txt` separadas en las mismas tres particiones. |
| `data/processed/posefinder/data.yaml` | Configuración para el futuro entrenamiento con YOLO Pose. |
| `data/processed/posefinder/seleccion.json` | Parámetros, imágenes, etiquetas, procedencia y hashes de las anotaciones originales. |
| `data/processed/posefinder/resumen.json` | Conteos, exclusiones, hashes de imágenes y estado de la preparación. |
| `data/processed/posefinder/procedencia.csv` | Fuente e información de licencia por fotografía. |
| `data/processed/posefinder/revision_manual.csv` | Hasta 20 muestras de entrenamiento para revisar manualmente. |

Si cambias `--salida`, los archivos del dataset se crean en esa otra carpeta.
Las rutas predeterminadas se calculan desde la ubicación del script; no dependen
de la carpeta donde esté abierta la terminal. Las rutas relativas que tú indiques
con `--salida`, `--cache` o `--anotaciones` se interpretan desde la terminal.

`data.yaml` registra una ruta absoluta. Si mueves el dataset a otra computadora
o a Colab, vuelve a ejecutar la preparación con las mismas cantidades, semilla
y filtros, indicando la nueva `--salida`. Se reutilizan las imágenes y se
actualiza la ruta del YAML.

Las carpetas `data/cache/` y `data/processed/` están excluidas por el `.gitignore`
del repositorio base. **Sube a Git el script y este README; no las fotografías.**
Usa `git status` para comprobar qué archivos se incluirán en el siguiente commit.

## 4. Reanudar una interrupción

Si se corta internet o detienes el proceso, repite **el mismo comando**. El script
reutiliza la selección guardada y las imágenes que pasan su comprobación básica.
Los archivos `.part` permiten reanudar una transferencia cuando el servidor
acepta rangos; si no los acepta, ese archivo se descarga de nuevo.

Se intenta primero HTTPS sobre el bucket público de COCO. Como alternativa se
utilizan los enlaces HTTP del sitio oficial. No se desactiva la validación de
certificados TLS.

Si necesitas más tiempo de espera por conexión:

```bash
python data/preparar_datos.py --timeout 60 --reintentos 4
```

No cambies las cantidades, la semilla o los filtros dentro de una salida que ya
tenga `seleccion.json`. Para un experimento distinto, usa otra carpeta con
`--salida`. Ejecuta un solo proceso sobre cada carpeta de salida.

Si ya tienes las anotaciones oficiales extraídas, puedes reutilizarlas:

```bash
python data/preparar_datos.py --anotaciones RUTA_A_LA_CARPETA_DE_JSON
```

Esa carpeta debe contener `person_keypoints_train2017.json` y
`person_keypoints_val2017.json`.

## 5. Comprobar la salida

Al terminar correctamente aparece `Preparación terminada` y `resumen.json` contiene
`"complete": true`. Una descarga interrumpida queda marcada como incompleta.

Para comprobar un dataset existente sin descargar ni modificar archivos:

```bash
python data/preparar_datos.py --verificar
```

Para el piloto, indica también su carpeta:

```bash
python data/preparar_datos.py --verificar --salida data/processed/posefinder_piloto
```

La comprobación revisa cantidades, correspondencia imagen-etiqueta, filas de
56 valores, coordenadas y visibilidad válidas, dimensiones JPEG y archivos extra
en las carpetas de imágenes o etiquetas. Compara hashes para detectar imágenes
idénticas entre particiones; una verificación posterior también detecta cambios
en los archivos respecto al resumen guardado.

Es una comprobación básica del JPEG, no una decodificación completa. La revisión
visual y la lectura completa de las imágenes se realizarán al explorar el dataset.

## 6. Revisión manual pendiente

Abre `revision_manual.csv` en Excel o en otro editor. Inspecciona cada fotografía
y su etiqueta, y completa: `correcta_si_no`, `tipo_error`, `correccion` y
`observaciones`. El script conserva tus anotaciones si lo vuelves a ejecutar.

La conversión aplica estas reglas:

- Una fila por persona anotada, con caja normalizada y 17 puntos `(x, y, v)`.
- `v=0`: punto no anotado; `v=1`: anotado pero no visible; `v=2`: visible.
- Se excluyen grupos `iscrowd`, cajas inválidas y anotaciones sin puntos válidos.
- Las exclusiones automáticas quedan contadas en `resumen.json`.

El conteo automático de exclusiones no sustituye la revisión manual de al menos
20 muestras que pide el proyecto. Si se corrigen etiquetas, conserva el registro
y versiona una nueva selección: el verificador compara con las etiquetas originales
guardadas y detectará una edición directa como diferencia.

## 7. Separación de datos y límites

Se evita reutilizar un ID de imagen o la misma URL de Flickr disponible. Las
personas de una misma fotografía se mantienen en una sola partición. También se
detectan duplicados de archivo exactos entre particiones. Si aparecen, la salida
no se declara completa: hay que revisar el caso y preparar una selección nueva.

COCO no ofrece aquí una identidad fiable de cada persona. Estas comprobaciones
no garantizan separar sujetos repetidos, escenas similares ni duplicados visuales
recomprimidos. Esa limitación debe declararse en el datasheet.

Los pesos iniciales de YOLO Pose pueden haber sido entrenados con COCO. Por eso,
el resultado sobre este subconjunto no demuestra generalización a imágenes nuevas
para el modelo. Más adelante se evaluará también un video propio reservado,
fuera de estos datos y sin utilizarlo para ajustar parámetros.

## 8. Licencias y procedencia

De forma predeterminada se seleccionan los IDs 4 y 5 de la metadata de COCO,
correspondientes a las licencias Attribution y Attribution-ShareAlike.
`procedencia.csv` conserva las URLs y la información declarada en esa metadata.
Antes de redistribuir fotografías, verifica autoría, atribución y condiciones
aplicables. Los datos de procedencia todavía requieren esa revisión antes de
publicar el conjunto.

La licencia del código del repositorio no sustituye las licencias de las imágenes.
COCO distingue la licencia de sus anotaciones de los derechos sobre las fotografías.
La descarga local tampoco publica automáticamente un paquete en Hugging Face,
Google Drive o GitHub Releases: ese paso de distribución y su documentación quedan
para una etapa posterior.

Fuentes:

- [Sitio oficial de COCO y descargas](https://cocodataset.org/#download).
- [Enlaces oficiales de los paquetes](https://github.com/cocodataset/cocodataset.github.io/blob/master/dataset/download.htm).
- [Condiciones de uso de COCO](https://cocodataset.org/dataset/termsofuse.htm).
- [Formato de YOLO Pose](https://docs.ultralytics.com/datasets/pose/).

## 9. Qué sigue

Primero ejecutar y comprobar la descarga. Después revisar las muestras y completar
la exploración y el datasheet. El entrenamiento y los cambios en otros archivos
se prepararán únicamente tras la siguiente aprobación.

Para consultar todas las opciones del script:

```bash
python data/preparar_datos.py --help
```
