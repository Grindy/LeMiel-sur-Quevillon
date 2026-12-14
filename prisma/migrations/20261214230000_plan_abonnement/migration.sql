-- Plans d'abonnement (#181) : prix et avantages lus dans la base au lieu d'être écrits dans le code.
CREATE TABLE "PlanAbonnement" (
    "id" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "prixEnCents" INTEGER NOT NULL,
    "avantages" TEXT[],
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanAbonnement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PlanAbonnement_cle_key" ON "PlanAbonnement"("cle");

-- Comme 20261214190000_contraintes_check : Prisma ne peut pas décrire cette contrainte dans le schéma
ALTER TABLE "PlanAbonnement"
  ADD CONSTRAINT "PlanAbonnement_prixEnCents_check" CHECK ("prixEnCents" > 0);

-- Plan actuel (mêmes valeurs que prisma/seed.ts) : une base déjà remplie n'est pas semée de nouveau,
-- et le seed vide toutes les tables. Sans cette ligne, l'abonnement y serait indisponible.
INSERT INTO "PlanAbonnement" ("id", "cle", "nom", "description", "prixEnCents", "avantages", "modifieLe")
VALUES (
  'plan_amis_du_rucher',
  'amis-du-rucher',
  'Amis du Rûcher',
  'Soutenez l''implantation de l''apiculture dans le Nord-du-Québec.',
  300,
  ARRAY[
    'Nouvelles exclusives du rûcher par courriel',
    'Offres promotionnelles et codes de rabais réservés aux Amis',
    'Possibilité de visiter le rûcher',
    'Avis des prochaines arrivées de produits',
    'Participation aux tirages'
  ],
  CURRENT_TIMESTAMP
);
