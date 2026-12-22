"""Prépare les photos du site. À relancer après tout ajout dans img/preview.

- lit les originaux de img/preview (jamais modifiés) ; le sous-dossier donne le tag
- génère des WebP dans img/web/{400,800,2048}, orientation EXIF appliquée
- écrit photos.js avec les chemins et les dimensions

Usage : python3 photos.py [--force]      (nécessite Pillow)
"""
import io
import json
import os
import re
import sys
import unicodedata
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageCms, ImageOps

SRC = Path("img/preview")
OUT = Path("img/web")
EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
THUMBS = (400, 800)  # largeur des vignettes
FULL = 2048          # plus grand côté, pour la visionneuse


def slug(text):
    """Nom sans espace, accent ni virgule : sûr dans une URL et dans srcset."""
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^A-Za-z0-9]+", "-", text).strip("-").lower()


def outputs(name):
    return {size: OUT / str(size) / f"{name}.webp" for size in (*THUMBS, FULL)}


def to_srgb(img):
    profile = img.info.get("icc_profile")
    if profile and img.mode == "RGB":
        try:
            return ImageCms.profileToProfile(
                img, ImageCms.ImageCmsProfile(io.BytesIO(profile)),
                ImageCms.createProfile("sRGB"))
        except ImageCms.PyCMSError:
            pass
    return img.convert("RGB")


def process(job):
    path, tag, name, force = job
    files = outputs(name)
    fresh = all(f.exists() and f.stat().st_mtime >= path.stat().st_mtime
                for f in files.values())
    if force or not fresh:
        with Image.open(path) as original:
            img = to_srgb(ImageOps.exif_transpose(original))
        for size, file in files.items():
            side = max(img.size) if size == FULL else img.width
            ratio = min(1, size / side)
            dims = (round(img.width * ratio), round(img.height * ratio))
            file.parent.mkdir(parents=True, exist_ok=True)
            img.resize(dims, Image.LANCZOS).save(
                file, quality=82 if size == FULL else 75, method=4)
    with Image.open(files[FULL]) as full:
        width, height = full.size
    return {
        "tag": tag,
        "small": files[400].as_posix(),
        "medium": files[800].as_posix(),
        "full": files[FULL].as_posix(),
        "w": width,
        "h": height,
    }


def main():
    force = "--force" in sys.argv[1:]
    jobs, seen = [], {}
    for path in sorted(p for p in SRC.rglob("*") if p.suffix.lower() in EXTENSIONS):
        folder = path.parent.relative_to(SRC).as_posix()
        tag = "misc" if folder == "." else folder
        name = f"{slug(tag)}/{slug(path.stem)}"
        if name in seen:
            sys.exit(f"Noms trop proches : {seen[name]} et {path}. Renommez l'une des photos.")
        seen[name] = path
        jobs.append((path, tag, name, force))
    if not jobs:
        sys.exit(f"Aucune photo dans {SRC} : lancez le script depuis la racine du projet.")

    with ProcessPoolExecutor(max(1, min(8, (os.cpu_count() or 2) // 2))) as pool:
        photos = list(pool.map(process, jobs))

    # retire les WebP des photos supprimées de img/preview
    expected = {f for name in seen for f in outputs(name).values()}
    for file in OUT.rglob("*.webp"):
        if file not in expected:
            file.unlink()

    lines = ",\n".join("  " + json.dumps(p) for p in photos)
    Path("photos.js").write_text(f"window.photos = [\n{lines}\n];\n")
    print(f"{len(photos)} photos prêtes, photos.js mis à jour")


if __name__ == "__main__":
    main()
