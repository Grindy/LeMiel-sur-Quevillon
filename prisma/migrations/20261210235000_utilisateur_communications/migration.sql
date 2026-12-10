-- US-18 (#98) : un Ami du Rûcher peut refuser les communications sans annuler son abonnement
ALTER TABLE "Utilisateur" ADD COLUMN "recoitCommunications" BOOLEAN NOT NULL DEFAULT true;
