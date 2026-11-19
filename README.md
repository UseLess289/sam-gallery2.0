# sam-gallery2.0
A simple website showing my best pictures and other


Quelques outils pratiques que j'ai développés : 
- le script auto_json.py permet de générer en local un fichier json avec les chemins des photos triées par tags. On crée les tags selon les noms des sous-dossier. Cela permet de pouvoir ajouter des photos quasi automatiquement en évitant du backend
- le script compresser.py compresse les images volumineuses pour qu'elles puissent toutes passer dans le déploiment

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
