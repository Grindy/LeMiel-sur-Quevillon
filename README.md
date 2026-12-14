# LeMiel-sur-Quevillon
Site web transactionnel développé pour un organisme apicole à but non lucratif.

Site de **LeMiel-sur-Quévillon**, organisme apicole de Lebel-sur-Quévillon : catalogue de miel, panier, paiement par Stripe Checkout, livraison locale par un bénévole, abonnement mensuel « Amis du Rûcher » et espace d'administration. Projet scolaire (Maisonneuve, Web transactionnel, A26). Cahier des charges : [docs/cahier-des-charges.md](docs/cahier-des-charges.md); modèle de données : [docs/classes.md](docs/classes.md).

**Stack :** Next.js 16 (App Router, React 19), TypeScript, Prisma 7 + PostgreSQL, Clerk (comptes), Stripe (paiements et abonnement, mode test), Resend (courriels), Zod (validation), Vitest (tests).

## Installation

De `git clone` à `npm run dev`, sur une base de données **vide**. Prérequis : Node.js 20.19+, 22.12+ ou 24+ (exigé par Prisma 7), la [Stripe CLI](https://docs.stripe.com/stripe-cli) et une base PostgreSQL (ex. un projet gratuit [Neon](https://neon.tech), ou PostgreSQL local).

```bash
git clone https://github.com/Grindy/LeMiel-sur-Quevillon.git
cd LeMiel-sur-Quevillon
npm install
npx prisma generate
cp .env.example .env
```

Remplir ensuite `.env` (le modèle `.env.example` décrit chaque variable). **Le serveur refuse de démarrer** si une de ces variables manque ou est invalide (`src/lib/validation/env.ts`) :

| Variable | Où la trouver |
|---|---|
| `DATABASE_URL` | Adresse de la base PostgreSQL. Neon : *Connect*, adresse du *pooler*, avec `?sslmode=require`. Ajouter aussi `DATABASE_URL_UNPOOLED` (adresse directe, sans *pooling*) pour les commandes `prisma`. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk, voir [Comptes Clerk](#comptes-clerk) ci-dessous. |
| `STRIPE_SECRET_KEY` | Stripe, mode test : *Developers → API keys*, clé `sk_test_…` (une clé `sk_live_` est refusée). |
| `STRIPE_WEBHOOK_SECRET` | Affiché par `npm run stripe:ecouter` (`whsec_…`), étape 3 ci-dessous. |

Puis, dans l'ordre :

```bash
# 1. Tables et données de démonstration (produits, clients, commandes, codes promo)
npx prisma migrate deploy
npx prisma db seed

# 2. Objets Stripe du compte de test : copier chaque ligne NOM=valeur affichée dans .env
#    (aucun prix à créer : les montants viennent de la base, envoyés à Stripe avec price_data)
npm run stripe:taxes         # STRIPE_TAXE_TPS et STRIPE_TAXE_TVQ (taxes de l'abonnement)
npm run stripe:portail       # STRIPE_PORTAIL_CONFIG (« Gérer mon abonnement »)

# 3. Webhooks en local, dans un 2e terminal laissé ouvert : copier STRIPE_WEBHOOK_SECRET dans .env
npm run stripe:ecouter

# 4. Site (dans un 3e terminal) : http://localhost:3000
npm run dev
```

Sans `RESEND_API_KEY`, les courriels (reçus, copie au livreur, communications) sont affichés dans la console de `npm run dev` au lieu d'être envoyés. Mettre quand même une adresse dans `COURRIEL_LIVRAISON` (le bénévole livreur; ex. `livreur@exemple.com`) : sans elle, la copie au livreur n'est pas produite et la commande apparaît dans « Courriels non envoyés » de `/admin`. Commandes utiles : `npm test` (tests unitaires), `npm run lint`, `npm run build`.

### Comptes Clerk

L'authentification passe par [Clerk](https://clerk.com) : aucun mot de passe n'est stocké par le site. Deux possibilités :

- **Votre propre application Clerk** (recommandé), gratuite. Elle est créée en mode **développement**, ce qui permet les adresses de test ci-dessous :
  1. Sur [dashboard.clerk.com](https://dashboard.clerk.com), *Create application*, choisir **Email** (Google est facultatif).
  2. *Configure → User & authentication*, onglet *User model* : activer **First and last name**. Sans ce réglage, l'inscription ne demande ni prénom ni nom, et les fiches du seed perdent les leurs.
  3. Dans la même section, vérifier que le courriel est confirmé par un **code** (*Email verification code*) et que le **mot de passe** est activé.
  4. *Configure → API keys* : copier la *Publishable key* et la *Secret key* dans `.env`.
- **Clés de l'équipe**, transmises en privé (jamais dans Git) : les copier dans `.env`. Cette application est partagée : certains comptes de test y existent déjà (voir ci-dessous).

Aucun webhook Clerk n'est nécessaire en local : la fiche de l'utilisateur est créée (ou reliée à celle du seed par le courriel) à la première page visitée après la connexion.

## Comptes de test

En mode développement, Clerk accepte les adresses qui contiennent **`+clerk_test`** sans envoyer de courriel : le code de vérification est toujours **`424242`**. Pour utiliser un compte du seed, **s'inscrire** (*S'inscrire*, pas *Se connecter*) avec son adresse : le compte Clerk est relié à la fiche du seed par le courriel, qui garde ses adresses et ses commandes.

Si Clerk répond qu'un compte existe déjà (clés de l'équipe), choisir *Se connecter*, avec le code par courriel ou « Mot de passe oublié » : le code est aussi `424242`. Pour un nouveau client, il suffit de changer la fin de l'adresse, ex. `client+clerk_test_2@exemple.com`.

| Rôle | Courriel | Prénom et nom à l'inscription | Contenu du seed |
|---|---|---|---|
| Administrateur | `admin+clerk_test@exemple.com` | au choix | Aucun : rôle donné par `npm run admin:promouvoir` (voir plus bas), accès à `/admin` |
| Client, Ami du Rûcher | `jimmy+clerk_test@exemple.com` | Jimmy Gagnon | Adresse, commande payée n° 3, abonnement actif (identifiants Stripe fictifs : « Gérer mon abonnement » ne peut pas ouvrir le portail pour lui) |
| Nouveau client | n'importe quelle adresse `…+clerk_test@exemple.com` | au choix | Aucun : pour tester le panier, le paiement et l'abonnement de bout en bout |

Le mot de passe est choisi à l'inscription.

**Administrateur** : s'inscrire avec `admin+clerk_test@exemple.com`, ouvrir une page du site une fois connecté (la fiche est alors créée), puis lancer cette commande et recharger la page :

```bash
npm run admin:promouvoir -- admin+clerk_test@exemple.com
```

Le seed contient aussi un administrateur (Mathieu Gosselin), mais personne ne peut se connecter avec son adresse `mathieu@exemple.invalid`, et c'est voulu : avec une adresse `+clerk_test`, dont le code est public, n'importe qui deviendrait administrateur d'un site rempli par ce seed.

Codes promo du seed : `BIENVENUE5` (5 %, tous), `AMIS10` (10 %, Amis du Rûcher seulement), `ETE2026` (expiré), `RUCHE20` (épuisé).

## Scénario de démonstration

Avec `npm run dev` et `npm run stripe:ecouter` ouverts :

1. **Voir les taxes** : les taxes ne s'appliquent qu'au-dessus de 30 000 $ de ventes dans l'année (RM-17). Mettre `SEUIL_TAXES_CENTS=0` dans `.env` et redémarrer `npm run dev` pour que la TPS et la TVQ s'appliquent dès le premier achat.
2. **Panier d'invité** : sans être connecté, aller dans *Produits* et ajouter des **Bonbons au miel** (produit taxable) et un miel (non taxable) au panier.
3. **Inscription** : *Mon compte* → *S'inscrire* avec `client+clerk_test@exemple.com` (code `424242`). Le panier d'invité est versé dans le panier du compte.
4. **Adresse** : dans *Mon panier*, ajouter une adresse hors de Lebel-sur-Quévillon (ex. code postal `H2X 1Y4`) : elle est refusée sous le champ. Ajouter ensuite `15 rue des Pins`, Lebel-sur-Quévillon, `J0Y 1X0`.
5. **Code promo** : appliquer `BIENVENUE5`. Le récapitulatif montre le rabais, puis la TPS (5 %) et la TVQ (9,975 %) sur les bonbons seulement.
6. **Paiement** : *Payer ma commande*, carte `4242 4242 4242 4242` (date future, CVC quelconque). Stripe affiche le même total. Au retour, `/paiement/succes` passe de « en attente de confirmation » à « confirmée » dès que le webhook arrive; le reçu et la copie au bénévole livreur s'affichent dans la console.
7. **Historique** : *Mon compte* → la commande payée, avec son détail.
8. **Abonnement** : *Amis du Rûcher* → *Je m'abonne!*, carte `4242…` : 3,45 $ par mois (3,00 $ + taxes). *Gérer mon abonnement* ouvre ensuite le portail client de Stripe.
9. **Administration** : se déconnecter, créer le compte administrateur ([Comptes de test](#comptes-de-test)), puis *Administrer* (bas de page) : créer un produit, consulter *Commandes* (liste et statut de paiement de toutes les commandes) et le rapport des ventes de l'année.

## Architecture

```mermaid
flowchart LR
  N[Navigateur] -->|pages, formulaires| P["Pages et composants<br/>src/app"]
  P -->|server actions| A["Actions<br/>src/lib/actions"]
  A -->|validation| V["Validation des saisies<br/>(Zod, valider…())"]
  P -->|lecture| S["Services<br/>src/lib/services"]
  A --> S
  S --> R["Règles pures, testées<br/>src/lib/*.ts"]
  S -->|Prisma| BD[(PostgreSQL)]
  N <-->|connexion| C[Clerk]
  A -->|session Checkout| ST[Stripe]
  N -->|page de paiement| ST
  ST -->|webhooks signés| W["/api/webhooks/stripe"]
  W --> S
  S -->|reçus, communications| RE[Resend]
```

- **Pages** (Server Components) : lisent les données par les services, jamais Prisma directement. Chaque page et chaque action vérifie la session côté serveur (`obtenirSession()`, `exigerAdministrateur()`).
- **Actions** (`"use server"`) : valident chaque saisie côté serveur (schémas Zod et fonctions `valider…()`), vérifient la session et le propriétaire de la donnée, puis appellent la base dans une transaction quand plusieurs écritures doivent réussir ensemble.
- **Règles pures** (`src/lib/*.ts`, sans accès à la base) : calcul des taxes, construction de la commande, codes promo, etc., testées par Vitest (`npm test`).
- **Webhooks** : seul le webhook signé de Stripe marque une commande payée (RM-15); chaque événement n'est traité qu'une fois (table `EvenementWebhook`, RM-14). Le stock est réservé à la création de la commande par une mise à jour conditionnelle (`quantiteDisponible >= quantité` dans l'`UPDATE`) : deux clients ne peuvent pas acheter le même dernier exemplaire.

## États d'une commande

```mermaid
stateDiagram-v2
  [*] --> EN_ATTENTE : « Payer ma commande »<br/>stock réservé 30 min
  EN_ATTENTE --> PAYEE : checkout.session.completed<br/>(montant et devise vérifiés)
  EN_ATTENTE --> ANNULEE : checkout.session.expired,<br/>nouveau « Payer » ou compte supprimé<br/>(stock remis)
  EN_ATTENTE --> REMBOURSEE : montant ou devise non conforme<br/>(remboursé, stock remis)
  ANNULEE --> PAYEE : payée quand même,<br/>stock encore disponible
  ANNULEE --> REMBOURSEE : payée quand même,<br/>stock épuisé (remboursée)
  PAYEE --> REMBOURSEE : charge.refunded<br/>(remboursement total dans Stripe)
  PAYEE --> [*]
  REMBOURSEE --> [*]
  ANNULEE --> [*]
```

## Paiement

- **Adresse du webhook** : `/api/webhooks/stripe`. En local, `http://localhost:3000/api/webhooks/stripe`, relayée par la Stripe CLI; en déploiement, `https://<domaine>/api/webhooks/stripe`, à créer dans Stripe → *Developers → Webhooks* avec les événements listés dans `scripts/ecouter-stripe.ts` (secret `whsec_…` de cet endpoint dans `STRIPE_WEBHOOK_SECRET`).
- **Écouter les webhooks** : `npm run stripe:ecouter` passe la clé de `.env` à la CLI, donc `stripe login` n'est pas nécessaire et les événements viennent toujours du même compte que le code. Équivalent manuel :

  ```bash
  stripe login
  stripe listen --forward-to localhost:3000/api/webhooks/stripe
  ```

  Le terminal doit afficher `[200]` pour chaque événement relayé.
- **Métadonnées** : chaque paiement porte l'identifiant de la commande dans la base, dans `metadata.orderId` et `metadata.commandeId` (même valeur; aussi dans `client_reference_id`) : visible dans le *Dashboard* de Stripe sur le paiement. Un abonnement est relié au client par `metadata.utilisateurId`.

| Scénario | Comment | Résultat attendu |
|---|---|---|
| Paiement accepté | Carte `4242 4242 4242 4242` | `/paiement/succes` : commande `PAYEE` après le webhook, reçu envoyé, panier vidé |
| Carte refusée (fonds insuffisants) | Carte `4000 0000 0000 9995` | Stripe affiche le refus et garde le client sur sa page; la flèche de retour mène à `/paiement/annule` : « Carte refusée », avec le motif et l'heure de fin de la réservation |
| Abandon | Flèche de retour de la page de Stripe, sans payer | `/paiement/annule` : « Paiement abandonné »; le stock reste réservé jusqu'à l'heure affichée (heure de Montréal) |
| Expiration | Laisser la page de Stripe ouverte, puis `npm run stripe:expirer` (liste les sessions ouvertes) et `npm run stripe:expirer -- cs_test_…` | Webhook `checkout.session.expired` : commande `ANNULEE`, stock remis (visible dans *Mon compte*) |

Détails, cartes de test et problèmes fréquents : [docs/stripe.md](docs/stripe.md).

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
