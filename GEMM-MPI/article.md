---
title: Produit de matrices distribué avec MPI
---

# Produit de matrices distribué avec MPI

## Introduction

Ce TP d'algorithmique parallèle consiste à implémenter
en C avec MPI un produit de matrices, aussi appelé GEMM (_General Matrix
Multiplication_), puis à mesurer ses performances sur le cluster PlaFRIM de l'INRIA.
La contrainte est que les matrices sont distribuées sur $p$ processus MPI, et aucun
processus ne stocke une matrice complète.

Le produit $C = AB$ de deux matrices carrées $m \times m$ s'écrit
classiquement avec trois boucles imbriquées :

$$C_{ij} \leftarrow C_{ij} + A_{ik} B_{kj} \quad \text{pour } i, j, k \in [\![1, m]\!]$$

L'idée de l'algorithme est de placer la boucle sur $k$ en premier. Les $m$
itérations sur $k$ restent séquentielles, mais pour un $k$ donné, tous les
$C_{ij}$ peuvent être incrémentés en même temps, chacun par le processus qui
le possède.

## Le programme

### Une grille de processus

On travaille avec un nombre carré de processus, $p = q^2$, rangés dans une
grille $q \times q$. Le processus de rang $r$ a pour coordonnées
$(i, j) = (r / q,\ r \bmod q)$ et possède le bloc $(i, j)$ des trois
matrices, de taille $\frac{m}{q} \times \frac{m}{q}$. Le nombre carré de
processus permet simplement d'associer un bloc à chaque processus.

À l'étape $k$, le calcul de $C_{ij}$ a besoin du bloc $A_{ik}$ (sur la même
ligne de la grille) et du bloc $B_{kj}$ (sur la même colonne). Exemple avec
une grille $3 \times 3$ où chaque processus possède un seul élément :

$$
C = \underbrace{\begin{pmatrix}
A_{00}B_{00} & A_{00}B_{01} & A_{00}B_{02}\\
A_{10}B_{00} & A_{10}B_{01} & A_{10}B_{02}\\
A_{20}B_{00} & A_{20}B_{01} & A_{20}B_{02}
\end{pmatrix}}_{k=0}
+ \underbrace{\begin{pmatrix}
A_{01}B_{10} & \cdots \\
\vdots & \ddots
\end{pmatrix}}_{k=1}
+ \underbrace{\begin{pmatrix}
A_{02}B_{20} & \cdots \\
\vdots & \ddots
\end{pmatrix}}_{k=2}
$$

Tous les processus d'une ligne ont besoin du même $A$ et tous ceux d'une
colonne du même $B$ : à chaque étape, on fait donc un broadcast sur chaque
ligne (racine : le processus de la colonne $k$) et un broadcast sur chaque
colonne (racine : le processus de la ligne $k$).

### Les communicateurs ligne et colonne

`MPI_Comm_split` regroupe les processus qui partagent une même couleur. En
prenant la ligne (resp. la colonne) comme couleur, on obtient un
communicateur par ligne et un par colonne. La clé choisie fait que le rang
dans le communicateur ligne vaut $j$, et dans le communicateur colonne $i$ :

```c
int q = (int)sqrt(worldsize);
int i = rank / q;
int j = rank % q;

MPI_Comm comm_ligne, comm_col;
MPI_Comm_split(MPI_COMM_WORLD, i, j, &comm_ligne);
MPI_Comm_split(MPI_COMM_WORLD, j, i, &comm_col);
```

### La boucle principale

Les blocs sont stockés dans des tableaux 1D pour être envoyés d'un seul
`MPI_Bcast`. Comme le broadcast écrase le tampon de réception, chaque
processus garde une copie de ses blocs d'origine (`a0`, `b0`), qu'il remet
dans `a` ou `b` quand c'est à lui d'être la racine :

```c
MPI_Barrier(MPI_COMM_WORLD);  // tous les processus partent ensemble
double debut = MPI_Wtime();

for (int k = 0; k < q; k++) {
    if (r1 == k) memcpy(a, a0, n_elt * sizeof(int));  // racine sur la ligne
    if (r2 == k) memcpy(b, b0, n_elt * sizeof(int));  // racine sur la colonne

    MPI_Bcast(b, n_elt, MPI_INT, k, comm_col);
    MPI_Bcast(a, n_elt, MPI_INT, k, comm_ligne);
    matrix_mult_seq(a, b, c, block_size);             // c += a * b sur les blocs
}
double duree = MPI_Wtime() - debut;
double duree_max;
MPI_Reduce(&duree, &duree_max, 1, MPI_DOUBLE, MPI_MAX, 0, MPI_COMM_WORLD);
```

Le produit local `matrix_mult_seq` est le triple produit naïf sur des blocs
de côté $m/q$. On a deux points d'attention pour le chronométrage :

- les processus n'arrivent pas en même temps au début de la boucle, d'où le
  `MPI_Barrier` ;
- le produit n'est terminé que quand le dernier processus a fini, d'où le
  `MPI_Reduce` avec `MPI_MAX`.

Le code complet : [gemm_value.c](gemm_value.c) (un élément par processus)
et [gemm_block.c](gemm_block.c) (un bloc par processus). Compilé avec
`-DPRINT_MATRIX`, le programme affiche les matrices pour qu'un script vérifie
le résultat ; sinon il n'affiche qu'une ligne `p m temps`.

## Protocole de mesure

Les programmes sont compilés en `-O0`. J'ai lancé plusieurs produits en même
temps en évitant qu'ils partagent un nœud (`SALLOC_EXCLUSIVE=exclusive`).
Chaque point a été mesuré 5 fois. Les graphes montrent :

- la médiane des 5 mesures ;
- une barre d'erreur min–max, plus parlante qu'un écart type sur 5 valeurs ;
- une courbe théorique en pointillés.

`run-mpi` n'attribue pas toujours les mêmes nœuds, et certains peuvent être
plus lents ou mal fonctionner, ce qui ajoute du bruit.

## Influence de la taille des matrices

On fixe $p = 64$, donc une grille $8 \times 8$, et on fait varier $m$ de 2048
à 8704 par pas de 512. Ces valeurs sont des multiples de 8, donc
divisibles par $\sqrt{p}$. Le coût du calcul est en $m^3$, donc la théorie
est $T(m) = T(2048) \left(\frac{m}{2048}\right)^3$.

![Temps selon la taille](1_temps_taille.png "Temps selon la taille (64 processus)")

Les mesures suivent bien la courbe en $m^3$, mais un surcoût apparaît à
partir de $m = 6144$. Pour le voir plus clairement, on trace le coût d'une
opération `c += a * b`. Il y en a $m^3$ au total, soit $m^3/p$ par
processus, d'où :

$$\text{coût par opération} = \frac{T \times p}{m^3}$$

![Coût par opération](5_cout_operation.png "Coût par opération (64 processus)")

En théorie ce coût est constant. En pratique, il passe d'environ 8,5 ns à
plus de 10 ns pour les grandes matrices. Mon hypothèse, que je n'ai pas
vérifiée par une mesure dédiée, est un effet de cache. `lscpu` indique
2,5 Mio de cache L3 par cœur. Avec 64 processus, un bloc fait $m/8$ de côté
en `int` de 4 octets : pour $m = 6144$, le bloc `b` occupe déjà environ
2,25 Mio. Or `matrix_mult_seq` parcourt `b[z*size + y]` colonne par
colonne, ce qui sollicite beaucoup le cache. On remarque aussi que les
tailles multiples de 1024 (4096, 5120, 6144, 8192) sont plus lentes que
leurs voisines. Les grandes puissances de 2 dans la taille des blocs sont
connues pour provoquer des conflits dans les caches associatifs.

## Influence du nombre de processus

On fixe $m = 2520$ et on fait varier $p$ parmi les carrés de 1 à 100. 2520
est le PPCM des entiers de 1 à 10, donc il est divisible par $\sqrt{p}$ pour
tous ces $p$. La théorie est $T(p) = T(1)/p$.

![Temps selon le nombre de processus](2_temps_processus.png "Temps selon le nombre de processus (m = 2520)")

Les mesures sont très proches de la théorie et peu dispersées : on passe de
127 s sur un processus à 1,1 s sur 100.

![Accélération](3_acceleration.png "Accélération (m = 2520)")

L'accélération $S(p) = \frac{T(1)}{T(p)}$ atteint environ 116 avec 100
processus, au-dessus de la droite idéale $S(p) = p$.

![Efficacité](4_efficacite.png "Efficacité (m = 2520)")

L'efficacité $E(p) = \frac{T(1)}{p\,T(p)}$ est proche de 100 % pour
$p = 4$ et $p = 9$, puis dépasse 100 % à partir de $p = 16$. Les mesures
sont peu dispersées et toutes au-dessus de 100 %, donc ce n'est pas du
bruit. C'est plutôt la référence $T(1)$ qui est pénalisée : un seul
processus manipule des blocs de $2520 \times 2520$ qui ne tiennent pas dans
le cache, alors qu'avec plus de processus les blocs sont plus petits. On
retrouve le même effet de cache que précédemment, et c'est la courbe idéale
qu'il faut remettre en cause plutôt que les mesures.

## Mesure supplémentaire : taille de bloc constante

Pour écarter cet effet de cache, j'ai fait grandir la matrice avec le nombre
de processus de sorte que chaque bloc reste de $420 \times 420$, soit
$m = 420\sqrt{p}$. Chaque processus réalise alors $\sqrt{p}$ produits de
blocs de taille fixe : la théorie est $T(p) = \sqrt{p}\ T(1)$.

![Temps à bloc constant](6_bloc_constant.png "Temps à bloc constant (420 × 420 par processus)")

Les mesures suivent la théorie de près, avec 5,09 s pour $p = 100$ contre
environ 4,7 s attendues. Cet écart regroupe probablement les communications,
les attentes dans `MPI_Bcast` et le partage de la mémoire d'un nœud entre
processus.

## Conclusion

L'algorithme passe bien à l'échelle : le temps suit la loi en $m^3/p$, avec
une efficacité qui reste proche ou au-dessus de 100 % jusqu'à 100 processus.
Les écarts à la théorie s'expliquent surtout par le cache, qui favorise les
petits blocs, plutôt que par les communications. Pour aller plus loin, il
faudrait améliorer le produit local : ordre des boucles `i-k-j` pour
parcourir `b` ligne par ligne, découpage en sous-blocs adaptés au cache, ou
appel à une bibliothèque BLAS.
