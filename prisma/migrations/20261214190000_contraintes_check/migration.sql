-- Contraintes CHECK (#170) : dernier filet de la base si une erreur du code laissait passer une valeur
-- impossible. Prisma ne sait pas les décrire dans schema.prisma : elles n'existent que dans cette migration.

-- Stock jamais négatif (RM-01) et prix jamais négatif
ALTER TABLE "Produit"
  ADD CONSTRAINT "Produit_quantiteDisponible_check" CHECK ("quantiteDisponible" >= 0),
  ADD CONSTRAINT "Produit_prixEnCents_check" CHECK ("prixEnCents" >= 0);

-- Une ligne de panier ou de commande contient au moins un exemplaire
ALTER TABLE "ProduitPanier"
  ADD CONSTRAINT "ProduitPanier_quantite_check" CHECK ("quantite" >= 1);

ALTER TABLE "LigneCommande"
  ADD CONSTRAINT "LigneCommande_quantite_check" CHECK ("quantite" >= 1),
  ADD CONSTRAINT "LigneCommande_montants_check" CHECK (
    "prixUnitaireEnCents" >= 0 AND "rabaisEnCents" >= 0 AND "tpsEnCents" >= 0 AND "tvqEnCents" >= 0
  );

-- Montants d'une commande jamais négatifs
ALTER TABLE "Commande"
  ADD CONSTRAINT "Commande_montants_check" CHECK (
    "sousTotalEnCents" >= 0 AND "rabaisEnCents" >= 0 AND "tpsEnCents" >= 0 AND "tvqEnCents" >= 0
    AND "totalEnCents" >= 0
  );

-- Rabais de 1 à 100 %
ALTER TABLE "CodePromo"
  ADD CONSTRAINT "CodePromo_pourcentage_check" CHECK ("pourcentage" BETWEEN 1 AND 100);
