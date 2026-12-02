import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

CONFIANZA_PUNTO = 0.4      # confianza mínima para usar un keypoint
MIN_PUNTOS = 6             # puntos fiables mínimos del cuerpo (5..16)
MIN_ALTURA = 64            # altura mínima (px) de una persona en el índice
CUERPO = np.arange(5, 17)

FLIP = np.array([0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15])
SEGMENTOS = np.array([(17, 0), (17, 18), (17, 5), (17, 6), (5, 7), (7, 9), (6, 8), (8, 10),
                      (18, 11), (18, 12), (11, 13), (13, 15), (12, 14), (14, 16)])
PESO_SEGMENTO = np.array([0.5, 1, 0.5, 0.5, 1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 1], dtype=float)
ESQUELETO_COCO = [(0, 1), (0, 2), (1, 3), (2, 4), (5, 6), (5, 7), (7, 9), (6, 8), (8, 10),
                  (5, 11), (6, 12), (11, 12), (11, 13), (13, 15), (12, 14), (14, 16)]


def _sha256(ruta):
    with Path(ruta).open("rb") as archivo:
        return hashlib.file_digest(archivo, "sha256").hexdigest()


def _pose(puntos):
    puntos = np.asarray(puntos, dtype=np.float32)
    if puntos.shape not in [(17, 2), (17, 3)] or not np.isfinite(puntos).all():
        raise ValueError("La pose debe contener 17 puntos finitos: [x, y] o [x, y, confianza].")
    if puntos.shape[1] == 2:
        puntos = np.column_stack([puntos, np.ones(17, dtype=np.float32)])
    if ((puntos[:, 2] < 0) | (puntos[:, 2] > 1)).any():
        raise ValueError("La confianza debe estar entre 0 y 1; no uses las etiquetas COCO 0/1/2.")
    return puntos


# ------------------------------------------------------------------ descriptor y distancia
def descriptor(puntos, umbral=CONFIANZA_PUNTO):
    puntos = np.asarray(puntos, np.float64).reshape(17, 3)
    xy, conf = puntos[:, :2], puntos[:, 2]
    ok = (conf >= umbral) & np.isfinite(xy).all(1) & (np.abs(xy).sum(1) > 0)
    if ok[5:].sum() < MIN_PUNTOS:
        return None
    p, c = np.zeros((19, 2)), np.zeros(19)
    p[:17], c[:17] = xy, np.where(ok, conf, 0.0)
    if c[5] > 0 and c[6] > 0:
        p[17], c[17] = (p[5] + p[6]) / 2, min(c[5], c[6])
    if c[11] > 0 and c[12] > 0:
        p[18], c[18] = (p[11] + p[12]) / 2, min(c[11], c[12])
    escala = np.linalg.norm(p[17] - p[18]) if c[17] > 0 and c[18] > 0 else 0.0
    if escala < 1e-6 and c[5] > 0 and c[6] > 0:
        escala = 1.3 * np.linalg.norm(p[5] - p[6])
    if escala < 1e-6 and c[11] > 0 and c[12] > 0:
        escala = 1.8 * np.linalg.norm(p[11] - p[12])
    if escala < 1e-6:
        v = p[:17][ok]
        escala = 0.5 * float(np.max(v.max(0) - v.min(0)))
    if escala < 1e-6:
        return None
    centro = p[18] if c[18] > 0 else p[17] if c[17] > 0 else p[:17][ok].mean(0)
    p = (p - centro) / escala
    p[c == 0] = 0.0
    a, b = SEGMENTOS[:, 0], SEGMENTOS[:, 1]
    v = p[b] - p[a]
    n = np.linalg.norm(v, axis=1)
    pres = (c[a] > 0) & (c[b] > 0) & (n > 1e-6)
    u = np.where(pres[:, None], v / np.maximum(n, 1e-9)[:, None], 0.0)
    estable = np.clip(n / 0.3, 0.0, 1.0)  # segmentos muy cortos (escorzo) tienen dirección ruidosa
    wu = np.where(pres, np.minimum(c[a], c[b]), 0.0) * PESO_SEGMENTO * estable
    pr = np.where(pres, PESO_SEGMENTO, 0.0)
    return p, c, u, wu, pr


def _espejo(puntos):
    reflejo = np.asarray(puntos, np.float64)[FLIP].copy()
    reflejo[:, 0] *= -1
    return reflejo


def _construir(referencias, min_altura=MIN_ALTURA, umbral=CONFIANZA_PUNTO):
    pos, descs = [], []
    for i, r in enumerate(referencias):
        if r["caja"][3] - r["caja"][1] < min_altura:
            continue
        d = descriptor(r["puntos"], umbral)
        if d is not None:
            pos.append(i)
            descs.append(d)
    n = len(pos)
    return dict(referencias=referencias, pos=np.array(pos, dtype=int), umbral=umbral,
                P=np.array([d[0] for d in descs]).reshape(n, 19, 2),
                WP=np.array([d[1] for d in descs]).reshape(n, 19),
                U=np.array([d[2] for d in descs]).reshape(n, 14, 2),
                WU=np.array([d[3] for d in descs]).reshape(n, 14),
                PR=np.array([d[4] for d in descs]).reshape(n, 14))


def _comparar(q, ind, alpha, penal):
    p, wp, u, wu, pr = q
    wpar = wu[None] * ind["WU"]
    sw = wpar.sum(1)
    cos = np.clip((u[None] * ind["U"]).sum(2), -1.0, 1.0)
    d_ang = (wpar * (1 - cos)).sum(1) / np.maximum(sw, 1e-9)
    ang = (wpar * np.degrees(np.arccos(cos))).sum(1) / np.maximum(sw, 1e-9)
    wj = wp[None] * ind["WP"]
    d_co = (wj * ((p[None] - ind["P"]) ** 2).sum(2)).sum(1) / np.maximum(wj.sum(1), 1e-9)
    cov = (pr[None] * (ind["PR"] > 0)).sum(1) / max(pr.sum(), 1e-9)
    dist = alpha * d_ang + (1 - alpha) * d_co + penal * (1 - cov)
    return np.where(sw > 0, dist, np.inf), ang, cov


def _distancias(puntos, ind, espejo=True, alpha=0.7, penal=1.0):
    """Distancia, ángulo medio, cobertura y bandera de espejo contra todo el índice."""
    q = descriptor(puntos, ind["umbral"])
    if q is None:
        raise ValueError(f"La consulta necesita al menos {MIN_PUNTOS} puntos fiables del cuerpo.")
    dist, ang, cov = _comparar(q, ind, alpha, penal)
    esp = np.zeros(len(dist), dtype=bool)
    if espejo:
        qf = descriptor(_espejo(puntos), ind["umbral"])
        d2, a2, c2 = _comparar(qf, ind, alpha, penal)
        esp = d2 < dist
        dist, ang, cov = np.where(esp, d2, dist), np.where(esp, a2, ang), np.where(esp, c2, cov)
    return dist, ang, cov, esp


# ------------------------------------------------------------------ detector e índice
def cargar_modelo(pesos):
    """Carga un peso local existente; no descarga ni sustituye el modelo elegido."""
    pesos = Path(pesos)
    if not pesos.is_file():
        raise FileNotFoundError(f"No se encontró el peso ajustado: {pesos}")
    from ultralytics import YOLO

    modelo = YOLO(str(pesos), task="pose")
    if modelo.task != "pose":
        raise ValueError("El archivo debe ser un modelo de estimación de pose.")
    return modelo


def _personas(modelo, fuente, imgsz, dispositivo):
    """Personas crudas de una o varias imágenes (una lista de resultados por imagen)."""
    resultados = modelo.predict(fuente, imgsz=imgsz, conf=0.25, iou=0.7,
                                device=dispositivo, half=False, save=False, verbose=False)
    salida = []
    for r in resultados:
        personas = []
        if r.keypoints is not None and r.boxes is not None and len(r.boxes):
            if r.keypoints.conf is None:
                raise ValueError("El modelo debe devolver 17 puntos con confianza.")
            xy, cf = r.keypoints.xy.cpu().numpy(), r.keypoints.conf.cpu().numpy()
            cajas = r.boxes.xyxy.cpu().numpy()
            for i in range(len(cajas)):
                personas.append(dict(caja=cajas[i], puntos=np.column_stack([xy[i], cf[i]])))
        salida.append(personas)
    return salida


def extraer_poses(modelo, imagen, dispositivo=None, imgsz=640):
    """Devuelve una entrada por persona utilizable. Los arrays de imagen son BGR."""
    fuente = str(imagen) if isinstance(imagen, Path) else imagen
    poses = []
    for persona, d in enumerate(_personas(modelo, fuente, imgsz, dispositivo)[0]):
        puntos, caja = _pose(d["puntos"]), d["caja"]
        if (puntos[CUERPO, 2] >= CONFIANZA_PUNTO).sum() < MIN_PUNTOS:
            continue
        if caja[2] <= caja[0] or caja[3] <= caja[1]:
            continue
        poses.append(dict(persona=persona, caja=caja.tolist(), puntos=puntos.tolist()))
    return poses


def crear_indice(datos, pesos, dispositivo=None, imgsz=640):
    """Detecta personas sólo en train y guarda datos/indice_poses.json."""
    datos, pesos = Path(datos), Path(pesos)
    seleccion = json.loads((datos / "seleccion.json").read_text(encoding="utf-8-sig"))
    registros = sorted([r for r in seleccion["records"] if r["split"] == "train"],
                       key=lambda r: r["filename"])
    if not registros:
        raise ValueError("No hay imágenes de entrenamiento para crear la galería.")
    firma_modelo = _sha256(pesos)
    modelo = cargar_modelo(pesos)
    referencias = []
    for numero, registro in enumerate(registros, 1):
        nombre = registro["filename"]
        if Path(nombre).name != nombre:
            raise ValueError("El nombre de imagen no debe contener carpetas.")
        relativa = Path("images") / "train" / nombre
        ruta = datos / relativa
        if not ruta.is_file():
            raise FileNotFoundError(ruta)
        for pose in extraer_poses(modelo, ruta, dispositivo, imgsz):
            referencias.append(dict(imagen=relativa.as_posix(), **pose,
                fuente=registro.get("flickr_url") or registro.get("coco_url", ""),
                licencia=registro.get("license_name", ""),
                licencia_url=registro.get("license_url", "")))
        if numero == 1 or numero % 100 == 0 or numero == len(registros):
            print(f"Imágenes: {numero}/{len(registros)} | Poses: {len(referencias)}")
    if not referencias:
        raise ValueError("No se encontraron poses con suficientes puntos fiables. No se creó un índice nuevo.")
    indice = dict(particion="train", modelo_archivo=pesos.name, modelo_sha256=firma_modelo,
                  imgsz=imgsz, referencias=referencias)
    salida = datos / "indice_poses.json"
    temporal = salida.with_suffix(".json.tmp")
    temporal.write_text(json.dumps(indice, ensure_ascii=False, allow_nan=False), encoding="utf-8")
    temporal.replace(salida)
    return salida


def cargar_indice(ruta, min_altura=MIN_ALTURA):
    """Carga el JSON una vez y calcula los descriptores para consultas rápidas."""
    ruta = Path(ruta)
    datos = json.loads(ruta.read_text(encoding="utf-8-sig"))
    if datos.get("particion") != "train" or not datos.get("referencias"):
        raise ValueError("Se necesita un índice de referencias de entrenamiento, no vacío.")
    for referencia in datos["referencias"]:
        imagen = Path(referencia["imagen"])
        if imagen.is_absolute() or ".." in imagen.parts or imagen.parts[:2] != ("images", "train"):
            raise ValueError("El índice sólo debe contener rutas relativas de images/train.")
    indice = _construir(datos["referencias"], min_altura)
    indice.update(modelo_sha256=datos.get("modelo_sha256"), imgsz=datos.get("imgsz", 640),
                  carpeta_datos=ruta.parent.resolve())
    return indice


# ------------------------------------------------------------------ búsqueda
def buscar_pose(objetivo, indice, top=5, espejo=True, alpha=0.7, penal=1.0,
                cobertura_minima=0.5, excluir_imagen=None):
    if not isinstance(top, int) or top < 1:
        raise ValueError("top debe ser un entero positivo.")
    objetivo = _pose(objetivo)
    dist, ang, cov, esp = _distancias(objetivo, indice, espejo, alpha, penal)
    dist = np.where(cov >= cobertura_minima, dist, np.inf)
    resultados, vistas = [], set()
    for fila in np.argsort(dist, kind="stable"):
        if not np.isfinite(dist[fila]):
            break
        referencia = indice["referencias"][indice["pos"][fila]]
        if referencia["imagen"] in vistas or (excluir_imagen and Path(referencia["imagen"]).name == excluir_imagen):
            continue
        vistas.add(referencia["imagen"])
        resultados.append(dict(referencia, id=int(indice["pos"][fila]),
            ruta=str(indice["carpeta_datos"] / referencia["imagen"]),
            distancia=float(dist[fila]), angulo_grados=float(ang[fila]),
            cobertura=float(cov[fila]), espejo=bool(esp[fila])))
        if len(resultados) == top:
            break
    return resultados


def buscar_imagen(imagen, pesos, ruta_indice, top=5, persona=None, dispositivo=None, espejo=True,
                  alpha=0.7, penal=1.0, imgsz=None):
    """Atajo para probar una foto. persona=None usa la persona MÁS GRANDE de la foto."""
    if not Path(imagen).is_file():
        raise FileNotFoundError(imagen)
    indice = cargar_indice(ruta_indice)
    if _sha256(pesos) != indice["modelo_sha256"]:
        raise ValueError("Usa el mismo peso que creó el índice, o vuelve a indexar con el peso elegido.")
    poses = extraer_poses(cargar_modelo(pesos), Path(imagen), dispositivo, imgsz or indice["imgsz"])
    if not poses:
        raise ValueError("No hay poses utilizables en la foto de consulta.")
    poses.sort(key=lambda p: -(p["caja"][2] - p["caja"][0]) * (p["caja"][3] - p["caja"][1]))
    persona = 0 if persona is None else persona
    if not 0 <= persona < len(poses):
        raise ValueError(f"Hay {len(poses)} poses utilizables (0 = la más grande).")
    resultados = buscar_pose(poses[persona]["puntos"], indice, top, espejo, alpha, penal,
                             excluir_imagen=Path(imagen).name)
    return dict(consulta=dict(ruta=str(imagen), poses=poses, elegida=persona), resultados=resultados)


def mostrar(busqueda, columnas=5, guardar=None):
    """Dibuja la consulta y los resultados recortados, con el esqueleto encima."""
    import cv2
    import matplotlib.pyplot as plt

    def dibujar(ax, ruta, caja, puntos, titulo, reflejar=False):
        im = cv2.cvtColor(cv2.imread(str(ruta)), cv2.COLOR_BGR2RGB)
        puntos = np.asarray(puntos)
        h, w = im.shape[:2]
        x1, y1, x2, y2 = caja
        m = 0.15 * max(x2 - x1, y2 - y1)
        a, b, c, d = int(max(0, x1 - m)), int(max(0, y1 - m)), int(min(w, x2 + m)), int(min(h, y2 + m))
        rec = im[b:d, a:c][:, ::-1] if reflejar else im[b:d, a:c]
        px = (c - a - 1) - (puntos[:, 0] - a) if reflejar else puntos[:, 0] - a
        py = puntos[:, 1] - b
        ok = puntos[:, 2] >= CONFIANZA_PUNTO
        ax.imshow(rec)
        for i, j in ESQUELETO_COCO:
            if ok[i] and ok[j]:
                ax.plot([px[i], px[j]], [py[i], py[j]], color="lime", lw=2)
        ax.scatter(px[ok], py[ok], s=14, c="red")
        ax.set_title(titulo, fontsize=8)
        ax.axis("off")

    res = busqueda["resultados"]
    filas = int(np.ceil((len(res) + 1) / columnas))
    fig, axes = plt.subplots(filas, columnas, figsize=(3.2 * columnas, 4 * filas), squeeze=False)
    for ax in axes.flat:
        ax.axis("off")
    q = busqueda["consulta"]
    pq = q["poses"][q["elegida"]]
    dibujar(axes.flat[0], q["ruta"], pq["caja"], pq["puntos"], "CONSULTA")
    for ax, r in zip(list(axes.flat)[1:], res):
        dibujar(ax, r["ruta"], r["caja"], r["puntos"],
                f"{Path(r['imagen']).name}\n{r['angulo_grados']:.0f}° de diferencia"
                + (" (espejo)" if r["espejo"] else ""), reflejar=r["espejo"])
    fig.tight_layout()
    if guardar:
        fig.savefig(guardar, dpi=130)
    plt.show()


# ------------------------------------------------------------------ evaluación
def _emparejar(cajas_gt, cajas_pred, iou_min=0.5):
    from scipy.optimize import linear_sum_assignment
    if len(cajas_gt) == 0 or len(cajas_pred) == 0:
        return []
    ini = np.maximum(cajas_gt[:, None, :2], cajas_pred[None, :, :2])
    fin = np.minimum(cajas_gt[:, None, 2:], cajas_pred[None, :, 2:])
    inter = np.maximum(fin - ini, 0).prod(2)
    ag = (cajas_gt[:, 2:] - cajas_gt[:, :2]).prod(1)
    ap = (cajas_pred[:, 2:] - cajas_pred[:, :2]).prod(1)
    iou = inter / np.maximum(ag[:, None] + ap[None] - inter, 1e-9)
    f, c = linear_sum_assignment(np.where(iou >= iou_min, 1 - iou, 1000))
    return [(g, p) for g, p in zip(f, c) if iou[g, p] >= iou_min]


def _personas_anotadas(datos, seleccion, split):
    """Personas con keypoints anotados (verdad) en píxeles."""
    reg = []
    for r in seleccion["records"]:
        if r["split"] != split:
            continue
        filas = np.array([[float(x) for x in f.split()] for f in r["labels"]])
        w, h = r["width"], r["height"]
        cxcy = filas[:, 1:5] * [w, h, w, h]
        cajas = np.concatenate([cxcy[:, :2] - cxcy[:, 2:] / 2, cxcy[:, :2] + cxcy[:, 2:] / 2], axis=1)
        kp = filas[:, 5:].reshape(-1, 17, 3)
        for i in range(len(filas)):
            pts = np.column_stack([kp[i, :, :2] * [w, h], (kp[i, :, 2] > 0).astype(float)])
            reg.append(dict(imagen=f"images/{split}/{r['filename']}", persona=i,
                            caja=cajas[i].tolist(), puntos=pts.tolist()))
    return reg


def evaluar_recuperacion(datos, pesos, split_indice="train", split_consulta="val", K=10,
                         max_consultas=300, imgsz=640, dispositivo=None, espejo=True,
                         alpha=0.7, penal=1.0):
    """Mide qué tan bien detector + descriptor recuperan las poses correctas.

    Verdad: ranking de la base usando los keypoints ANOTADOS. Prueba: la misma búsqueda con
    los keypoints PREDICHOS por `pesos`.
      recall_at_K        fracción de los K ideales que el sistema recupera (1.0 = perfecto)
      angulo_recuperado  diferencia angular real media de los K devueltos (menor = mejor)
      angulo_ideal       lo mejor que se lograría con keypoints perfectos
    Sirve para comparar el modelo original contra el ajustado con la tarea real.
    """
    import cv2
    datos = Path(datos)
    seleccion = json.loads((datos / "seleccion.json").read_text(encoding="utf-8-sig"))
    modelo = pesos if not isinstance(pesos, (str, Path)) else cargar_modelo(pesos)

    def predecir(reg):
        pred, por_img = [None] * len(reg), {}
        for k, g in enumerate(reg):
            por_img.setdefault(g["imagen"], []).append(k)
        nombres = list(por_img)
        for i in range(0, len(nombres), 16):
            lect = [(n, cv2.imread(str(datos / n))) for n in nombres[i:i + 16]]
            lect = [(n, im) for n, im in lect if im is not None]
            if not lect:
                continue
            for (n, _), personas in zip(lect, _personas(modelo, [im for _, im in lect], imgsz, dispositivo)):
                ids = por_img[n]
                if not personas:
                    continue
                par = _emparejar(np.array([reg[k]["caja"] for k in ids]),
                                 np.array([p["caja"] for p in personas]))
                for g, p in par:
                    pred[ids[g]] = personas[p]["puntos"].tolist()
        return pred

    base = _personas_anotadas(datos, seleccion, split_indice)
    consultas = [g for g in _personas_anotadas(datos, seleccion, split_consulta)
                 if g["caja"][3] - g["caja"][1] >= MIN_ALTURA][:max_consultas]
    for k, g in enumerate(base):
        g["clave"] = k
    print("Prediciendo sobre la base...")
    pred_base = predecir(base)
    ref_pred = [dict(g, puntos=p) for g, p in zip(base, pred_base) if p is not None]
    ind_gt, ind_pred = _construir(base), _construir(ref_pred)
    fila_gt = {base[i]["clave"]: f for f, i in enumerate(ind_gt["pos"])}
    claves_pred = np.array([ref_pred[i]["clave"] for i in ind_pred["pos"]])
    claves_gt = np.array([base[i]["clave"] for i in ind_gt["pos"]])
    print("Prediciendo sobre las consultas...")
    pred_q = predecir(consultas)
    rec, a_rec, a_ideal = [], [], []
    for g, pq in zip(consultas, pred_q):
        if pq is None:
            continue
        try:
            verdad = _distancias(g["puntos"], ind_gt, espejo, alpha, penal)
            prueba = _distancias(pq, ind_pred, espejo, alpha, penal)
        except ValueError:
            continue
        ideal, orden = np.argsort(verdad[0])[:K], np.argsort(prueba[0])[:K]
        ret = [int(c) for c in claves_pred[orden]]
        rec.append(len(set(claves_gt[ideal].tolist()) & set(ret)) / K)
        a_rec.append(np.mean([verdad[1][fila_gt[c]] for c in ret if c in fila_gt]))
        a_ideal.append(np.mean(verdad[1][ideal]))
    if not rec:
        raise ValueError("No hubo consultas evaluables.")
    return dict(consultas=len(rec), K=K, recall_at_K=float(np.mean(rec)),
                angulo_recuperado=float(np.mean(a_rec)), angulo_ideal=float(np.mean(a_ideal)),
                base_gt=len(ind_gt["pos"]), base_pred=len(ind_pred["pos"]))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    comandos = parser.add_subparsers(dest="comando", required=True)
    crear = comandos.add_parser("indexar", help="Crear la galería desde las imágenes train.")
    crear.add_argument("--datos", required=True)
    crear.add_argument("--pesos", required=True)
    crear.add_argument("--device", default=None, help="Por ejemplo: cpu o 0 para la primera GPU.")
    crear.add_argument("--imgsz", type=int, default=640)
    buscar = comandos.add_parser("buscar", help="Consultar una foto o los puntos del esqueleto.")
    buscar.add_argument("--indice", required=True)
    entrada = buscar.add_mutually_exclusive_group(required=True)
    entrada.add_argument("--imagen")
    entrada.add_argument("--pose", help="JSON que contiene la lista de 17 puntos.")
    buscar.add_argument("--pesos", help="Necesario cuando consultas una imagen.")
    buscar.add_argument("--persona", type=int, default=None, help="0 = la persona más grande.")
    buscar.add_argument("--top", type=int, default=5)
    buscar.add_argument("--device", default=None)
    args = parser.parse_args()
    if args.comando == "indexar":
        print("Índice guardado:", crear_indice(args.datos, args.pesos, args.device, args.imgsz))
    else:
        if args.imagen:
            if not args.pesos:
                parser.error("Para consultar una imagen necesitas --pesos.")
            r = buscar_imagen(args.imagen, args.pesos, args.indice, args.top, args.persona, args.device)
            resultados = r["resultados"]
        else:
            puntos = json.loads(Path(args.pose).read_text(encoding="utf-8-sig"))
            resultados = buscar_pose(puntos, cargar_indice(args.indice), args.top)
        print(json.dumps(resultados, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
