# LeMiel-sur-Quevillon
Site web transactionnel développé pour un organisme apicole à but non lucratif.

## Configuration de Stripe

Les paiements, l'abonnement « Amis du Rûcher » et le portail client utilisent Stripe en **mode test**. La procédure complète est dans **[docs/stripe.md](docs/stripe.md)**. En bref : créer `.env` à partir du modèle (`cp .env.example .env`, toutes les variables y sont commentées), y mettre `STRIPE_SECRET_KEY` (`sk_test_…`), puis :

```bash
npm run stripe:essai       # vérifie la clé (rien n'est créé)
npm run stripe:prix-amis   # prix de l'abonnement → STRIPE_PRICE_AMIS
npm run stripe:portail     # portail client → STRIPE_PORTAIL_CONFIG
npm run stripe:ecouter     # webhooks en local → STRIPE_WEBHOOK_SECRET (laisser ouvert)
```

Copier chaque ligne `NOM=valeur` affichée dans `.env` (jamais dans `.env.example`), puis redémarrer `npm run dev`.

Mise en production (compte Stripe officiel, Vercel) : **[docs/stripe-production.md](docs/stripe-production.md)**.
