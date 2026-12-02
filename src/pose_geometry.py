"""Geometría de presentación. Conserva puntos y no participa en el ranking."""
import base64
import numpy as np
import buscador_poses as bp


def conventions():
    return dict(threshold=bp.CONFIANZA_PUNTO, flip=bp.FLIP.tolist(),
                segments=bp.SEGMENTOS.tolist(), weights=bp.PESO_SEGMENTO.tolist(),
                coordinates="pixel-centers", version=1)


def crop_geometry(width, height, box, mirrored=False):
    x1, y1, x2, y2 = box
    margin = .15 * max(x2-x1, y2-y1)
    a, b = int(max(0, x1-margin)), int(max(0, y1-margin))
    c, d = int(min(width, x2+margin)), int(min(height, y2+margin))
    w, h = c-a, d-b
    if w <= 0 or h <= 0:
        raise ValueError("Recorte sin dimensiones válidas.")
    # Mantener el orden de operaciones del resize histórico, incluido su redondeo.
    out_w, out_h = (max(1, int(w*(480/h))), 480) if h > 480 else (w, h)
    sx, sy = out_w/w, out_h/h
    sign = -1 if mirrored else 1
    tx = (w-1 if mirrored else 0)-sign*a
    return dict(crop=[a,b,c,d], output=[out_w,out_h], scale=[sx,sy],
                mirrored=bool(mirrored),
                matrix=[sx*sign,0,sx*tx+(sx-1)/2,0,sy,-sy*b+(sy-1)/2,0,0,1])


def geometry_record(points, box, width, height, person):
    return dict(version=1, points=np.asarray(points,dtype=float).tolist(),
                box=list(box), original=[int(width),int(height)],
                output=[int(width),int(height)], person=int(person), person_space="usable-detections",
                matrix=[1,0,0,0,1,0,0,0,1], mirrored=False)


def photo_record(image, person, encoded=None, person_index=0):
    import cv2
    h, w = image.shape[:2]
    record = geometry_record(person["puntos"], person["caja"], w, h, person_index)
    out_w, out_h = (max(1,int(w*(480/h))),480) if h > 480 else (w,h)
    clean = cv2.resize(image,(out_w,out_h),interpolation=cv2.INTER_AREA) if h > 480 else image
    ok, data = cv2.imencode(".jpg",clean,[cv2.IMWRITE_JPEG_QUALITY,88])
    record.update(output=[out_w,out_h], matrix=[out_w/w,0,(out_w/w-1)/2,0,out_h/h,(out_h/h-1)/2,0,0,1],
                  image="data:image/jpeg;base64,"+base64.b64encode(data.tobytes()).decode() if ok else None,
                  decoder="OpenCV IMREAD_COLOR")
    if encoded is not None:
        from PIL import Image
        from io import BytesIO
        try:
            with Image.open(BytesIO(encoded)) as source:
                record["encoded"] = list(source.size)
                record["exif_orientation"] = int(source.getexif().get(274,1))
        except (OSError, ValueError):
            record["encoded"] = None
            record["exif_orientation"] = None
    return record
