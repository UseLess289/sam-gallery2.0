# sam-gallery2.0
A simple website showing my best pictures and other


Quelques outils pratiques que j'ai développés : 
- le script `photos.py` prépare les photos : on dépose les originaux dans `img/preview/<tag>/` (le nom du sous-dossier donne le tag), puis on lance `python3 photos.py` depuis la racine. Il génère les versions WebP (400, 800 et 2048 px) dans `img/web/` et met à jour `photos.js`, sans jamais modifier les originaux. Prérequis : Pillow (`pip install pillow`)
- `exif.toml` contient les réglages affichés sous chaque photo. `photos.py` y ajoute un bloc par nouvelle photo, prérempli avec l'EXIF de l'original, et ne réécrit jamais les blocs existants : on peut donc tout corriger ou compléter à la main (un champ vide n'est pas affiché, `note` est un texte libre), puis relancer `python3 photos.py`
- **après toute modification d'un fichier CSS ou JS, ou la génération d'un article**, lancer `python3 photos.py --versions` : le script change le `?v=...` des liens pour que les visiteurs ne gardent pas l'ancienne version en cache (`python3 photos.py` le fait aussi)

## Écrire un article (Markdown → HTML)

Les articles (CORDIC, EPHEMERIDES, ...) sont historiquement des exports Jupyter
retouchés à la main. Pour les nouveaux articles (ex: FocusBracket), on écrit
du Markdown et une seule commande génère le HTML stylé (dark-theme.css, lien
retour galerie, MathJax, coloration C++) :

```bash
pandoc article.md -o article.html --template ../pandoc-template.html --mathjax
```

Prérequis : pandoc installé (`pip install --user pypandoc-binary`, binaire
symlinké dans `~/.local/bin/pandoc`).

Syntaxe Markdown (texte, images, code C++, maths) et workflow complet :
voir [aide-memoire-articles.md](aide-memoire-articles.md).
