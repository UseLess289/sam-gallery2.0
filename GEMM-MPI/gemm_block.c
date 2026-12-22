#include <math.h>
#include <mpi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

int is_square(int n) {
    if (n < 0)
        return 0;
    int root = (int)sqrt((double)n);
    return root * root == n;
}

void print_matrix_elt(char name, int bi, int bj, int *v, int bs) {
#ifdef PRINT_MATRIX
    for (int x = 0; x < bs; x++) {
        for (int y = 0; y < bs; y++) {
            printf("%c[%d][%d] = %d\n", name, bi * bs + x, bj * bs + y,
                   v[x * bs + y]);
            fflush(stdout);
        }
    }
#endif
}

void matrix_mult_seq(int *a, int *b, int *c, int size) {
    for (int x = 0; x < size; x++) {
        for (int y = 0; y < size; y++) {
            for (int z = 0; z < size; z++) {
                c[x * size + y] += a[x * size + z] * b[z * size + y];
            }
        }
    }
}
int main(int argc, char *argv[]) {
    if (argc < 2) {
        fprintf(stderr, "Pass the size of the matrix\n");
        exit(1);
    }

    int m = atoi(argv[1]);

    int rank, worldsize;
    MPI_Init(&argc, &argv);

    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &worldsize);

    if (!is_square(worldsize)) {
        fprintf(stderr, "Worldsize should be a square number\n");
        exit(1);
    }

    int q = (int)sqrt(worldsize);
    if (!(m % q == 0)) {
        fprintf(stderr, "m must be divisble by q\n");
        exit(1);
    }

    int block_size = m / q;
    int n_elt = block_size * block_size;
    int block_row = rank / q;
    int block_col = rank % q;

    int i = rank / q;
    int j = rank % q;

    MPI_Comm comm_ligne, comm_col;
    MPI_Comm_split(MPI_COMM_WORLD, i, j, &comm_ligne);
    MPI_Comm_split(MPI_COMM_WORLD, j, i, &comm_col);
    srand(time(NULL) + rank);

    int *a = malloc(n_elt * sizeof(int));
    int *b = malloc(n_elt * sizeof(int));
    int *c = malloc(n_elt * sizeof(int));
    int *a0 = malloc(n_elt * sizeof(int));
    int *b0 = malloc(n_elt * sizeof(int));

    for (int k = 0; k < n_elt; k++) {
        a[k] = rand() % 101;
        b[k] = rand() % 101;
        c[k] = 0;
        a0[k] = a[k];
        b0[k] = b[k];
    }
    print_matrix_elt('A', block_row, block_col, a, block_size);
    print_matrix_elt('B', block_row, block_col, b, block_size);
    int r1, r2;
    MPI_Comm_rank(comm_ligne, &r1);
    MPI_Comm_rank(comm_col, &r2);

    MPI_Barrier(MPI_COMM_WORLD); // Attendre tous les processus avant le début
                                 // de la boucle
    double debut = MPI_Wtime();

    for (int k = 0; k < q; k++) {
        // la racine de chaque broadcast doit charger le bloc original dans le
        // buffer de reception :
        if (r1 == k)
            memcpy(a, a0, n_elt * sizeof(int));
        if (r2 == k)
            memcpy(b, b0, n_elt * sizeof(int));

        MPI_Bcast(b, n_elt, MPI_INT, k, comm_col);
        MPI_Bcast(a, n_elt, MPI_INT, k, comm_ligne);
        matrix_mult_seq(a, b, c, block_size);
    }
    double duree = MPI_Wtime() - debut;
    double duree_max;
    MPI_Reduce(&duree, &duree_max, 1, MPI_DOUBLE, MPI_MAX, 0, MPI_COMM_WORLD);

    print_matrix_elt('C', block_row, block_col, c, block_size);

    if (rank == 0)
        printf("%d %d %lf\n", worldsize, m, duree_max);

    free(a);
    free(b);
    free(c);
    free(a0);
    free(b0);
    MPI_Comm_free(&comm_col);
    MPI_Comm_free(&comm_ligne);
    MPI_Finalize();

    return EXIT_SUCCESS;
}
