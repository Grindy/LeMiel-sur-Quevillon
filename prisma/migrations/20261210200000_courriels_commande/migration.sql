-- AlterTable
ALTER TABLE "Commande" ADD COLUMN     "livraisonEnvoyeeLe" TIMESTAMP(3),
ADD COLUMN     "recuEnvoyeLe" TIMESTAMP(3);


-- Commandes déjà payées avant cette migration : leurs courriels sont considérés comme envoyés
-- (sinon toutes apparaîtraient dans « Courriels non envoyés » de /admin).
UPDATE "Commande" SET "recuEnvoyeLe" = "payeeLe", "livraisonEnvoyeeLe" = "payeeLe" WHERE "statut" = 'PAYEE';
