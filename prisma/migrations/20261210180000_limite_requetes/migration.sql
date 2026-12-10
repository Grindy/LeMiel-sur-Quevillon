-- CreateTable
CREATE TABLE "LimiteRequete" (
    "cle" TEXT NOT NULL,
    "fenetre" TIMESTAMP(3) NOT NULL,
    "compte" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "LimiteRequete_pkey" PRIMARY KEY ("cle","fenetre")
);

