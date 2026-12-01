"""Búsqueda de la pose del maniquí dentro de un video.

Usa el MISMO modelo YOLO-pose (17 puntos COCO) y la MISMA comparación de poses que
buscador_poses.py, así que el maniquí y el video se miden con la misma vara.

Flujo:
  1. Primera pasada : recorre el video (unas pocas muestras por segundo), detecta personas y
                      guarda como candidato todo frame cuya pose se parece a la del maniquí.
  2. Segunda pasada : vuelve a pasar el modelo sobre los frames guardados (a mayor resolución y
                      con un umbral más estricto) y descarta los que ya no cumplen.
  3. Duplicados     : si dos frames guardados tienen una pose casi idéntica, se queda el que más
                      se parece al maniquí y se borra el otro.

La "diferencia" entre poses es el ángulo medio (en grados) entre los segmentos del cuerpo
(brazos, piernas, tronco), igual que el "% similar" que ya muestra la página.
"""

import shutil
import time
from pathlib import Path

import cv2
import numpy as np

import buscador_poses as bp

# Tolerancia (grados de diferencia media) que elige el usuario en la página.
TOLERANCIAS = {"estricta": 15.0, "normal": 22.0, "amplia": 30.0}
FACTOR_CONFIRMACION = 0.8     # 2ª pasada: umbral = 80 % del de la 1ª (más estricta)
ANGULO_DUPLICADO = 6.0        # dos frames a menos de esto entre sí se consideran iguales
COBERTURA_MINIMA = 0.6        # fracción mínima de segmentos del maniquí visibles en la persona
MAX_SEGUNDOS = 300            # videos más largos se rechazan
MAX_CANDIDATOS = 400          # tope de frames guardados en la 1ª pasada


# ------------------------------------------------------------------ comparación
def _indice_de(desc):
    """Convierte un descriptor suelto en un 'índice' de una sola pose para bp._comparar."""
    p, c, u, wu, pr = desc
    return dict(P=p[None], WP=c[None], U=u[None], WU=wu[None], PR=pr[None])


def preparar_consultas(poses, espejo=True):
    """Descriptores de las vistas del maniquí (y de sus reflejos) para comparar contra personas."""
    consultas = []
    for vista, puntos in enumerate(poses):
        puntos = np.asarray(puntos, dtype=np.float64)
        variantes = [(False, puntos)] + ([(True, bp._espejo(puntos))] if espejo else [])
        for es_espejo, pts in variantes:
            desc = bp.descriptor(pts)
            if desc is not None:
                consultas.append((vista, es_espejo, desc))
    if not consultas:
        raise ValueError("La pose del maniquí no tiene suficientes puntos fiables para buscar.")
    return consultas


def _comparar_persona(puntos, consultas):
    """Mejor coincidencia de una persona contra todas las vistas del maniquí, o None."""
    desc = bp.descriptor(puntos)
    if desc is None:
        return None
    ind = _indice_de(desc)
    mejor = None
    for vista, es_espejo, q in consultas:
        dist, ang, cov = bp._comparar(q, ind, 0.7, 1.0)
        if not np.isfinite(dist[0]) or cov[0] < COBERTURA_MINIMA:
            continue
        if mejor is None or ang[0] < mejor["angulo"]:
            mejor = dict(angulo=float(ang[0]), vista=vista, espejo=es_espejo, desc=desc)
    return mejor


def _mejor_persona(modelo, imagen, consultas, imgsz, dispositivo):
    """Detecta personas en la imagen y devuelve la que más se parece al maniquí."""
    mejor = None
    for persona in bp.extraer_poses(modelo, imagen, dispositivo, imgsz):
        m = _comparar_persona(persona["puntos"], consultas)
        if m is not None and (mejor is None or m["angulo"] < mejor["angulo"]):
            mejor = m
    return mejor


# ------------------------------------------------------------------ pasadas
def paso_1_buscar(modelo, ruta_video, consultas, carpeta, angulo_max, muestras_por_seg, imgsz, dispositivo):
    cap = cv2.VideoCapture(str(ruta_video))
    if not cap.isOpened():
        raise ValueError("No se pudo abrir el video.")
    fps = cap.get(cv2.CAP_PROP_FPS)
    if not fps or fps != fps or fps < 1:
        fps = 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    if total / fps > MAX_SEGUNDOS:
        cap.release()
        raise ValueError(f"El video dura más de {MAX_SEGUNDOS // 60} minutos; recórtalo e inténtalo de nuevo.")

    paso = max(1, round(fps / muestras_por_seg))
    carpeta.mkdir(parents=True, exist_ok=True)
    candidatos, analizados, n = [], 0, 0
    while True:
        if not cap.grab():          # grab() avanza sin decodificar: rápido en los frames que saltamos
            break
        if n % paso == 0:
            ok, frame = cap.retrieve()
            if ok and frame is not None:
                analizados += 1
                m = _mejor_persona(modelo, frame, consultas, imgsz, dispositivo)
                if m is not None and m["angulo"] <= angulo_max:
                    ruta = carpeta / f"f{n:07d}.jpg"
                    cv2.imwrite(str(ruta), frame, [cv2.IMWRITE_JPEG_QUALITY, 90])
                    candidatos.append(dict(ruta=ruta, frame=n, segundos=n / fps,
                                           angulo=m["angulo"], vista=m["vista"], espejo=m["espejo"]))
                    if len(candidatos) >= MAX_CANDIDATOS:
                        break
        n += 1
    cap.release()
    return candidatos, analizados


def paso_2_confirmar(modelo, candidatos, consultas, angulo_conf, imgsz, dispositivo):
    """Re-analiza los frames guardados con más resolución y umbral más estricto."""
    validos = []
    for c in candidatos:
        im = cv2.imread(str(c["ruta"]))
        m = _mejor_persona(modelo, im, consultas, imgsz, dispositivo) if im is not None else None
        if m is not None and m["angulo"] <= angulo_conf:
            c.update(angulo=m["angulo"], vista=m["vista"], espejo=m["espejo"], desc=m["desc"])
            validos.append(c)
        else:
            c["ruta"].unlink(missing_ok=True)
    return validos


def quitar_duplicados(validos):
    """Entre frames casi idénticos se conserva el que más se parece al maniquí."""
    validos.sort(key=lambda c: c["angulo"])      # mejores primero
    finales = []
    for c in validos:
        ind = _indice_de(c["desc"])
        repetido = False
        for f in finales:
            dist, ang, cov = bp._comparar(f["desc"], ind, 0.7, 1.0)
            if np.isfinite(dist[0]) and cov[0] >= 0.5 and ang[0] <= ANGULO_DUPLICADO:
                repetido = True
                break
        if repetido:
            c["ruta"].unlink(missing_ok=True)
        else:
            finales.append(c)
    return finales


# ------------------------------------------------------------------ API del módulo
def buscar_en_video(modelo, ruta_video, poses, carpeta_salida, tolerancia="normal",
                    espejo=True, muestras_por_seg=4, imgsz=640, dispositivo=None):
    """Ejecuta las tres etapas y devuelve los frames finales (ordenados del más parecido al menos)."""
    angulo_max = TOLERANCIAS[tolerancia]
    consultas = preparar_consultas(poses, espejo)
    carpeta = Path(carpeta_salida)

    candidatos, analizados = paso_1_buscar(modelo, ruta_video, consultas, carpeta,
                                           angulo_max, muestras_por_seg, imgsz, dispositivo)
    validos = paso_2_confirmar(modelo, candidatos, consultas, angulo_max * FACTOR_CONFIRMACION,
                               int(imgsz * 1.5), dispositivo)
    finales = quitar_duplicados(validos)

    return dict(
        frames_analizados=analizados,
        candidatos=len(candidatos),
        confirmados=len(validos),
        frames=[dict(archivo=c["ruta"].name,
                     segundos=round(c["segundos"], 2),
                     angulo_grados=round(c["angulo"], 1),
                     similitud=round(max(0.0, 1 - c["angulo"] / 60) * 100),
                     vista=c["vista"], espejo=c["espejo"]) for c in finales],
    )


def limpiar_sesiones_viejas(carpeta, max_edad_seg=3600):
    """Borra las carpetas de resultados con más de una hora para no llenar el disco."""
    carpeta = Path(carpeta)
    if not carpeta.is_dir():
        return
    ahora = time.time()
    for sub in carpeta.iterdir():
        if sub.is_dir() and ahora - sub.stat().st_mtime > max_edad_seg:
            shutil.rmtree(sub, ignore_errors=True)