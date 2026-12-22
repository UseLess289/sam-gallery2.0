# sam-gallery2.0
A simple website showing my best pictures and other


Quelques outils pratiques que j'ai développés : 
- le script `photos.py` prépare les photos : on dépose les originaux dans `img/preview/<tag>/` (le nom du sous-dossier donne le tag), puis on lance `python3 photos.py` depuis la racine. Il génère les versions WebP (400, 800 et 2048 px) dans `img/web/` et met à jour `photos.js`, sans jamais modifier les originaux. Prérequis : Pillow (`pip install pillow`)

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
