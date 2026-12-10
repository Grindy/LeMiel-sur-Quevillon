-- Jeton du dernier panier d'invité fusionné dans ce panier (#120, revue #161) : deux requêtes qui
-- portent le même témoin (deux onglets rafraîchis après la connexion) ne fusionnent qu'une fois.
ALTER TABLE "Panier" ADD COLUMN "jetonInviteFusionne" TEXT;
