# Aide-mémoire — Écrire un article (Markdown → HTML)

Ce fichier documente la rédaction des articles de la galerie : syntaxe Markdown
pour le texte, les images, le code C++ et les maths, puis la commande Pandoc
qui génère le HTML stylé.

## Workflow d'un nouvel article

1. Créer un dossier à la racine du repo (profondeur 1, comme `CORDIC/`, `SVD/`) :

   ```bash
   mkdir FocusBracket/
   ```

2. Écrire l'article dans `FocusBracket/article.md`. Le titre de la page se
   déclare en YAML tout en haut du fichier :

   ```yaml
   ---
   title: FocusBracket — empilement pour focus stacking
   ---
   ```

3. Déposer les images de l'article dans le même dossier. Si elles sont
   volumineuses (> 500 Ko), les convertir d'abord en WebP, par exemple :
   `cwebp -q 82 -resize 1920 0 photo.jpg -o photo.webp`.
4. Générer le HTML depuis le dossier de l'article :

   ```bash
   cd FocusBracket/
   pandoc article.md -o article.html --template ../pandoc-template.html --mathjax
   ```

5. Ajouter le lien dans la section `#subtitle` de `index.html` :

   ```html
   <a href="FocusBracket/article.html"
     ><h2>FocusBracket — empilement pour focus stacking</h2></a
   >
   ```

6. Commiter le `.md` **et** le `.html` (le site est statique, le HTML
   généré fait partie du dépôt, comme les pages Jupyter existantes).

## Syntaxe Markdown

### Titres et texte

```markdown
# Titre de niveau 1 (un seul par article, en haut)

## Section

### Sous-section

Texte normal. **gras**, _italique_, `code inline`,
[un lien](https://example.com).
```

### Images

Les images vivent dans le dossier de l'article et sont référencées en chemin
relatif. La légende (texte entre guillemets) devient l'attribut `title` :

```markdown
![Texte alternatif de l'image](montage.jpg "Légende au survol")
```

Pour centrer ou redimensionner, on reste simple : le CSS du site impose déjà
`img { max-width: 100% }`. Si un contrôle fin est nécessaire, insérer du HTML
directement (Pandoc laisse passer le HTML brut) :

```html
<img
  src="schema.png"
  alt="Schéma du montage"
  style="width: 60%; display: block; margin: 0 auto;"
/>
```

### Code C++

Blocs de code avec coloration syntaxique (langage déclaré après les
backticks) :

````markdown
```cpp
#include <Arduino.h>

constexpr int kPinLed = 13;  // commentaire

void setup() {
    pinMode(kPinLed, OUTPUT);
}
```
````

Autres langages utiles : `c`, `python`, `bash`, `json`, `make` (Makefile).

Code inline dans une phrase : `` `digitalWrite(kPinLed, HIGH);` ``

Pas de sortie d'exécution à montrer : on insère les résultats (logs, mesures)
comme blocs ` ``` ` simples sans langage, ou en images.

### Maths

Mêmes délimiteurs que les articles Jupyter existants (rendu par MathJax) :

```markdown
Inline dans une phrase : $f = \frac{1}{2\pi R C}$

En display, centré sur sa propre ligne :
$$V_{out} = V_{in} \left( 1 - e^{-t / RC} \right)$$
```

### Listes, tableaux, citations

```markdown
- élément de liste
- autre élément
  - sous-élément (2 espaces d'indentation)

1. liste numérotée
2. deuxième point

| Colonne A | Colonne B |
| --------- | --------- |
| 3.3 V     | ESP32     |
| 5 V       | Arduino   |

> Une citation, par exemple une note de datasheet.
```

## Structure recommandée d'un article

````markdown
---
title: FocusBracket — empilement pour focus stacking
---

# FocusBracket

Introduction : le problème, la solution, le matériel.

## Le montage

![Montage complet](montage.jpg "Montage complet")

## Le code

```cpp
...
```

## Résultats et mesures

## Conclusion
````

## Commande Pandoc de référence

```bash
pandoc article.md -o article.html --template ../pandoc-template.html --mathjax
```

L'option `--mathjax` est importante : sans elle, pandoc convertit lui-même
les maths simples en HTML (typographie incohérente) et laisse le reste en
TeX brut. Avec elle, toutes les maths sortent en TeX (`\(...\)` et
`\[...\]`) et sont mises en forme par le MathJax 2.7.7 déjà intégré au
template (même rendu que les articles Jupyter existants). Le template ne
charge MathJax que si l'article contient des maths.

Options utiles (facultatives) :

- `--toc` : génère une table des matières en haut de l'article
  (requiert `## sections`)
- `--metadata title="..."` : titre en ligne de commande si pas de YAML
- `--from markdown+raw_html` : comportement par défaut étendu, autorise
  explicitement le HTML brut dans le `.md`

## Notes

- Le template (`pandoc-template.html`) suppose que l'article est à la
  profondeur 1 : les chemins `../dark-theme.css` et `../index.html` y sont
  relatifs au dossier de l'article.
- Le HTML généré ne doit **pas** être retouché à la main : le style
  (`dark-theme.css`), le lien retour galerie et MathJax sont déjà intégrés
  par le template.
