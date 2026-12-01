from __future__ import annotations

import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
import hashlib
import http.client
import json
import math
from pathlib import Path
import random
import re
import shutil
import struct
import sys
import tarfile
import time
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import zipfile

import numpy as np
import scipy.io as sio


VERSION = "2.0.0-mpii"
DATA_DIR = Path(__file__).resolve().parent
URL_ANN = ("https://datasets.d2.mpi-inf.mpg.de/andriluka14cvpr/mpii_human_pose_v1_u12_2.zip",)
URL_IMG = ("https://datasets.d2.mpi-inf.mpg.de/andriluka14cvpr/mpii_human_pose_v1.tar.gz",)
MAT_NAME = "mpii_human_pose_v1_u12_1.mat"
FLIP_INDEX = [0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15]
SPLITS = ("train", "val", "test")
USER_AGENT = "PoseFinder-dataset/2.0 (MPII Human Pose; educational project)"

# índice COCO -> índice MPII (0 r-ankle, 1 r-knee, 2 r-hip, 3 l-hip, 4 l-knee, 5 l-ankle,
# 10 r-wrist, 11 r-elbow, 12 r-shoulder, 13 l-shoulder, 14 l-elbow, 15 l-wrist)
COCO_TO_MPII = {5: 13, 6: 12, 7: 14, 8: 11, 9: 15, 10: 10,
                11: 3, 12: 2, 13: 4, 14: 1, 15: 5, 16: 0}
LIMBS_COCO = [7, 8, 9, 10, 13, 14, 15, 16]  # codos, muñecas, rodillas, tobillos
LIMBS_MPII = {COCO_TO_MPII[k] for k in LIMBS_COCO}


def log(message: str) -> None:
    print(message, flush=True)


def save_text(path: Path, text: str) -> None:
    """Escritura atómica para no dejar manifiestos a medias."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(text, encoding="utf-8", newline="\n")
    temporary.replace(path)


def save_json(path: Path, value: object) -> None:
    save_text(path, json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def digest(path: Path) -> str:
    sha = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(1024 * 1024):
            sha.update(chunk)
    return sha.hexdigest()


def download(urls: list[str], destination: Path, timeout: int, attempts: int) -> None:
    """Descarga con reintentos y .part; usa Range si el servidor lo admite."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    partial = destination.with_name(destination.name + ".part")
    source_record = destination.with_name(destination.name + ".part.url")
    previous_url = source_record.read_text(encoding="utf-8") if source_record.exists() else ""
    if partial.exists() and previous_url in urls:
        urls = [previous_url] + [url for url in urls if url != previous_url]
    errors = []
    for url in urls:
        if previous_url != url:
            partial.unlink(missing_ok=True)
        source_record.write_text(url, encoding="utf-8")
        previous_url = url
        for attempt in range(attempts):
            offset = partial.stat().st_size if partial.exists() else 0
            headers = {"User-Agent": USER_AGENT, "Accept-Encoding": "identity"}
            if offset:
                headers["Range"] = f"bytes={offset}-"
            try:
                with urlopen(Request(url, headers=headers), timeout=timeout) as response:
                    status = response.status
                    content_range = response.headers.get("Content-Range", "")
                    if status == 206:
                        match = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", content_range)
                        if not match or int(match[1]) != offset:
                            raise ValueError("El servidor devolvió un rango inesperado.")
                        expected_total = int(match[3])
                        mode = "ab"
                    elif status == 200:
                        mode = "wb"  # si ignora Range, reiniciar: nunca concatenar un archivo entero
                        offset = 0
                        length = response.headers.get("Content-Length")
                        expected_total = int(length) if length else None
                    else:
                        raise ValueError(f"Respuesta HTTP no válida: {status}.")
                    received = offset
                    last_progress = time.monotonic()
                    with partial.open(mode) as handle:
                        while chunk := response.read(1024 * 1024):
                            handle.write(chunk)
                            received += len(chunk)
                            if time.monotonic() - last_progress >= 10:
                                total = f" / {expected_total / 2**20:.1f} MiB" if expected_total else " MiB"
                                log(f"  {destination.name}: {received / 2**20:.1f}{total}")
                                last_progress = time.monotonic()
                    if expected_total is not None and received != expected_total:
                        raise ValueError("Descarga incompleta; se conserva el archivo .part.")
                partial.replace(destination)
                source_record.unlink(missing_ok=True)
                return
            except HTTPError as error:
                total = error.headers.get("Content-Range", "")
                if error.code == 416 and total == f"bytes */{offset}" and offset:
                    partial.replace(destination)
                    source_record.unlink(missing_ok=True)
                    return
                if error.code == 416:
                    partial.unlink(missing_ok=True)
                errors.append(f"HTTP {error.code}")
            except (URLError, OSError, ValueError, http.client.HTTPException) as error:
                errors.append(str(error))
            log(f"  Reintento {attempt + 1}/{attempts}: {destination.name}: {errors[-1]}")
            if attempt + 1 < attempts:
                time.sleep(min(2**attempt, 4))
    raise RuntimeError(f"No se pudo descargar {destination.name}. Último error: {errors[-1]}")


# --------------------------------------------------------------------------------------
# Anotaciones MPII
# --------------------------------------------------------------------------------------

def get_mat(cache: Path, supplied: Path | None, timeout: int, attempts: int) -> Path:
    if supplied:
        if not supplied.is_file():
            raise ValueError(f"--mat no existe: {supplied}")
        return supplied
    target = cache / "anotaciones" / MAT_NAME
    if target.is_file():
        return target
    archive = cache / "mpii_annotations.zip"
    if not archive.exists():
        log("Descargando anotaciones de MPII (unos 12 MB).")
        download(list(URL_ANN), archive, timeout, attempts)
    try:
        with zipfile.ZipFile(archive) as source:
            member = next((n for n in source.namelist() if n.endswith(MAT_NAME)), None)
            if member is None:
                raise KeyError(MAT_NAME)
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = target.with_name(target.name + ".tmp")
            with source.open(member) as incoming, temporary.open("wb") as outgoing:
                shutil.copyfileobj(incoming, outgoing)
            temporary.replace(target)
    except (zipfile.BadZipFile, KeyError) as error:
        raise ValueError(f"ZIP de anotaciones inválido: {archive}. Retíralo y repite la descarga.") from error
    return target


def as_list(value) -> list:
    if value is None:
        return []
    return list(value) if isinstance(value, (list, tuple, np.ndarray)) else [value]


def as_int(value) -> int | None:
    try:
        array = np.asarray(value)
        return int(array.reshape(-1)[0]) if array.size == 1 else None
    except (TypeError, ValueError, OverflowError):
        return None


def is_visible(point) -> bool:
    value = getattr(point, "is_visible", 1)
    if isinstance(value, np.ndarray):
        value = value.item() if value.size == 1 else 1  # vacío: se asume visible
    try:
        return int(value) != 0
    except (TypeError, ValueError):
        return True


def read_annotations(mat_path: Path) -> list[dict]:
    """Imágenes de entrenamiento con TODAS sus personas anotadas.

    Devuelve [{name, video, group, people:[{mpii_id: (x, y, visible)}], hidden}, ...].
    """
    release = sio.loadmat(str(mat_path), struct_as_record=False, squeeze_me=True)["RELEASE"]
    annolist = as_list(release.annolist)
    flags = as_list(release.img_train)  # una sola conversión (hacerla dentro del bucle es O(n²))
    result = []
    for annotation, flag in zip(annolist, flags):
        if as_int(flag) != 1:
            continue
        rects = as_list(getattr(annotation, "annorect", None))
        people, complete = [], bool(rects)
        for rect in rects:
            points = getattr(getattr(rect, "annopoints", None), "point", None)
            if points is None:
                complete = False  # persona sin anotar: la imagen enseñaría "falsos fondos"
                break
            person = {}
            for point in as_list(points):
                point_id = as_int(getattr(point, "id", None))
                try:
                    x, y = float(point.x), float(point.y)
                except (TypeError, ValueError, AttributeError):
                    continue
                if point_id is not None and math.isfinite(x) and math.isfinite(y):
                    person[point_id] = (x, y, is_visible(point))
            if not person:
                complete = False
                break
            people.append(person)
        if not (complete and people):
            continue
        name = str(annotation.image.name)
        if not re.fullmatch(r"[\w\-]+\.jpg", name):
            continue
        video = as_int(getattr(annotation, "vididx", None))
        hidden = any(not vis for person in people for pid, (_, _, vis) in person.items() if pid in LIMBS_MPII)
        result.append({"name": name, "video": video, "group": f"vid:{video}" if video is not None else f"img:{name}",
                       "people": people, "hidden": hidden})
    return result


def split_for(group: str, config: dict) -> str:
    """Asignación estable de cada video a una partición (proporcional a las cantidades pedidas)."""
    value = int(hashlib.sha256(f"{config['seed']}:{group}".encode()).hexdigest()[:12], 16) / 16**12
    position = value * (config["train"] + config["val"] + config["test"])
    if position < config["train"]:
        return "train"
    return "val" if position < config["train"] + config["val"] else "test"


def person_label(person: dict, width: int, height: int, minimum: int):
    """Persona MPII -> (keypoints 17x3 en píxeles, caja x1,y1,x2,y2) o None si no sirve."""
    keypoints = np.zeros((17, 3), dtype=np.float64)
    for coco, mpii in COCO_TO_MPII.items():
        if mpii in person:
            x, y, visible = person[mpii]
            if 0 <= x < width and 0 <= y < height:
                keypoints[coco] = (x, y, 2 if visible else 1)
    if (keypoints[:, 2] > 0).sum() < minimum:
        return None
    coords = np.array([(x, y) for x, y, _ in person.values()])
    x1, y1 = coords.min(0)
    x2, y2 = coords.max(0)
    margin_x, margin_y = 0.12 * (x2 - x1) + 8, 0.12 * (y2 - y1) + 8
    box = (max(0.0, x1 - margin_x), max(0.0, y1 - margin_y), min(float(width), x2 + margin_x), min(float(height), y2 + margin_y))
    if box[2] - box[0] < 20 or box[3] - box[1] < 20:
        return None
    return keypoints, box


def format_row(keypoints, box, width: int, height: int) -> str:
    x1, y1, x2, y2 = box
    values = [(x1 + x2) / (2 * width), (y1 + y2) / (2 * height), (x2 - x1) / width, (y2 - y1) / height]
    for x, y, visibility in keypoints:
        if visibility > 0:
            values.extend((x / width, y / height, int(visibility)))
        else:
            values.extend((0, 0, 0))
    return "0 " + " ".join(f"{v:.8f}" if isinstance(v, float) else str(v) for v in values)


# --------------------------------------------------------------------------------------
# Imágenes
# --------------------------------------------------------------------------------------

def jpeg_size(path: Path) -> tuple[int, int]:
    """Comprobación básica de JPEG, marca final y dimensiones; no decodifica píxeles."""
    with path.open("rb") as handle:
        if handle.read(2) != b"\xff\xd8":
            raise ValueError(f"No es JPEG: {path.name}.")
        handle.seek(0, 2)
        length = handle.tell()
        handle.seek(max(0, length - 64))
        if b"\xff\xd9" not in handle.read():
            raise ValueError(f"JPEG incompleto: {path.name}.")
        handle.seek(2)
        while handle.tell() < length:
            if handle.read(1) != b"\xff":
                raise ValueError(f"Cabecera JPEG inválida: {path.name}.")
            marker = handle.read(1)
            while marker == b"\xff":
                marker = handle.read(1)
            if not marker or marker[0] in (0xD9, 0xDA):
                break
            if marker[0] in (*range(0xD0, 0xD8), 0xD8, 0x01):
                continue
            raw = handle.read(2)
            if len(raw) != 2:
                break
            size = struct.unpack(">H", raw)[0]
            if size < 2:
                break
            if marker[0] in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                raw = handle.read(5)
                if len(raw) != 5:
                    break
                height, width = struct.unpack(">HH", raw[1:])
                return width, height
            handle.seek(size - 2, 1)
    raise ValueError(f"No se pudieron leer dimensiones JPEG: {path.name}.")


def extract_images(names: list[str], raw_dir: Path, get_tar) -> None:
    """Extrae del tar.gz solo las imágenes que faltan en la caché (lectura en streaming)."""
    pending = {n for n in names if not (raw_dir / n).is_file()}
    if not pending:
        return
    tar_path = get_tar()
    log(f"Extrayendo {len(pending)} imágenes del tar.gz (recorre el archivo; puede tardar varios minutos)...")
    raw_dir.mkdir(parents=True, exist_ok=True)
    with tarfile.open(tar_path, "r|gz") as archive:
        for member in archive:
            name = Path(member.name).name  # solo el nombre: nunca rutas del tar
            if member.isfile() and name in pending:
                source = archive.extractfile(member)
                temporary = raw_dir / (name + ".tmp")
                with temporary.open("wb") as outgoing:
                    shutil.copyfileobj(source, outgoing)
                temporary.replace(raw_dir / name)
                pending.discard(name)
                if not pending:
                    break
    if pending:
        raise ValueError(f"Faltan {len(pending)} imágenes en el tar.gz (por ejemplo {sorted(pending)[0]}).")


# --------------------------------------------------------------------------------------
# Oclusión sintética (determinista: el plan se guarda en seleccion.json)
# --------------------------------------------------------------------------------------

def plan_occlusion(keypoints_list, width: int, height: int, rng: random.Random):
    """Elige 1-2 extremidades visibles y planea parches; devuelve (parches, keypoints nuevos) o None."""
    person_index = rng.randrange(len(keypoints_list))
    keypoints = keypoints_list[person_index]
    candidates = [k for k in LIMBS_COCO if keypoints[k, 2] == 2]
    if not candidates:
        return None
    labeled = keypoints[keypoints[:, 2] > 0]
    half = max(12, int(0.18 * (labeled[:, 1].max() - labeled[:, 1].min())))
    new_keypoints = [k.copy() for k in keypoints_list]
    patches = []
    for limb in rng.sample(candidates, min(len(candidates), rng.choice([1, 1, 2]))):
        cx = keypoints[limb, 0] + rng.randint(-half // 4, half // 4)
        cy = keypoints[limb, 1] + rng.randint(-half // 4, half // 4)
        a, b = int(max(0, cx - half)), int(max(0, cy - half))
        c, d = int(min(width, cx + half)), int(min(height, cy + half))
        if c - a < 4 or d - b < 4:
            continue
        if rng.random() < 0.5:
            patches.append([a, b, c, d, "ruido", rng.randrange(10**6)])
        else:
            patches.append([a, b, c, d, "gris", [rng.randint(60, 199) for _ in range(3)]])
        for person in new_keypoints:  # cualquier punto tapado pasa a v=1 (oculto pero etiquetado)
            for j in range(17):
                if person[j, 2] > 0 and a <= person[j, 0] < c and b <= person[j, 1] < d:
                    person[j, 2] = 1
    return (patches, new_keypoints) if patches else None


def apply_patches(source: Path, destination: Path, patches: list) -> None:
    try:
        import cv2
    except ImportError as error:
        raise RuntimeError("La oclusión sintética necesita opencv-python (o usa --oclusion-sintetica 0).") from error
    image = cv2.imread(str(source), cv2.IMREAD_COLOR | cv2.IMREAD_IGNORE_ORIENTATION)
    if image is None:
        raise ValueError(f"No se pudo leer {source.name}.")
    for a, b, c, d, kind, value in patches:
        if kind == "ruido":
            image[b:d, a:c] = np.random.default_rng(value).integers(0, 256, (d - b, c - a, 3), dtype=np.uint8)
        else:
            image[b:d, a:c] = value
    temporary = destination.with_name("tmp_" + destination.name)
    if not cv2.imwrite(str(temporary), image, [cv2.IMWRITE_JPEG_QUALITY, 95]):
        raise ValueError(f"No se pudo escribir {destination.name}.")
    temporary.replace(destination)


# --------------------------------------------------------------------------------------
# Selección
# --------------------------------------------------------------------------------------

def plan_pools(candidates: list[dict], config: dict) -> dict:
    """Fase A (sin leer imágenes): por partición, un conjunto algo mayor al pedido, ya barajado."""
    by_split = {s: [] for s in SPLITS}
    for item in candidates:
        by_split[split_for(item["group"], config)].append(item)

    def margin(n: int) -> int:  # sobra para cubrir descartes al leer dimensiones
        return math.ceil(n * 1.3) + 10

    pools = {}
    for index, split in enumerate(SPLITS):
        items = sorted(by_split[split], key=lambda c: c["name"])
        random.Random(config["seed"] + index).shuffle(items)
        hidden = [c for c in items if c["hidden"]]
        plain = [c for c in items if not c["hidden"]]
        count = config[split]
        need_hidden = min(len(hidden), round(count * config["prop_hidden"]))
        need_plain = count - need_hidden
        pools[split] = {"hidden": hidden[:margin(need_hidden)], "plain": plain[:margin(need_plain)],
                        "need_hidden": need_hidden, "need_plain": need_plain,
                        "available": len(items), "available_hidden": len(hidden)}
    return pools


def build_record(item: dict, raw_dir: Path, config: dict, split: str):
    name = item["name"]
    try:
        width, height = jpeg_size(raw_dir / name)
    except (ValueError, OSError) as error:
        raise ValueError("jpeg_invalido") from error
    keypoints_list, boxes = [], []
    for person in item["people"]:
        built = person_label(person, width, height, config["min_keypoints"])
        if built is None:
            raise ValueError("persona_no_valida")  # no dejar personas sin etiquetar
        keypoints_list.append(built[0])
        boxes.append(built[1])
    record = {"split": split, "name": name, "filename": f"mpii_{Path(name).stem}.jpg", "origin": "mpii",
              "video": item["video"], "group": item["group"], "width": width, "height": height,
              "hidden_limbs": item["hidden"], "synthetic": False,
              "labels": [format_row(k, b, width, height) for k, b in zip(keypoints_list, boxes)]}
    return record, keypoints_list, boxes


def make_selection(pools: dict, raw_dir: Path, config: dict, base_stats: dict) -> dict:
    records, discarded, stats = [], Counter(), dict(base_stats)
    stats["splits"] = {}
    for split in SPLITS:
        pool = pools[split]
        valid = {"hidden": [], "plain": []}
        for kind in valid:
            for item in pool[kind]:
                try:
                    valid[kind].append(build_record(item, raw_dir, config, split))
                except ValueError as error:
                    discarded[str(error)] += 1
        chosen = valid["hidden"][:pool["need_hidden"]] + valid["plain"][:pool["need_plain"]]
        if len(chosen) < config[split]:  # completar con lo que sobre
            leftovers = valid["hidden"][pool["need_hidden"]:] + valid["plain"][pool["need_plain"]:]
            chosen += leftovers[:config[split] - len(chosen)]
        if len(chosen) < config[split]:
            raise ValueError(f"Solo hay {len(chosen)} imágenes válidas de las {config[split]} pedidas en {split}; reduce las cantidades.")
        chosen.sort(key=lambda t: t[0]["name"])
        extra = 0
        for record, keypoints_list, boxes in chosen:
            records.append(record)
            if split != "train" or config["prop_synthetic"] <= 0:
                continue
            rng = random.Random(f"{config['seed']}:occ:{record['name']}")
            if rng.random() >= config["prop_synthetic"]:
                continue
            plan = plan_occlusion(keypoints_list, record["width"], record["height"], rng)
            if plan is None:
                continue
            patches, new_keypoints = plan
            stem = Path(record["filename"]).stem
            records.append(dict(record, filename=f"{stem}_occ.jpg", synthetic=True, source=record["filename"],
                                hidden_limbs=True, patches=patches,
                                labels=[format_row(k, b, record["width"], record["height"]) for k, b in zip(new_keypoints, boxes)]))
            extra += 1
        stats["splits"][split] = {"selected": len(chosen), "with_real_hidden_limbs": sum(1 for r, _, _ in chosen if r["hidden_limbs"]),
                                  "synthetic_copies": extra, "available_in_split": pool["available"],
                                  "available_with_hidden_limbs": pool["available_hidden"]}
    stats["discarded_candidates"] = dict(discarded)
    records.sort(key=lambda r: (SPLITS.index(r["split"]), r["filename"]))
    return {"schema": 2, "script_version": VERSION, "config": config, "selection_stats": stats, "records": records}


def paths_for(output: Path, record: dict) -> tuple[Path, Path]:
    split, filename = record["split"], record["filename"]
    if split not in SPLITS or not re.fullmatch(r"mpii_[\w\-]+\.jpg", filename):
        raise ValueError("Ruta inesperada dentro del manifiesto de selección.")
    return output / "images" / split / filename, output / "labels" / split / (filename[:-4] + ".txt")


def verify(output: Path, selection: dict) -> dict:
    counts, synthetic, people, hashes = Counter(), Counter(), Counter(), {}
    group_split, seen_bytes = {}, {}
    for record in selection["records"]:
        image, label = paths_for(output, record)
        if group_split.setdefault(record["group"], record["split"]) != record["split"]:
            raise ValueError(f"El video/origen {record['group']} aparece en dos particiones.")
        if jpeg_size(image) != (record["width"], record["height"]):
            raise ValueError(f"Las dimensiones no coinciden: {image.name}.")
        text = label.read_text(encoding="utf-8").splitlines()
        if text != record["labels"]:
            raise ValueError(f"La etiqueta difiere de la selección guardada: {label}.")
        for row in text:
            values = [float(item) for item in row.split()]
            if len(values) != 56 or values[0] != 0 or not all(math.isfinite(x) for x in values):
                raise ValueError(f"Formato de etiqueta inválido: {label}.")
            if not all(0 <= x <= 1 for x in values[1:5]) or values[3] <= 0 or values[4] <= 0:
                raise ValueError(f"Caja inválida en {label}.")
            for index in range(5, 56, 3):
                x, y, visibility = values[index:index + 3]
                if not 0 <= x <= 1 or not 0 <= y <= 1 or visibility not in (0, 1, 2):
                    raise ValueError(f"Punto inválido en {label}.")
        checksum = digest(image)
        other = seen_bytes.get(checksum)
        if other and other["split"] != record["split"]:
            raise ValueError(f"Imágenes idénticas en distintas particiones: {other['filename']} y {record['filename']}.")
        seen_bytes[checksum] = record
        hashes[f"images/{record['split']}/{record['filename']}"] = checksum
        if record["synthetic"]:
            synthetic[record["split"]] += 1
        else:
            counts[record["split"]] += 1
        people[record["split"]] += len(text)
    for split in SPLITS:
        if counts[split] != selection["config"][split]:
            raise ValueError(f"Cantidad inesperada en {split}.")
        expected_names = {r["filename"] for r in selection["records"] if r["split"] == split}
        actual_names = {p.name for p in (output / "images" / split).glob("*.jpg")}
        expected_labels = {name[:-4] + ".txt" for name in expected_names}
        actual_labels = {p.name for p in (output / "labels" / split).glob("*.txt")}
        if expected_names != actual_names or expected_labels != actual_labels:
            raise ValueError(f"Hay imágenes o etiquetas sobrantes o faltantes en {split}.")
    return {"images": dict(counts), "synthetic_images": dict(synthetic), "annotated_people": dict(people),
            "image_sha256": hashes}


def write_outputs(output: Path, selection: dict, results: dict) -> None:
    yaml_path = json.dumps(output.as_posix(), ensure_ascii=False)
    save_text(output / "data.yaml", f"path: {yaml_path}\ntrain: images/train\nval: images/val\ntest: images/test\n"
                                    f"kpt_shape: [17, 3]\nflip_idx: {FLIP_INDEX}\nnames:\n  0: person\n")
    fields = ["split", "filename", "original_name", "origin", "video", "synthetic", "hidden_limbs", "source"]
    with (output / "procedencia.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        for r in selection["records"]:
            writer.writerow(dict(r, original_name=r["name"], source=r.get("source", "")))
    audit = output / "revision_manual.csv"
    if not audit.exists():
        rows = [r for r in selection["records"] if r["split"] == "train"]
        random.Random(selection["config"]["seed"] + 100).shuffle(rows)
        with audit.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(["imagen", "etiqueta", "personas", "correcta_si_no", "tipo_error", "correccion", "observaciones"])
            for row in rows[:25]:
                image, label = paths_for(output, row)
                writer.writerow([image.relative_to(output).as_posix(), label.relative_to(output).as_posix(), len(row["labels"]), "", "", "", ""])
    save_json(output / "resumen.json", {
        "complete": True, "verified_at_utc": datetime.now(timezone.utc).isoformat(),
        "script_version": VERSION, "config": selection["config"],
        "selection_stats": selection["selection_stats"], **results,
        "limitations": [
            "MPII no anota nariz, ojos ni orejas: esos 5 puntos van con v=0 y no aportan a la pérdida.",
            "Separación por video de origen (vididx); no hay garantía de separación por persona o escena entre videos distintos.",
            "Imágenes con alguna persona sin anotar o no válida se descartan completas para no enseñar falsos fondos.",
            "Las copias *_occ son parches sintéticos solo en train; val y test usan oclusiones reales de MPII.",
            "La licencia de MPII debe confirmarse en la página oficial antes de redistribuir el dataset.",
        ],
    })


def parser() -> argparse.ArgumentParser:
    command = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    command.add_argument("--train", type=int, default=1500, help="Imágenes reales de entrenamiento (1500).")
    command.add_argument("--val", type=int, default=200, help="Imágenes de validación (200).")
    command.add_argument("--test", type=int, default=200, help="Imágenes de prueba reservada (200).")
    command.add_argument("--seed", type=int, default=42, help="Semilla de la selección (42).")
    command.add_argument("--min-puntos", type=int, default=6, help="Mínimo de puntos COCO anotados por persona (6).")
    command.add_argument("--prop-ocultas", type=float, default=0.7, help="Fracción de imágenes con extremidades ocultas reales (0.7).")
    command.add_argument("--oclusion-sintetica", type=float, default=0.3, help="Fracción de imágenes de train que reciben una copia con parches (0.3; 0 = desactivar).")
    command.add_argument("--salida", type=Path, default=DATA_DIR / "processed" / "posefinder_mpii")
    command.add_argument("--cache", type=Path, default=DATA_DIR / "cache" / "mpii", help="Descargas e imágenes extraídas.")
    command.add_argument("--mat", type=Path, help=f"{MAT_NAME} ya descargado.")
    command.add_argument("--imagenes-tar", type=Path, help="mpii_human_pose_v1.tar.gz ya descargado.")
    command.add_argument("--timeout", type=int, default=30, help="Segundos sin respuesta antes de reintentar (30).")
    command.add_argument("--reintentos", type=int, default=3, help="Intentos por servidor (3).")
    command.add_argument("--verificar", action="store_true", help="Comprobar una salida existente, sin descargar ni modificar archivos.")
    return command


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    output = args.salida.expanduser().resolve()
    selection_path = output / "seleccion.json"
    if args.verificar:
        selection = json.loads(selection_path.read_text(encoding="utf-8"))
        results = verify(output, selection)
        previous = json.loads((output / "resumen.json").read_text(encoding="utf-8"))
        if previous.get("complete") is not True or results["image_sha256"] != previous["image_sha256"]:
            raise ValueError("La salida no está completa o cambió el contenido de una imagen.")
        log("Verificación correcta: " + json.dumps(results["images"]) + " + sintéticas " + json.dumps(results["synthetic_images"]))
        return 0
    if min(args.train, args.val, args.test, args.timeout, args.reintentos) < 1 or not 1 <= args.min_puntos <= 17:
        raise ValueError("Las cantidades deben ser positivas y --min-puntos debe estar entre 1 y 17.")
    if not 0 <= args.prop_ocultas <= 1 or not 0 <= args.oclusion_sintetica <= 1:
        raise ValueError("--prop-ocultas y --oclusion-sintetica deben estar entre 0 y 1.")
    config = {"dataset": "mpii", "train": args.train, "val": args.val, "test": args.test, "seed": args.seed,
              "min_keypoints": args.min_puntos, "prop_hidden": args.prop_ocultas, "prop_synthetic": args.oclusion_sintetica}
    cache = args.cache.expanduser().resolve()
    raw_dir = cache / "images"

    def get_tar() -> Path:
        if args.imagenes_tar:
            if not args.imagenes_tar.is_file():
                raise ValueError(f"--imagenes-tar no existe: {args.imagenes_tar}")
            return args.imagenes_tar
        path = cache / "mpii_human_pose_v1.tar.gz"
        if not path.exists():
            log("Descargando imágenes de MPII (~12.9 GB; si se corta, repite el comando y continúa).")
            download(list(URL_IMG), path, args.timeout, args.reintentos)
        return path

    if selection_path.exists():
        selection = json.loads(selection_path.read_text(encoding="utf-8"))
        if selection.get("schema") != 2 or selection.get("script_version") != VERSION or selection["config"] != config:
            raise ValueError("Ya existe otra selección en --salida. Repite los parámetros originales o elige una carpeta de salida nueva.")
        log("Reutilizando la selección guardada; no se cambian las particiones.")
    else:
        if output.exists() and any(output.iterdir()):
            raise ValueError("La salida contiene archivos sin seleccion.json. Usa una carpeta vacía.")
        mat = get_mat(cache, args.mat, args.timeout, args.reintentos)
        log("Leyendo anotaciones de MPII...")
        candidates = read_annotations(mat)
        log(f"Imágenes con todas las personas anotadas: {len(candidates)} "
            f"({sum(c['hidden'] for c in candidates)} con extremidades ocultas reales).")
        pools = plan_pools(candidates, config)
        names = [c["name"] for p in pools.values() for k in ("hidden", "plain") for c in p[k]]
        extract_images(names, raw_dir, get_tar)
        selection = make_selection(pools, raw_dir, config, {"eligible_images": len(candidates)})
        save_json(selection_path, selection)

    summary_path = output / "resumen.json"
    previous_hashes = json.loads(summary_path.read_text(encoding="utf-8")).get("image_sha256", {}) if summary_path.exists() else {}
    save_json(summary_path, {"complete": False, "config": config, "image_sha256": previous_hashes})

    # Descartar lo que no sirva para reutilizarse y extraer de la caché lo que falte.
    for record in selection["records"]:
        image, _ = paths_for(output, record)
        if image.is_file():
            try:
                reusable = jpeg_size(image) == (record["width"], record["height"])
                expected_hash = previous_hashes.get(f"images/{record['split']}/{record['filename']}")
                if expected_hash and not record["synthetic"] and digest(image) != expected_hash:
                    reusable = False
            except (OSError, ValueError):
                reusable = False
            if not reusable:
                image.unlink()
    missing = [r["name"] for r in selection["records"] if not paths_for(output, r)[0].is_file()]
    extract_images(missing, raw_dir, get_tar)

    total = len(selection["records"])
    for index, record in enumerate(selection["records"], 1):
        image, label = paths_for(output, record)
        if not image.is_file():
            image.parent.mkdir(parents=True, exist_ok=True)
            raw = raw_dir / record["name"]
            if record["synthetic"]:
                apply_patches(raw, image, record["patches"])
            else:
                temporary = image.with_name("tmp_" + image.name)
                shutil.copyfile(raw, temporary)
                temporary.replace(image)
            if jpeg_size(image) != (record["width"], record["height"]):
                image.unlink(missing_ok=True)
                raise ValueError(f"Dimensiones incorrectas al preparar {record['filename']}.")
        save_text(label, "\n".join(record["labels"]) + "\n")
        if index == 1 or index % 100 == 0 or index == total:
            log(f"Preparadas {index}/{total} imágenes.")

    log("Verificando etiquetas, dimensiones y duplicados exactos entre particiones...")
    results = verify(output, selection)
    changed = [k for k, v in results["image_sha256"].items()
               if previous_hashes.get(k, v) != v and not k.endswith("_occ.jpg")]
    if changed:
        raise ValueError("Una fotografía cambió respecto a los hashes guardados. Revisa el origen antes de crear una selección nueva.")
    write_outputs(output, selection, results)
    log("Preparación terminada: " + json.dumps(results["images"]) + " + sintéticas " + json.dumps(results["synthetic_images"]))
    log(f"Configuración para entrenamiento: {output / 'data.yaml'}")
    log(f"Revisión manual pendiente: {output / 'revision_manual.csv'}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        log("\nInterrumpido. Repite el mismo comando para continuar con la selección guardada.")
        raise SystemExit(130)
    except (OSError, ValueError, RuntimeError, KeyError, zipfile.BadZipFile, tarfile.TarError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        print("No se declara completo el dataset. Corrige el problema y repite el mismo comando.", file=sys.stderr)
        raise SystemExit(1)