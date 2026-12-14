# Diagramme de classes — LeMiel-sur-Quévillon

Version 1.1. Tous les montants sont en cents (`Int`). Le schéma Prisma correspondant est dans `prisma/schema.prisma` ; les attributs, relations et choix de modélisation sont décrits à la section 9 du cahier des charges.

Légende : `*--` composition (la partie disparaît avec le tout), `-->` association. Les champs suivis de `?` sont optionnels.

```mermaid
classDiagram
  direction LR

  class Utilisateur {
    -String id
    -String? clerkId
    -String prenom
    -String nom
    -String courriel
    -String? telephone
    -Role role
    -String? stripeCustomerId
    -DateTime? anonymiseLe
    -Boolean recoitCommunications
    -DateTime creeLe
    -DateTime modifieLe
    +anonymiser() void
    +estAmiDuRucher() Boolean
  }

  class Adresse {
    -String id
    -String utilisateurId
    -String prenom
    -String nom
    -String? telephone
    -String ligne1
    -String? ligne2
    -String ville
    -String province
    -String codePostal
    -Boolean parDefaut
    -DateTime creeLe
    +estLivrable() Boolean
  }

  class Panier {
    -String id
    -String utilisateurId
    -String? codePromoId
    -String? jetonInviteFusionne
    -DateTime creeLe
    -DateTime modifieLe
    +prixTotalEnCents() Int
    +ajouterAuPanier(produit: Produit, quantite: Int) ProduitPanier
    +retirerDuPanier(produitId: String) void
    +modifierQuantite(produit: Produit, quantite: Int) ProduitPanier
    +vider() void
  }

  class ProduitPanier {
    -String panierId
    -String produitId
    -Int quantite
    -DateTime ajouteLe
  }

  class Produit {
    -String id
    -String nom
    -String description
    -String format
    -Int prixEnCents
    -Int quantiteDisponible
    -Saison saison
    -Int annee
    -String? imageUrl
    -StatutTaxe statutTaxe
    -StatutProduit statut
    -DateTime? epuiseLe
    -DateTime creeLe
    -DateTime modifieLe
    +estDisponible(quantite: Int) Boolean
    +deduireStock(quantite: Int) void
    +remettreStock(quantite: Int) void
    +publier() void
  }

  class Commande {
    -String id
    -Int numero
    -String utilisateurId
    -String? adresseId
    -String? codePromoId
    -StatutCommande statut
    -String livraisonNom
    -String? livraisonTelephone
    -String livraisonLigne1
    -String? livraisonLigne2
    -String livraisonVille
    -String livraisonCodePostal
    -Int sousTotalEnCents
    -Int rabaisEnCents
    -Int tpsEnCents
    -Int tvqEnCents
    -Int totalEnCents
    -String? stripeCheckoutSessionId
    -String? stripePaymentIntentId
    -DateTime expireLe
    -DateTime? payeeLe
    -DateTime creeLe
    -DateTime? recuEnvoyeLe
    -DateTime? livraisonEnvoyeeLe
    +calculerTotaux() void
    +marquerPayee() void
    +annuler() void
  }

  class LigneCommande {
    -String id
    -String commandeId
    -String produitId
    -Int quantite
    -Int prixUnitaireEnCents
    -String nomProduit
    -String formatProduit
    -Saison saison
    -Int annee
    -StatutTaxe statutTaxe
    -Int rabaisEnCents
    -Int tpsEnCents
    -Int tvqEnCents
    +sousTotalEnCents() Int
  }

  class CodePromo {
    -String id
    -String code
    -Int pourcentage
    -DateTime expireLe
    -Int? utilisationsMax
    -Int utilisations
    -Boolean reserveAmis
    -Boolean actif
    -DateTime creeLe
    +estValide(utilisateur: Utilisateur) Boolean
    +rabaisEnCents(montantEnCents: Int) Int
  }

  class Abonnement {
    -String id
    -String utilisateurId
    -String stripeSubscriptionId
    -String stripePriceId
    -StatutAbonnement statut
    -DateTime finPeriodeCourante
    -Boolean annuleFinPeriode
    -DateTime? graceJusquA
    -DateTime creeLe
    -DateTime modifieLe
    +donneAcces() Boolean
  }

  class PlanAbonnement {
    -String id
    -String cle
    -String nom
    -String description
    -int prixEnCents
    -String[] avantages
    -Boolean actif
    -DateTime creeLe
    -DateTime modifieLe
  }

  class EnvoiCommunication {
    -String id
    -String empreinte
    -DateTime envoyeLe
  }

  class PaiementAbonnement {
    -String id
    -String stripeInvoiceId
    -String stripeSubscriptionId
    -int montantEnCents
    -DateTime payeLe
    -DateTime creeLe
  }

  class EvenementWebhook {
    -String id
    -String type
    -DateTime recuLe
  }

  class LimiteRequete {
    -String cle
    -DateTime fenetre
    -int compte
  }

  class Role {
    <<enumeration>>
    CLIENT
    ADMINISTRATEUR
  }

  class StatutProduit {
    <<enumeration>>
    BROUILLON
    EN_STOCK
    EPUISE
  }

  class StatutTaxe {
    <<enumeration>>
    TAXABLE
    NON_TAXABLE
  }

  class Saison {
    <<enumeration>>
    PRINTEMPS
    ETE
    AUTOMNE
    HIVER
  }

  class StatutCommande {
    <<enumeration>>
    EN_ATTENTE
    PAYEE
    ANNULEE
    REMBOURSEE
  }

  class StatutAbonnement {
    <<enumeration>>
    ACTIF
    EN_RETARD
    IMPAYE
    ANNULE
    INCOMPLET
  }

  Utilisateur "1" *-- "0..*" Adresse : 1 — 0..*
  Utilisateur "1" *-- "0..1" Panier : 1 — 0..1
  Panier "1" *-- "0..*" ProduitPanier : 1 — 0..*
  Produit "1" <-- "0..*" ProduitPanier : 1 — 0..*
  Utilisateur "1" <-- "0..*" Commande : 1 — 0..*
  Adresse "0..1" <-- "0..*" Commande : 0..1 — 0..*
  Commande "1" *-- "1..*" LigneCommande : 1 — 1..*
  Produit "1" <-- "0..*" LigneCommande : 1 — 0..*
  Utilisateur "1" -- "0..1" Abonnement : 1 — 0..1
  Utilisateur "1" *-- "0..*" EnvoiCommunication : 1 — 0..*
  CodePromo "0..1" <-- "0..*" Commande : 0..1 — 0..*
  CodePromo "0..1" <-- "0..*" Panier : 0..1 — 0..*
```

`EnvoiCommunication` note chaque communication aux Amis du Rûcher reçue (US-18, #168) : une ligne par Ami et par contenu (`empreinte` du sujet, du message et du code promo, unique avec l'utilisateur). Un même contenu n'est envoyé qu'une fois à chaque Ami, même si l'envoi est recommencé après une erreur.

Contraintes CHECK de la base (migration `20261214190000_contraintes_check`) : `quantiteDisponible`, prix et montants ≥ 0, `quantite` ≥ 1, `pourcentage` de 1 à 100. `PlanAbonnement.prixEnCents` > 0 (migration `20261214230000_plan_abonnement`).

`PlanAbonnement` n'a pas de relation : c'est le plan offert sur `/amis-du-rucher` (prix et avantages, #181). Un abonné garde le prix de son abonnement Stripe si celui du plan change.

`PaiementAbonnement` n'a pas de relation : c'est le registre des paiements d'abonnement reçus par le webhook `invoice.paid` (une ligne par facture Stripe), comptés dans les ventes de l'année du seuil de taxes (RM-17, #111), même après la suppression du compte.

`EvenementWebhook` n'a pas de relation : c'est un registre des événements Stripe déjà traités (RM-14).

`LimiteRequete` n'a pas de relation non plus : c'est un compteur des requêtes sensibles par action, utilisateur et minute (ENF-04). Sa clé `cle` (« action:utilisateurId ») et `fenetre` (début de la minute) forment la clé primaire.
