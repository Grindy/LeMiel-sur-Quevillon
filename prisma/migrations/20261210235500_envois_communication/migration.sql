-- US-18 (#168) : communication déjà reçue par chaque Ami (un même contenu n'est envoyé qu'une fois)
-- CreateTable
CREATE TABLE "EnvoiCommunication" (
    "id" TEXT NOT NULL,
    "empreinte" TEXT NOT NULL,
    "utilisateurId" TEXT NOT NULL,
    "envoyeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnvoiCommunication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EnvoiCommunication_empreinte_utilisateurId_key" ON "EnvoiCommunication"("empreinte", "utilisateurId");

-- AddForeignKey
ALTER TABLE "EnvoiCommunication" ADD CONSTRAINT "EnvoiCommunication_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

