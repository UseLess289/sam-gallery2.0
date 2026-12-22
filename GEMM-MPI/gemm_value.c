#include <stdlib.h>
#include <stdio.h>
#include <mpi.h>
#include <math.h>
#include <time.h>

int is_square(int n) {
    if (n < 0) return 0;
    int root = (int)sqrt((double)n);
    return root * root == n;
}

void print_matrix_elt(char name, int i, int j, int v) {
    #ifdef PRINT_MATRIX
    printf("%c[%d][%d] = %d\n", name, i, j, v);
    fflush(stdout);
    #endif
}

int main(int argc, char* argv[])
{
    if (argc < 2) { fprintf(stderr, "Pass the size of the matrix\n");
                    exit(1);
    }

    int n = atoi(argv[1]);

    int rank, worldsize;
    MPI_Init(&argc, &argv);

    MPI_Comm_rank(MPI_COMM_WORLD, &rank);
    MPI_Comm_size(MPI_COMM_WORLD, &worldsize);


    int q = (int) sqrt(worldsize);
    if (n != q) {
        fprintf(stderr, "n must be sqrt(worldsie)\n");
        exit(1);
    }

    if (!is_square(worldsize)   ) {
        fprintf(stderr, "Worldsize should be a square number\n");
        exit(1);
    }

    int i = rank / q;
    int j = rank % q; 

    MPI_Comm comm_ligne, comm_col;
    MPI_Comm_split(MPI_COMM_WORLD, i, j, &comm_ligne);
    MPI_Comm_split(MPI_COMM_WORLD, j, i, &comm_col);

    srand(time(NULL) + rank);
    int a, b, c, a0, b0;
    a = rand() % 101;
    b = rand() % 101;
    c = 0;
    a0 = a; b0 = b;

    print_matrix_elt('A', i, j, a);
    print_matrix_elt('B', i, j, b);
    /*
    * ici c'est le proc de rang k qui est à l'origine de bcast :
    * processus de la colonne k dans la ligne i et
    * processus de la ligne k et colonne j
    *
    * Obligés d'utiliser d'autres valeurs de a et b car elles sont écrasées lord du bcast.
    * ak et bk sont écrasés par le bcast et sur la racine, a0 contient bien A[i][k] (resp pour b)
    */
    for (int k = 0; k < n; k++) {
        int ak = a0;
        int bk = b0;

        MPI_Bcast(&bk, 1, MPI_INT, k, comm_col);     // envoyer B[k][j] aux proc du commutatuer colonne
        MPI_Bcast(&ak, 1, MPI_INT, k, comm_ligne);   //envoyer A[i][k] aux proc du commutateur ligne
        c += ak*bk;
    }
    print_matrix_elt('C', i, j, c);

    MPI_Comm_free(&comm_col);
    MPI_Comm_free(&comm_ligne);
    MPI_Finalize();

    return EXIT_SUCCESS;
}
