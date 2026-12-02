"""Servidor de Pose Finder.

Sirve la página (index.html, styles.css, app.js) y expone la búsqueda de poses:

  POST /api/buscar        recibe los 17 puntos COCO del maniquí y devuelve poses parecidas
  GET  /api/recorte/<id>  imagen recortada de una referencia, con su esqueleto dibujado
  POST /api/imagen        recibe una foto, detecta la persona y devuelve poses parecidas
  POST /api/video         recibe un video + la pose del maniquí y devuelve los frames donde aparece
  GET  /api/video/frame/<sesion>/<archivo>   imagen de un frame encontrado
  GET  /api/estado        comprueba que el índice cargó

Estructura esperada del proyecto:
  app/   index.html, styles.css, app.js
  data/  indice_poses.json
  src/   server.py, buscador_poses.py

Uso (desde la raíz del proyecto):
  python src/server.py
  (opcional) --pesos eval/mpii_01/modelo_elegido.pt --indice RUTA/indice_poses.json
Luego abre http://localhost:5000
"""

import argparse
import base64
import json
import re
import tempfile
import threading
import uuid
from pathlib import Path

import numpy as np
from flask import Flask, Response, abort, jsonify, request, send_from_directory

import buscador_poses as bp
import buscador_video as bv

RAIZ = Path(__file__).resolve().parent.parent   # carpeta del proyecto
BASE = RAIZ / "app"                              # página web
ARCHIVOS_WEB = {"index.html", "styles.css", "app.js"}
MODULOS_WEB = {
    "history.js", "persistence.js", "mannequin.js", "skeleton.js", "editor-tools.js", "manipulation.js",
    "queries.js", "workspace.js", "api.js", "editor.js", "media.js", "navigation.js", "projection.js",
    "results.js", "rig.js", "scene.js", "search.js", "state.js",
}
MAX_POSES = 16
MAX_TOP = 30
CARPETA_VIDEO = RAIZ / "data" / "video_frames"   # frames encontrados (se borran tras 1 hora)
PESOS_DEFECTO = RAIZ / "eval" / "mpii_01" / "modelo_elegido.pt"

app = Flask(__name__, static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = 500 * 1024 * 1024   # videos de hasta 500 MB
INDICE = None
PESOS = PESOS_DEFECTO
MODELO = None                  # modelo YOLO-pose, se carga la primera vez que se sube una imagen o video
MODELO_SHA = None
BLOQUEO_VIDEO = threading.Lock()  # un video a la vez (YOLO no es seguro entre hilos)


@app.after_request
def permitir_origen(resp):
    # Permite abrir la página desde otro origen (p. ej. Live Server) durante el desarrollo local.
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    return resp


# ------------------------------------------------------------------ página
@app.get("/")
def inicio():
    return send_from_directory(BASE, "index.html")


@app.get("/<nombre>")
def estatico(nombre):
    if nombre not in ARCHIVOS_WEB:
        abort(404)
    return send_from_directory(BASE, nombre)


@app.get("/modules/<nombre>")
def modulo_web(nombre):
    if nombre not in MODULOS_WEB:
        abort(404)
    carpeta = BASE.resolve() / "modules"
    archivo = carpeta / nombre
    try:
        if archivo.resolve() != archivo or not archivo.is_file():
            abort(404)
    except (OSError, RuntimeError):
        abort(404)
    return send_from_directory(carpeta, nombre)


# ------------------------------------------------------------------ API
@app.get("/api/estado")
def estado():
    return jsonify(listo=INDICE is not None, referencias=len(INDICE["pos"]) if INDICE else 0)


def _validar_poses(poses):
    if not isinstance(poses, list) or not 1 <= len(poses) <= MAX_POSES:
        raise ValueError(f"'poses' debe ser una lista de 1 a {MAX_POSES} poses.")
    salida = []
    for p in poses:
        a = np.asarray(p, dtype=np.float64)
        if a.shape != (17, 3) or not np.isfinite(a).all():
            raise ValueError("Cada pose debe tener 17 puntos [x, y, confianza].")
        salida.append(a)
    return salida


@app.route("/api/buscar", methods=["POST", "OPTIONS"])
def buscar():
    if request.method == "OPTIONS":
        return ("", 204)
    if INDICE is None:
        return jsonify(error="El índice no está cargado."), 503

    datos = request.get_json(silent=True) or {}
    try:
        poses = _validar_poses(datos.get("poses"))
        top = int(datos.get("top", 12))
        if not 1 <= top <= MAX_TOP:
            raise ValueError(f"'top' debe estar entre 1 y {MAX_TOP}.")
        espejo = bool(datos.get("espejo", True))
    except (TypeError, ValueError) as err:
        return jsonify(error=str(err)), 400

    # Una consulta por vista; por cada imagen nos quedamos con su mejor distancia.
    mejores = {}
    for vista, puntos in enumerate(poses):
        try:
            encontrados = bp.buscar_pose(puntos, INDICE, top=top, espejo=espejo)
        except ValueError:
            continue  # esta vista no tiene suficientes puntos fiables
        for r in encontrados:
            previo = mejores.get(r["imagen"])
            if previo is None or r["distancia"] < previo["distancia"]:
                mejores[r["imagen"]] = dict(r, vista=vista)

    ordenados = sorted(mejores.values(), key=lambda r: r["distancia"])[:top]
    resultados = [
        dict(id=r["id"], imagen=r["imagen"], distancia=r["distancia"],
             angulo_grados=r["angulo_grados"], cobertura=r["cobertura"],
             espejo=r["espejo"], vista=r["vista"], fuente=r.get("fuente", ""),
             licencia=r.get("licencia", ""), licencia_url=r.get("licencia_url", ""))
        for r in ordenados
    ]
    return jsonify(resultados=resultados)


@app.get("/api/recorte/<int:ref_id>")
def recorte(ref_id):
    if INDICE is None:
        abort(503)
    referencias = INDICE["referencias"]
    if not 0 <= ref_id < len(referencias):
        abort(404)
    ref = referencias[ref_id]
    ruta = INDICE["carpeta_datos"] / ref["imagen"]  # ruta validada al cargar el índice
    if not ruta.is_file():
        abort(404)

    espejo = request.args.get("espejo") == "1"
    esqueleto = request.args.get("esqueleto", "1") == "1"

    try:
        import cv2
    except ImportError:  # sin OpenCV: se devuelve la imagen original
        return send_from_directory(ruta.parent, ruta.name)

    im = cv2.imread(str(ruta))
    if im is None:
        abort(404)
    h, w = im.shape[:2]
    x1, y1, x2, y2 = ref["caja"]
    m = 0.15 * max(x2 - x1, y2 - y1)
    a, b = int(max(0, x1 - m)), int(max(0, y1 - m))
    c, d = int(min(w, x2 + m)), int(min(h, y2 + m))
    rec = im[b:d, a:c].copy()

    if esqueleto:
        pts = np.asarray(ref["puntos"])
        ok = pts[:, 2] >= bp.CONFIANZA_PUNTO
        xy = [(int(p[0] - a), int(p[1] - b)) for p in pts]
        for i, j in bp.ESQUELETO_COCO:
            if ok[i] and ok[j]:
                cv2.line(rec, xy[i], xy[j], (0, 255, 0), 2, cv2.LINE_AA)
        for i in range(17):
            if ok[i]:
                cv2.circle(rec, xy[i], 3, (0, 0, 255), -1, cv2.LINE_AA)

    if espejo:
        rec = cv2.flip(rec, 1)

    if rec.shape[0] > 480:  # miniatura ligera
        f = 480 / rec.shape[0]
        rec = cv2.resize(rec, (max(1, int(rec.shape[1] * f)), 480), interpolation=cv2.INTER_AREA)

    ok, buf = cv2.imencode(".jpg", rec, [cv2.IMWRITE_JPEG_QUALITY, 88])
    if not ok:
        abort(500)
    return Response(buf.tobytes(), mimetype="image/jpeg",
                    headers={"Cache-Control": "public, max-age=3600"})


# ------------------------------------------------------------------ video
@app.errorhandler(413)
def demasiado_grande(_):
    return jsonify(error="El video es demasiado grande (máximo 500 MB)."), 413


def _obtener_modelo():
    global MODELO, MODELO_SHA
    if MODELO is None:
        MODELO = bp.cargar_modelo(PESOS)
        MODELO_SHA = bp._sha256(PESOS)
    return MODELO


# ------------------------------------------------------------------ buscar por imagen
def _miniatura_con_esqueleto(im, persona, caja):
    """Foto subida con el esqueleto detectado y un recuadro sobre la persona elegida (data URL)."""
    import cv2
    vis = im.copy()
    pts = np.asarray(persona["puntos"])
    ok = pts[:, 2] >= bp.CONFIANZA_PUNTO
    xy = [(int(p[0]), int(p[1])) for p in pts]
    grosor = max(2, round(max(vis.shape[:2]) / 300))
    x1, y1, x2, y2 = (int(v) for v in caja)
    cv2.rectangle(vis, (x1, y1), (x2, y2), (255, 200, 0), grosor)
    for i, j in bp.ESQUELETO_COCO:
        if ok[i] and ok[j]:
            cv2.line(vis, xy[i], xy[j], (0, 255, 0), grosor, cv2.LINE_AA)
    for i in range(17):
        if ok[i]:
            cv2.circle(vis, xy[i], grosor + 1, (0, 0, 255), -1, cv2.LINE_AA)
    if vis.shape[0] > 480:
        f = 480 / vis.shape[0]
        vis = cv2.resize(vis, (max(1, int(vis.shape[1] * f)), 480), interpolation=cv2.INTER_AREA)
    okk, buf = cv2.imencode(".jpg", vis, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode() if okk else None


@app.route("/api/imagen", methods=["POST", "OPTIONS"])
def buscar_por_imagen():
    if request.method == "OPTIONS":
        return ("", 204)
    if INDICE is None:
        return jsonify(error="El índice no está cargado."), 503
    archivo = request.files.get("imagen")
    if archivo is None or not archivo.filename:
        return jsonify(error="Falta la imagen."), 400
    try:
        top = int(request.form.get("top", 12))
        if not 1 <= top <= MAX_TOP:
            raise ValueError(f"'top' debe estar entre 1 y {MAX_TOP}.")
        espejo = request.form.get("espejo", "1") == "1"
    except ValueError as err:
        return jsonify(error=str(err)), 400

    try:
        import cv2
    except ImportError:
        return jsonify(error="Falta OpenCV: pip install opencv-python"), 500
    im = cv2.imdecode(np.frombuffer(archivo.read(), np.uint8), cv2.IMREAD_COLOR)
    if im is None:
        return jsonify(error="No se pudo leer la imagen (usa JPG, PNG o WEBP)."), 400

    try:
        modelo = _obtener_modelo()
    except Exception as err:
        return jsonify(error=f"No se pudo cargar el modelo ({PESOS}): {err}. "
                             "Pásalo con --pesos RUTA.pt"), 503
    if INDICE.get("modelo_sha256") and MODELO_SHA != INDICE["modelo_sha256"]:
        return jsonify(error="El modelo (--pesos) no es el que creó el índice. "
                             "Usa el mismo .pt o vuelve a indexar."), 409

    try:
        with BLOQUEO_VIDEO:   # YOLO no es seguro entre hilos
            personas = bp.extraer_poses(modelo, im, None, INDICE.get("imgsz", 640))
    except Exception as err:
        return jsonify(error=f"Error al detectar la pose: {err}"), 500
    if not personas:
        return jsonify(error="No se detectó ninguna persona con el cuerpo visible en la imagen."), 422

    # Si hay varias personas, se usa la más grande de la foto.
    personas.sort(key=lambda p: -(p["caja"][2] - p["caja"][0]) * (p["caja"][3] - p["caja"][1]))
    elegida = personas[0]
    try:
        encontrados = bp.buscar_pose(elegida["puntos"], INDICE, top=top, espejo=espejo)
    except ValueError as err:
        return jsonify(error=str(err)), 422

    resultados = [
        dict(id=r["id"], imagen=r["imagen"], distancia=r["distancia"],
             angulo_grados=r["angulo_grados"], cobertura=r["cobertura"],
             espejo=r["espejo"], vista=0, fuente=r.get("fuente", ""),
             licencia=r.get("licencia", ""), licencia_url=r.get("licencia_url", ""))
        for r in encontrados
    ]
    return jsonify(resultados=resultados, personas_detectadas=len(personas),
                   consulta=_miniatura_con_esqueleto(im, elegida, elegida["caja"]))


@app.route("/api/video", methods=["POST", "OPTIONS"])
def analizar_video():
    if request.method == "OPTIONS":
        return ("", 204)

    archivo = request.files.get("video")
    if archivo is None or not archivo.filename:
        return jsonify(error="Falta el archivo de video."), 400
    try:
        poses = _validar_poses(json.loads(request.form.get("poses", "null")))
        tolerancia = request.form.get("tolerancia", "normal")
        if tolerancia not in bv.TOLERANCIAS:
            raise ValueError("Tolerancia no válida.")
        espejo = request.form.get("espejo", "1") == "1"
    except (TypeError, ValueError) as err:   # json.JSONDecodeError es ValueError
        return jsonify(error=str(err)), 400

    try:
        modelo = _obtener_modelo()
    except Exception as err:
        return jsonify(error=f"No se pudo cargar el modelo ({PESOS}): {err}. "
                             "Pásalo con --pesos RUTA.pt"), 503

    sesion = uuid.uuid4().hex[:12]
    sufijo = Path(archivo.filename).suffix.lower()
    if not re.fullmatch(r"\.[a-z0-9]{1,5}", sufijo):
        sufijo = ".mp4"
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=sufijo)
    try:
        archivo.save(tmp)
        tmp.close()
        with BLOQUEO_VIDEO:
            bv.limpiar_sesiones_viejas(CARPETA_VIDEO)
            res = bv.buscar_en_video(modelo, tmp.name, poses, CARPETA_VIDEO / sesion,
                                     tolerancia=tolerancia, espejo=espejo)
    except ValueError as err:
        return jsonify(error=str(err)), 400
    except Exception as err:
        return jsonify(error=f"Error al procesar el video: {err}"), 500
    finally:
        tmp.close()
        Path(tmp.name).unlink(missing_ok=True)

    for f in res["frames"]:
        f["url"] = f"/api/video/frame/{sesion}/{f['archivo']}"
    return jsonify(sesion=sesion, **res)


@app.get("/api/video/frame/<sesion>/<archivo>")
def frame_video(sesion, archivo):
    if not re.fullmatch(r"[0-9a-f]{12}", sesion) or not re.fullmatch(r"f\d{7}\.jpg", archivo):
        abort(404)
    return send_from_directory(CARPETA_VIDEO / sesion, archivo,
                               max_age=3600)


def main():
    global INDICE, PESOS
    parser = argparse.ArgumentParser(description="Servidor de Pose Finder")
    parser.add_argument("--indice", default=str(RAIZ / "data" / "indice_poses.json"),
                        help="Ruta a indice_poses.json (creado con: buscador_poses.py indexar).")
    parser.add_argument("--pesos", default=str(PESOS_DEFECTO),
                        help="Modelo YOLO-pose (.pt) para analizar videos (el mismo que creó el índice).")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=5000)
    args = parser.parse_args()
    PESOS = Path(args.pesos)

    ruta = Path(args.indice)
    if not ruta.is_file():
        parser.error(f"No existe el índice: {ruta}\n"
                     "Créalo primero con: python src/buscador_poses.py indexar --datos data --pesos PESOS.pt")
    print(f"Cargando índice: {ruta} ...")
    INDICE = bp.cargar_indice(ruta)
    print(f"Listo: {len(INDICE['pos'])} poses indexadas.")
    print(f"Abre http://localhost:{args.port}")
    app.run(host=args.host, port=args.port, debug=False, threaded=True)


if __name__ == "__main__":
    main()
