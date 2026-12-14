# LeMiel-sur-Quevillon
Site web transactionnel développé pour un organisme apicole à but non lucratif.

## Configuration de Stripe

Les paiements, l'abonnement « Amis du Rûcher » et le portail client utilisent Stripe en **mode test**. La procédure complète est dans **[docs/stripe.md](docs/stripe.md)**. En bref : créer `.env` à partir du modèle (`cp .env.example .env`, toutes les variables y sont commentées), y mettre `STRIPE_SECRET_KEY` (`sk_test_…`), puis :

```bash
npm run stripe:essai       # vérifie la clé (rien n'est créé)
npm run stripe:taxes       # taxes de l'abonnement → STRIPE_TAXE_TPS et STRIPE_TAXE_TVQ
npm run stripe:portail     # portail client → STRIPE_PORTAIL_CONFIG
npm run stripe:ecouter     # webhooks en local → STRIPE_WEBHOOK_SECRET (laisser ouvert)
```

Copier chaque ligne `NOM=valeur` affichée dans `.env` (jamais dans `.env.example`), puis redémarrer `npm run dev`.

Aucun identifiant de prix (`price_…`) n'est à configurer : les montants viennent de la base (commande ou table `PlanAbonnement`) et sont envoyés à Stripe avec `price_data`. Dans Stripe, les métadonnées d'un paiement contiennent `orderId`, l'identifiant de la commande (`commandeId`, lu par le code, a la même valeur). Un abonnement n'a pas de commande : il est relié au client par `utilisateurId`.

Mise en production (compte Stripe officiel, Vercel) : **[docs/stripe-production.md](docs/stripe-production.md)**.

## Essai de concurrence (aucune survente)

`scripts/essai-concurrence.ts` lance 25 achats simultanés d'un produit qui n'a que 5 exemplaires. Chaque achat réserve le stock avec la même fonction que « Payer ma commande » (`reserverProduit`) : la condition `quantiteDisponible >= quantité` est dans l'instruction `UPDATE`. Les produits d'essai sont supprimés à la fin.

```bash
npm run essai:concurrence
# ou : npx tsx --conditions=react-server scripts/essai-concurrence.ts
```

Sortie du 14 décembre 2026 (sans les lignes `prisma:query`, qui sont le journal SQL) :

```
OK    Dernier exemplaire, 2 clients simultanés : un seul achat (1 réussi(s), stock 0, EPUISE)
Tentatives simultanées : 25 | stock de départ : 5 | ventes réussies : 5 | refusées : 20 | stock final : 0
OK    5 exemplaires, 25 clients simultanés : 5 achats, aucune survente (5 réussi(s), stock 0)
OK    Un produit manque : rien n'est réservé (transaction annulée) (achat refusé, stock de l'autre produit 5)
4 produit(s) d'essai supprimé(s).
Tous les essais de concurrence ont réussi.
```
