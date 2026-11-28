#!/usr/bin/env python3
"""Prepara un subconjunto reproducible de COCO Keypoints para PoseFinder.

Python 3.11 o posterior. Solo biblioteca estándar; no instala ni entrena modelos.
Ejecutar desde la raíz del proyecto: python data/preparar_datos.py --help
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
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
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import Request, urlopen
import zipfile


VERSION = "1.0.0"
DATA_DIR = Path(__file__).resolve().parent
# Mismo bucket público de COCO: primero HTTPS y después el enlace oficial HTTP.
BASE_URLS = (
    "https://s3.amazonaws.com/images.cocodataset.org",
    "http://images.cocodataset.org",
)
ANNOTATION_RELATIVE = "annotations/annotations_trainval2017.zip"
ANNOTATION_NAMES = [f"person_keypoints_{split}2017.json" for split in ("train", "val")]
FLIP_INDEX = [0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 12, 11, 14, 13, 16, 15]
COCO_KEYPOINTS = ["nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder", "left_elbow", "right_elbow", "left_wrist", "right_wrist", "left_hip", "right_hip", "left_knee", "right_knee", "left_ankle", "right_ankle"]
SPLITS = ("train", "val", "test")
USER_AGENT = "PoseFinder-dataset/1.0 (COCO Keypoints; educational project)"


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
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def download(urls: list[str], destination: Path, timeout: int, attempts: int) -> None:
    """Descarga con reintentos y .part; usa Range si el servidor lo admite."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    partial = destination.with_name(destination.name + ".part")
    source_record = destination.with_name(destination.name + ".part.url")
    previous_url = source_record.read_text(encoding="utf-8") if source_record.exists() else ""
    if partial.exists() and previous_url in urls:
        # Retomar primero el servidor que produjo los bytes guardados.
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
                        # Si ignora Range, reiniciar: nunca concatenar un archivo entero.
                        mode = "wb"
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
                # Un .part completo también puede recibir 416 al intentar reanudarlo.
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
        # El próximo servidor reinicia; el último conserva su .part para otra ejecución.
    raise RuntimeError(f"No se pudo descargar {destination.name}. Último error: {errors[-1]}")


def annotation_files(cache: Path, supplied: Path | None, timeout: int, attempts: int) -> dict[str, Path]:
    directory = supplied if supplied else cache / "anotaciones"
    paths = {name: directory / name for name in ANNOTATION_NAMES}
    if all(path.is_file() for path in paths.values()):
        return paths
    if supplied:
        raise ValueError("--anotaciones debe contener ambos person_keypoints_*2017.json.")
    archive = cache / "annotations_trainval2017.zip"
    if not archive.exists():
        log("Descargando el paquete oficial de anotaciones (aproximadamente 241 MB).")
        download([f"{base}/{ANNOTATION_RELATIVE}" for base in BASE_URLS], archive, timeout, attempts)
    try:
        with zipfile.ZipFile(archive) as source:
            for name, target in paths.items():
                if target.is_file():
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                temporary = target.with_name(target.name + ".tmp")
                # Extraer únicamente miembros conocidos; no usar extractall.
                with source.open(f"annotations/{name}") as incoming, temporary.open("wb") as outgoing:
                    shutil.copyfileobj(incoming, outgoing)
                temporary.replace(target)
    except (zipfile.BadZipFile, KeyError) as error:
        raise ValueError(f"ZIP de anotaciones inválido: {archive}. Retíralo y repite la descarga.") from error
    return paths


def label_row(annotation: dict, width: int, height: int) -> tuple[str, int]:
    """COCO xywh y 17 tripletas -> clase, caja normalizada y 51 valores."""
    if annotation.get("iscrowd", 0):
        raise ValueError("crowd")
    if annotation.get("category_id") != 1:
        raise ValueError("otra_clase")
    box = annotation.get("bbox", [])
    points = annotation.get("keypoints", [])
    if len(box) != 4 or len(points) != 51 or width <= 0 or height <= 0:
        raise ValueError("formato_invalido")
    if not all(isinstance(x, (int, float)) and math.isfinite(x) for x in [*box, *points]):
        raise ValueError("numero_invalido")
    x, y, w, h = box
    if w <= 0 or h <= 0:
        raise ValueError("caja_invalida")
    x1, y1 = max(0, x), max(0, y)
    x2, y2 = min(width, x + w), min(height, y + h)
    if x2 <= x1 or y2 <= y1:
        raise ValueError("caja_fuera_de_imagen")
    values = [(x1 + x2) / (2 * width), (y1 + y2) / (2 * height), (x2 - x1) / width, (y2 - y1) / height]
    count = 0
    for index in range(0, 51, 3):
        px, py, visibility = points[index:index + 3]
        if visibility not in (0, 1, 2):
            raise ValueError("visibilidad_invalida")
        if visibility:
            if not 0 <= px <= width or not 0 <= py <= height:
                raise ValueError("punto_fuera_de_imagen")
            count += 1
            values.extend((px / width, py / height, visibility))
        else:
            values.extend((0, 0, 0))
    if count == 0:
        raise ValueError("sin_puntos_anotados")
    return "0 " + " ".join(f"{number:.8f}" for number in values), count


def source_keys(image: dict) -> list[str]:
    """Agrupar IDs y URLs de origen repetidas cuando están disponibles."""
    keys = [f"coco:{int(image['id'])}"]
    source = image.get("flickr_url", "")
    if source:
        parts = urlsplit(source)
        keys.append("flickr:" + urlunsplit(("", parts.netloc.lower(), parts.path, "", "")))
    return keys


def candidates(path: Path, origin: str, allowed: list[int], minimum: int) -> tuple[list[dict], dict]:
    log(f"Leyendo {path.name}...")
    with path.open(encoding="utf-8") as handle:
        data = json.load(handle)
    license_info = {item["id"]: item for item in data.get("licenses", [])}
    people = [item for item in data.get("categories", []) if item.get("id") == 1 and item.get("name") == "person"]
    if len(people) != 1 or people[0].get("keypoints") != COCO_KEYPOINTS:
        raise ValueError("Las anotaciones no tienen el esquema COCO de 17 puntos de persona.")
    images = {item["id"]: item for item in data["images"] if item.get("license") in allowed}
    grouped = defaultdict(list)
    skipped = Counter()
    for annotation in data["annotations"]:
        image = images.get(annotation.get("image_id"))
        if image is None:
            continue
        try:
            row, count = label_row(annotation, image["width"], image["height"])
        except (ValueError, TypeError, KeyError) as error:
            skipped[str(error)] += 1
            continue
        grouped[image["id"]].append((int(annotation["id"]), row, count))
    records = []
    for image_id in sorted(grouped):
        annotations = sorted(grouped[image_id])
        if max(item[2] for item in annotations) < minimum:
            continue
        image = images[image_id]
        filename = image["file_name"]
        if not re.fullmatch(r"\d{12}\.jpg", filename) or filename != f"{image_id:012d}.jpg":
            raise ValueError(f"Nombre de imagen inesperado: {filename!r}.")
        license_data = license_info.get(image["license"], {})
        records.append({
            "image_id": image_id, "filename": filename, "origin": origin,
            "width": image["width"], "height": image["height"], "groups": source_keys(image),
            "license_id": image["license"], "license_name": license_data.get("name", ""),
            "license_url": license_data.get("url", ""), "flickr_url": image.get("flickr_url", ""),
            "coco_url": image.get("coco_url", ""),
            "annotation_ids": [item[0] for item in annotations],
            "labels": [item[1] for item in annotations],
        })
    return records, {"eligible_images": len(records), "skipped_annotations": dict(skipped)}


def choose(pool: list[dict], count: int, used: set[str]) -> list[dict]:
    chosen = []
    for record in pool:
        if used.intersection(record["groups"]):
            continue
        chosen.append(record)
        used.update(record["groups"])
        if len(chosen) == count:
            return chosen
    raise ValueError(f"Solo hay {len(chosen)} imágenes elegibles de las {count} solicitadas; reduce las cantidades o revisa los filtros.")


def make_selection(paths: dict[str, Path], config: dict) -> dict:
    used = set()
    records = []
    stats = {}
    fingerprints = {}
    for origin, requested in (("train2017", [("train", config["train"])]),
                              ("val2017", [("val", config["val"]), ("test", config["test"])])):
        path = paths[f"person_keypoints_{origin}.json"]
        fingerprints[path.name] = digest(path)
        pool, stats[origin] = candidates(path, origin, config["licenses"], config["min_keypoints"])
        random.Random(config["seed"] + (0 if origin == "train2017" else 1)).shuffle(pool)
        for split, count in requested:
            records.extend(dict(item, split=split) for item in choose(pool, count, used))
    return {"schema": 1, "script_version": VERSION, "config": config,
            "annotation_sha256": fingerprints, "selection_stats": stats, "records": records}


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


def paths_for(output: Path, record: dict) -> tuple[Path, Path]:
    split, filename = record["split"], record["filename"]
    if split not in SPLITS or not re.fullmatch(r"\d{12}\.jpg", filename):
        raise ValueError("Ruta inesperada dentro del manifiesto de selección.")
    return output / "images" / split / filename, output / "labels" / split / (filename[:-4] + ".txt")


def verify(output: Path, selection: dict) -> dict:
    counts = Counter()
    people = Counter()
    license_counts = Counter()
    hashes = {}
    seen_groups = set()
    seen_bytes = {}
    for record in selection["records"]:
        image, label = paths_for(output, record)
        if seen_groups.intersection(record["groups"]):
            raise ValueError("Hay un origen repetido en la selección.")
        seen_groups.update(record["groups"])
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
            raise ValueError(f"Imágenes idénticas en distintas particiones: {other['filename']} y {record['filename']}. Usa otra selección en una salida nueva.")
        seen_bytes[checksum] = record
        hashes[f"images/{record['split']}/{record['filename']}"] = checksum
        counts[record["split"]] += 1
        people[record["split"]] += len(text)
        license_counts[str(record["license_id"])] += 1
    for split in SPLITS:
        if counts[split] != selection["config"][split]:
            raise ValueError(f"Cantidad inesperada en {split}.")
        expected_names = {r["filename"] for r in selection["records"] if r["split"] == split}
        actual_names = {p.name for p in (output / "images" / split).glob("*.jpg")}
        expected_labels = {name[:-4] + ".txt" for name in expected_names}
        actual_labels = {p.name for p in (output / "labels" / split).glob("*.txt")}
        if expected_names != actual_names or expected_labels != actual_labels:
            raise ValueError(f"Hay imágenes o etiquetas sobrantes o faltantes en {split}.")
    return {"images": dict(counts), "annotated_people": dict(people),
            "image_licenses": dict(license_counts), "image_sha256": hashes}


def write_outputs(output: Path, selection: dict, results: dict) -> None:
    yaml_path = json.dumps(output.as_posix(), ensure_ascii=False)
    save_text(output / "data.yaml", f"path: {yaml_path}\ntrain: images/train\nval: images/val\ntest: images/test\nkpt_shape: [17, 3]\nflip_idx: {FLIP_INDEX}\nnames:\n  0: person\n")
    attribution = output / "procedencia.csv"
    fields = ["split", "image_id", "filename", "origin", "license_id", "license_name", "license_url", "flickr_url", "coco_url"]
    with attribution.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(selection["records"])
    audit = output / "revision_manual.csv"
    if not audit.exists():
        rows = [r for r in selection["records"] if r["split"] == "train"]
        random.Random(selection["config"]["seed"] + 2).shuffle(rows)
        with audit.open("w", encoding="utf-8-sig", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(["imagen", "etiqueta", "personas", "correcta_si_no", "tipo_error", "correccion", "observaciones"])
            for row in rows[:20]:
                image, label = paths_for(output, row)
                writer.writerow([image.relative_to(output).as_posix(), label.relative_to(output).as_posix(), len(row["labels"]), "", "", "", ""])
    save_json(output / "resumen.json", {
        "complete": True, "verified_at_utc": datetime.now(timezone.utc).isoformat(),
        "script_version": VERSION, "config": selection["config"],
        "annotation_sha256": selection["annotation_sha256"], "selection_stats": selection["selection_stats"],
        **results,
        "limitations": [
            "Separación por ID de imagen y URL de Flickr cuando existe; sin garantía de separación por persona o escena no identificada.",
            "Los pesos preentrenados de COCO pueden haber utilizado estas imágenes. Evaluar además un video propio reservado.",
            "La comprobación JPEG verifica cabecera, marca final y dimensiones; no sustituye la decodificación ni la revisión visual.",
            "La revisión manual y la verificación de autoría y permisos de redistribución siguen pendientes.",
        ],
    })


def parser() -> argparse.ArgumentParser:
    command = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    command.add_argument("--train", type=int, default=1500, help="Imágenes de entrenamiento (1500).")
    command.add_argument("--val", type=int, default=200, help="Imágenes de validación (200).")
    command.add_argument("--test", type=int, default=200, help="Imágenes de prueba reservada (200).")
    command.add_argument("--seed", type=int, default=42, help="Semilla de la selección (42).")
    command.add_argument("--min-puntos", type=int, default=6, help="Mínimo de puntos anotados en al menos una persona por imagen (6).")
    command.add_argument("--licencias", default="4,5", help="IDs de licencia COCO permitidos (4,5: BY y BY-SA).")
    command.add_argument("--salida", type=Path, default=DATA_DIR / "processed" / "posefinder")
    command.add_argument("--cache", type=Path, default=DATA_DIR / "cache" / "coco2017")
    command.add_argument("--anotaciones", type=Path, help="Carpeta con los dos JSON oficiales ya extraídos.")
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
        log("Verificación correcta: " + json.dumps(results["images"]))
        return 0
    if min(args.train, args.val, args.test, args.timeout, args.reintentos) < 1 or not 1 <= args.min_puntos <= 17:
        raise ValueError("Las cantidades deben ser positivas y --min-puntos debe estar entre 1 y 17.")
    try:
        licenses = sorted(set(int(value.strip()) for value in args.licencias.split(",")))
    except ValueError as error:
        raise ValueError("--licencias debe ser una lista de IDs, por ejemplo 4,5.") from error
    if not licenses or not set(licenses).issubset(range(1, 9)):
        raise ValueError("Los IDs de licencia COCO deben estar entre 1 y 8.")
    config = {"train": args.train, "val": args.val, "test": args.test, "seed": args.seed,
              "min_keypoints": args.min_puntos, "licenses": licenses}
    if selection_path.exists():
        selection = json.loads(selection_path.read_text(encoding="utf-8"))
        if selection.get("schema") != 1 or selection.get("script_version") != VERSION or selection["config"] != config:
            raise ValueError("Ya existe otra selección en --salida. Repite los parámetros originales o elige una carpeta de salida nueva.")
        log("Reutilizando la selección guardada; no se cambian las particiones.")
    else:
        if output.exists() and any(output.iterdir()):
            raise ValueError("La salida contiene archivos sin seleccion.json. Usa una carpeta vacía.")
        paths = annotation_files(args.cache.expanduser().resolve(), args.anotaciones, args.timeout, args.reintentos)
        selection = make_selection(paths, config)
        save_json(selection_path, selection)
    # Conservar hashes previos al reparar: no aceptar silenciosamente otra imagen.
    summary_path = output / "resumen.json"
    previous_hashes = json.loads(summary_path.read_text(encoding="utf-8")).get("image_sha256", {}) if summary_path.exists() else {}
    save_json(summary_path, {"complete": False, "config": config, "image_sha256": previous_hashes})
    total = len(selection["records"])
    for index, record in enumerate(selection["records"], 1):
        image, label = paths_for(output, record)
        if image.is_file():
            try:
                reusable = jpeg_size(image) == (record["width"], record["height"])
                expected_hash = previous_hashes.get(f"images/{record['split']}/{record['filename']}")
                if expected_hash and digest(image) != expected_hash:
                    reusable = False
            except (OSError, ValueError):
                reusable = False
            if not reusable:
                image.unlink()
        if not image.is_file():
            relative = f"{record['origin']}/{record['filename']}"
            download([f"{base}/{relative}" for base in BASE_URLS], image, args.timeout, args.reintentos)
            if jpeg_size(image) != (record["width"], record["height"]):
                image.unlink(missing_ok=True)
                raise ValueError(f"Dimensiones incorrectas al descargar {record['filename']}.")
        save_text(label, "\n".join(record["labels"]) + "\n")
        if index == 1 or index % 20 == 0 or index == total:
            log(f"Preparadas {index}/{total} imágenes.")
    log("Verificando etiquetas, dimensiones y duplicados exactos entre particiones...")
    results = verify(output, selection)
    if previous_hashes and previous_hashes != results["image_sha256"]:
        raise ValueError("Una fotografía cambió respecto a los hashes guardados. Revisa el origen antes de crear una selección nueva.")
    write_outputs(output, selection, results)
    log("Preparación terminada: " + json.dumps(results["images"]))
    log(f"Configuración para entrenamiento: {output / 'data.yaml'}")
    log(f"Revisión manual pendiente: {output / 'revision_manual.csv'}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        log("\nInterrumpido. Repite el mismo comando para continuar con la selección guardada.")
        raise SystemExit(130)
    except (OSError, ValueError, RuntimeError, KeyError, zipfile.BadZipFile) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        print("No se declara completo el dataset. Corrige el problema y repite el mismo comando.", file=sys.stderr)
        raise SystemExit(1)
