-- AlterTable
ALTER TABLE "Adresse" ADD COLUMN     "nom" TEXT NOT NULL,
ADD COLUMN     "prenom" TEXT NOT NULL,
ADD COLUMN     "telephone" TEXT;

-- AlterTable
ALTER TABLE "Panier" ADD COLUMN     "codePromoId" TEXT;

-- AlterTable
ALTER TABLE "Commande" ALTER COLUMN "livraisonTelephone" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Panier" ADD CONSTRAINT "Panier_codePromoId_fkey" FOREIGN KEY ("codePromoId") REFERENCES "CodePromo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

