"""Prépare les photos du site. À relancer après tout ajout dans img/preview.

- lit les originaux de img/preview (jamais modifiés) ; le sous-dossier donne le tag
- génère des WebP dans img/web/{400,800,2048}, orientation EXIF appliquée
- ajoute à exif.toml un bloc par nouvelle photo, prérempli avec son EXIF ; les blocs
  existants ne sont jamais réécrits, on peut donc les corriger à la main
- écrit photos.js avec les chemins, les dimensions et les réglages de exif.toml
- met à jour les « ?v=... » des CSS et JS dans les pages, pour éviter les vieux caches

Usage : python3 photos.py [--force]      (nécessite Pillow)
        python3 photos.py --versions     (seulement les « ?v=... », après une
                                          modification de CSS ou de JS)
"""
import hashlib
import io
import json
import os
import re
import sys
import tomllib
import unicodedata
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

try:
    from PIL import Image, ImageCms, ImageOps
except ImportError:  # inutile pour --versions
    Image = None

SRC = Path("img/preview")
OUT = Path("img/web")
EXIF = Path("exif.toml")
EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
THUMBS = (400, 800)  # largeur des vignettes
FULL = 2048          # plus grand côté, pour la visionneuse


EXIF_FIELDS = ("appareil", "objectif", "focale", "ouverture", "pose", "iso", "date", "note")
EXIF_HEADER = """\
# Réglages affichés sous les photos. Un bloc par photo, à compléter à la main :
# un champ vide n'est pas affiché, « note » est un texte libre
# (ex. note = "120 × 60 s, monture suivie").
# Relancer ensuite : python3 photos.py
"""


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


def camera_settings(path):
    """Réglages lus dans l'original. La position GPS n'est volontairement pas lue."""
    with Image.open(path) as img:
        base = img.getexif()
        shot = base.get_ifd(0x8769)
    text = lambda value: str(value or "").replace("\0", "").strip()
    fields = dict.fromkeys(EXIF_FIELDS, "")
    fields["appareil"] = text(base.get(0x0110))
    fields["objectif"] = text(shot.get(0xA434))
    if focal := shot.get(0x920A):
        fields["focale"] = f"{float(focal):g} mm"
    if aperture := shot.get(0x829D):
        fields["ouverture"] = f"f/{float(aperture):g}"
    if exposure := float(shot.get(0x829A) or 0):
        fields["pose"] = f"1/{round(1 / exposure)} s" if exposure < 0.3 else f"{exposure:g} s"
    iso = shot.get(0x8827)
    fields["iso"] = text(iso[0] if isinstance(iso, tuple) else iso)
    if day := re.match(r"(\d{4}):(\d\d):(\d\d)", text(shot.get(0x9003))):
        fields["date"] = "/".join(reversed(day.groups()))
    return fields


def read_settings():
    if not EXIF.exists():
        return {}
    try:
        settings = tomllib.loads(EXIF.read_text(encoding="utf-8"))
    except tomllib.TOMLDecodeError as error:
        sys.exit(f"{EXIF} est mal écrit, rien n'a été modifié : {error}")
    for key, fields in settings.items():
        if not isinstance(fields, dict):
            sys.exit(f"{EXIF} : « {key} » est placé hors d'un bloc de photo, rien n'a été modifié.")
        for field in fields.keys() - set(EXIF_FIELDS):
            print(f"Attention, champ inconnu ignoré dans {EXIF} : {field} ({key})")
    return settings


def add_missing_settings(settings, photos):
    """Ajoute à la fin de exif.toml les photos absentes, sans toucher au reste."""
    blocks = []
    for key, path in photos.items():
        if key not in settings:
            settings[key] = camera_settings(path)
            quote = lambda value: json.dumps(value, ensure_ascii=False)
            blocks.append(f"\n[{quote(key)}]\n" + "".join(
                f"{field} = {quote(value)}\n" for field, value in settings[key].items()))
    if blocks:
        start = "" if EXIF.exists() else EXIF_HEADER
        with EXIF.open("a", encoding="utf-8") as file:
            file.write(start + "".join(blocks))
        print(f"{len(blocks)} photos ajoutées dans {EXIF}")
    for key in settings.keys() - photos.keys():
        print(f"Attention, photo introuvable citée dans {EXIF} : {key}")


def settings_line(fields):
    values = {field: str(fields.get(field, "")).strip() for field in EXIF_FIELDS}
    if values["iso"] and not values["iso"].lower().startswith("iso"):
        values["iso"] = "ISO " + values["iso"]
    return " · ".join(value for value in values.values() if value)


def update_versions():
    """Ajoute l'empreinte du fichier à l'adresse des CSS et JS locaux."""
    link = re.compile(r"""((?:href=|src=|url\()["']?)([^"'\s>)?:]+\.(?:css|js))(?:\?v=\w+)?(?=["'\s>)])""")
    for page in [*Path().glob("*.html"), *Path().glob("*/*.html")]:
        # le modèle Pandoc est à la racine, mais ses liens partent d'un dossier d'article
        folder = Path("article") if page.name == "pandoc-template.html" else page.parent

        def stamp(match):
            target = Path(os.path.normpath(folder / match[2]))
            if not target.is_file():
                return match[0]
            digest = hashlib.sha256(target.read_bytes()).hexdigest()[:8]
            return f"{match[1]}{match[2]}?v={digest}"

        before = page.read_bytes().decode("utf-8")
        after = link.sub(stamp, before)
        if after != before:
            page.write_bytes(after.encode("utf-8"))
            print(f"Versions mises à jour : {page}")


def main():
    if "--versions" in sys.argv[1:]:
        return update_versions()
    if Image is None:
        sys.exit("Pillow est nécessaire : pip install pillow")
    settings = read_settings()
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

    originals = {path.relative_to(SRC).as_posix(): path for path, *_ in jobs}
    add_missing_settings(settings, originals)
    for photo, key in zip(photos, originals):
        if line := settings_line(settings[key]):
            photo["exif"] = line

    # retire les WebP des photos supprimées de img/preview
    expected = {f for name in seen for f in outputs(name).values()}
    for file in OUT.rglob("*.webp"):
        if file not in expected:
            file.unlink()

    lines = ",\n".join("  " + json.dumps(p, ensure_ascii=False) for p in photos)
    Path("photos.js").write_text(f"window.photos = [\n{lines}\n];\n", encoding="utf-8")
    update_versions()
    print(f"{len(photos)} photos prêtes, photos.js mis à jour")


if __name__ == "__main__":
    main()
