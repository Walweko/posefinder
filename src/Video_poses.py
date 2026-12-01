import os
import uuid
import shutil
import cv2
import mediapipe as mp
import numpy as np
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from typing import Optional

# --- CONFIGURACIÓN GENERAL ---
UMBRAL_BUSQUEDA = 0.80        # Similitud mínima en la 1ra pasada (0.0 a 1.0)
UMBRAL_CONFIRMACION = 0.85    # Similitud mínima en la 2da pasada (más estricta)
UMBRAL_DUPLICADO = 0.96       # Si dos frames se parecen más que esto, se elimina el peor

CARPETA_TEMPORAL = "videos_temp"
CARPETA_SALIDA = "frames_encontrados"

os.makedirs(CARPETA_TEMPORAL, exist_ok=True)
os.makedirs(CARPETA_SALIDA, exist_ok=True)

# --- INICIALIZACIÓN DE FASTAPI ---
app = FastAPI(title="API Buscador de Poses en Video")

# Configurar CORS para permitir peticiones desde tu frontend (ej. React, Vite, Vue, etc.)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # En producción, cambia "*" por la URL de tu frontend (ej. "http://localhost:5173")
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Exponer la carpeta de frames guardados para que el frontend pueda mostrar las imágenes por URL
app.mount("/frames", StaticFiles(directory=CARPETA_SALIDA), name="frames")


# --- LÓGICA DEL MODELO Y POSES ---

def obtener_pose_objetivo_maniqui(pose_maniqui_raw: Optional[str] = None) -> np.ndarray:
    """
    PLACEHOLDER (PENDIENTE):
    Aquí conectarás los datos que lleguen desde el maniquí de tu frontend.
    Debe devolver un arreglo de NumPy con forma (33, 3) representando las coordenadas (x, y, z)
    de los 33 puntos de MediaPipe (o el subconjunto de articulaciones que decidas usar).
    """
    # TODO: Parsear 'pose_maniqui_raw' (JSON del frontend) y convertirlo a np.array de forma (33, 3)
    pose_ejemplo = np.zeros((33, 3))
    return pose_ejemplo


def normalizar_pose(landmarks_array: np.ndarray) -> np.ndarray:
    """
    Centra la pose en la cadera y la escala según el tamaño del cuerpo.
    Permite comparar poses sin importar la distancia a la cámara.
    """
    # Puntos 23 y 24 en MediaPipe son la cadera izquierda y derecha
    centro_cadera = (landmarks_array[23] + landmarks_array[24]) / 2.0
    pose_centrada = landmarks_array - centro_cadera

    norma = np.linalg.norm(pose_centrada)
    if norma == 0:
        return pose_centrada
    return pose_centrada / norma


def extraer_landmarks(resultados) -> Optional[np.ndarray]:
    """Convierte los resultados de MediaPipe a un arreglo NumPy (33, 3)."""
    if not resultados.pose_landmarks:
        return None
    puntos = [[lm.x, lm.y, lm.z] for lm in resultados.pose_landmarks.landmark]
    return np.array(puntos)


def calcular_similitud(pose_a: np.ndarray, pose_b: np.ndarray) -> float:
    """
    Calcula la similitud del coseno entre dos poses normalizadas.
    Devuelve un valor entre 0.0 (nada parecidas) y 1.0 (idénticas).
    """
    vec_a = normalizar_pose(pose_a).flatten()
    vec_b = normalizar_pose(pose_b).flatten()

    norma_a = np.linalg.norm(vec_a)
    norma_b = np.linalg.norm(vec_b)
    if norma_a == 0 or norma_b == 0:
        return 0.0

    similitud = np.dot(vec_a, vec_b) / (norma_a * norma_b)
    return float(max(0.0, min(1.0, similitud)))


def paso_1_buscar_en_video(ruta_video: str, pose_objetivo: np.ndarray, carpeta_sesion: str) -> list:
    """Primera pasada: escanea el video y guarda los frames candidatos."""
    os.makedirs(carpeta_sesion, exist_ok=True)
    cap = cv2.VideoCapture(ruta_video)

    if not cap.isOpened():
        raise ValueError("No se pudo abrir el archivo de video.")

    mp_pose = mp.solutions.pose
    frames_guardados = []
    num_frame = 0

    with mp_pose.Pose(static_image_mode=False, model_complexity=1) as pose_model:
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret:
                break

            imagen_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            resultados = pose_model.process(imagen_rgb)
            landmarks = extraer_landmarks(resultados)

            if landmarks is not None:
                similitud = calcular_similitud(landmarks, pose_objetivo)
                if similitud >= UMBRAL_BUSQUEDA:
                    nombre_archivo = f"frame_{num_frame:06d}.jpg"
                    ruta_frame = os.path.join(carpeta_sesion, nombre_archivo)
                    cv2.imwrite(ruta_frame, frame)
                    frames_guardados.append(ruta_frame)

            num_frame += 1

    cap.release()
    return frames_guardados


def paso_2_confirmar_y_limpiar(rutas_frames: list, pose_objetivo: np.ndarray) -> list:
    """
    Segunda pasada: re-analiza con mayor precisión.
    1. Elimina los frames que no pasen el umbral de confirmación.
    2. Si dos frames son muy parecidos entre sí, elimina el menos parecido a la pose objetivo.
    """
    mp_pose = mp.solutions.pose
    frames_validos = []

    with mp_pose.Pose(static_image_mode=True, model_complexity=2) as pose_model:
        for ruta in rutas_frames:
            frame = cv2.imread(ruta)
            if frame is None:
                continue

            imagen_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            resultados = pose_model.process(imagen_rgb)
            landmarks = extraer_landmarks(resultados)

            if landmarks is not None:
                similitud = calcular_similitud(landmarks, pose_objetivo)
                if similitud >= UMBRAL_CONFIRMACION:
                    frames_validos.append({
                        "ruta": ruta,
                        "landmarks": landmarks,
                        "similitud_objetivo": similitud
                    })
                    continue

            # Si no pasa la confirmación, se elimina del disco
            if os.path.exists(ruta):
                os.remove(ruta)

    # Ordenar de mayor a menor similitud con la pose objetivo
    frames_validos.sort(key=lambda x: x["similitud_objetivo"], reverse=True)

    frames_finales = []
    for candidato in frames_validos:
        es_duplicado = False
        for aceptado in frames_finales:
            similitud_entre_ellos = calcular_similitud(
                candidato["landmarks"], aceptado["landmarks"]
            )
            if similitud_entre_ellos >= UMBRAL_DUPLICADO:
                es_duplicado = True
                break

        if es_duplicado:
            # Como está ordenado, 'aceptado' es más parecido a la pose objetivo que 'candidato'
            if os.path.exists(candidato["ruta"]):
                os.remove(candidato["ruta"])
        else:
            frames_finales.append(candidato)

    return frames_finales


# --- ENDPOINTS DE LA API ---

@app.get("/")
def estado_servidor():
    return {"mensaje": "Servidor de búsqueda de poses funcionando correctamente."}


@app.post("/analizar-video")
async def analizar_video(
    video: UploadFile = File(...),
    pose_maniqui: Optional[str] = Form(None)  # Campo preparado para recibir el JSON del maniquí después
):
    """
    Recibe un archivo de video desde el frontend, lo analiza en dos pasadas
    y devuelve las URLs y puntajes de similitud de los frames encontrados.
    """
    # Validar que el archivo sea un video
    if not video.content_type or not video.content_type.startswith("video/"):
        raise HTTPException(status_code=400, detail="El archivo enviado debe ser un video válido.")

    # Crear ID único para esta petición para no mezclar resultados entre análisis
    id_sesion = str(uuid.uuid4())[:8]
    extension = os.path.splitext(video.filename)[1] or ".mp4"
    ruta_video_temp = os.path.join(CARPETA_TEMPORAL, f"{id_sesion}{extension}")
    carpeta_sesion = os.path.join(CARPETA_SALIDA, id_sesion)

    try:
        # 1. Guardar el video recibido en disco temporalmente
        with open(ruta_video_temp, "wb") as buffer:
            shutil.copyfileobj(video.file, buffer)

        # 2. Obtener pose objetivo (pendiente de conectar con el maniquí)
        pose_objetivo = obtener_pose_objetivo_maniqui(pose_maniqui)

        # 3. Primera pasada: buscar candidatos en el video
        candidatos = paso_1_buscar_en_video(ruta_video_temp, pose_objetivo, carpeta_sesion)

        # 4. Segunda pasada: confirmar poses y limpiar duplicados
        resultados_finales = paso_2_confirmar_y_limpiar(candidatos, pose_objetivo)

        # 5. Preparar respuesta para el frontend con URLs accesibles
        respuesta_frames = []
        for item in resultados_finales:
            nombre_archivo = os.path.basename(item["ruta"])
            respuesta_frames.append({
                "archivo": nombre_archivo,
                "url": f"/frames/{id_sesion}/{nombre_archivo}",
                "similitud": round(item["similitud_objetivo"], 4)
            })

        return {
            "sesion_id": id_sesion,
            "total_candidatos_paso_1": len(candidatos),
            "total_frames_finales": len(respuesta_frames),
            "frames": respuesta_frames
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error al procesar el video: {str(e)}")

    finally:
        # Eliminar el video temporal para no llenar el disco
        if os.path.exists(ruta_video_temp):
            os.remove(ruta_video_temp)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend_poses:app", host="0.0.0.0", port=8000, reload=True)
