# Configurer Stripe (mode test)

Procédure pour qu'un membre de l'équipe fasse fonctionner les paiements, l'abonnement « Amis du Rûcher » et le portail client sur son poste. Tout se fait en **mode test** : aucune vraie carte, aucun vrai argent. Le code refuse toute clé qui n'est pas une clé de test `sk_test_` (`src/lib/validation/env.ts`).

Chaque compte Stripe de test a ses propres objets (prix, configuration du portail, secret de webhook). Si tu utilises ton propre compte, refais toutes les étapes; les scripts ne créent jamais de doublon et peuvent être relancés sans risque.

## Avant de commencer

Si `.env` n'existe pas encore, le créer à partir du modèle, qui liste toutes les variables du projet avec un commentaire :

```bash
cp .env.example .env
```

Puis remplacer chaque valeur d'exemple (`...`) par la vraie valeur, au fil des étapes ci-dessous.

## Résumé

| Étape | Commande | Variable de `.env` |
|---|---|---|
| 1. Clé secrète de test | (tableau de bord de Stripe) | `STRIPE_SECRET_KEY` |
| 2. Vérifier la clé | `npm run stripe:essai` | — |
| 3. Prix de l'abonnement | (rien à faire : lu dans la base) | — |
| 3b. Taxes de l'abonnement | `npm run stripe:taxes` | `STRIPE_TAXE_TPS`, `STRIPE_TAXE_TVQ` |
| 4. Portail client | `npm run stripe:portail` | `STRIPE_PORTAIL_CONFIG` |
| 5. Webhooks en local | `npm run stripe:ecouter` | `STRIPE_WEBHOOK_SECRET` |
| 6. Relances des paiements refusés | (tableau de bord seulement) | — |

> Les variables vont dans **`.env`** (ignoré par Git), **jamais** dans `.env.example`, qui est versionné et ne contient que des exemples. Après chaque changement de `.env`, redémarrer `npm run dev`.

## 1. Clé secrète de test

1. Se connecter au [tableau de bord de Stripe](https://dashboard.stripe.com) et activer le **mode test** (bascule en haut à droite).
2. **Developers → API keys** : copier la **Secret key** (`sk_test_…`).
3. Dans `.env` :
   ```
   STRIPE_SECRET_KEY=sk_test_...
   ```

La clé de l'équipe se partage en privé, jamais dans Git, une issue ou une PR. Si une clé est publiée par erreur : la **révoquer d'abord** dans Stripe (Developers → API keys → Roll key), puis la remplacer partout.

## 2. Vérifier la clé

```bash
npm run stripe:essai
```

Lit le solde du compte, sans rien créer. Résultat attendu : « Stripe répond (mode test, …) », le nom du compte et l'état de `STRIPE_WEBHOOK_SECRET`.

## 3. Prix de l'abonnement « Amis du Rûcher » (#75)

Rien à créer dans Stripe depuis #183 : le prix (3,00 $ CAD par mois, avant taxes, sans essai) vient de la table `PlanAbonnement`, remplie par les migrations et par le seed, et il est envoyé à Stripe avec `price_data` au moment de l'abonnement. Une ancienne ligne `STRIPE_PRICE_AMIS` dans `.env` ou dans Vercel n'est plus lue et peut être supprimée.

## 3b. Taxes de l'abonnement (#78)

```bash
npm run stripe:taxes
```

Crée les taux de taxes **TPS 5 %** et **TVQ 9,975 %** (exclusifs : ajoutés aux 3,00 $). Copier les deux lignes affichées dans `.env` :

```
STRIPE_TAXE_TPS=txr_...
STRIPE_TAXE_TVQ=txr_...
```

En mode abonnement, Stripe n'accepte pas de lignes de taxes séparées comme pour une commande : les taxes sont des objets *Tax rate*, ajoutés à la session seulement quand le seuil de 30 000 $ de RM-17 est dépassé. Sous le seuil, ces variables ne servent pas; au-dessus, l'abonnement est refusé si elles manquent. Les taux sont fixés à la création de l'abonnement (les renouvellements ne recalculent pas le seuil). Relancer le script affiche « Le taux … existe déjà » (retrouvés par leur métadonnée `cle`).

## 4. Portail client (#80)

```bash
npm run stripe:portail
```

Crée la configuration du portail où le client gère son abonnement (« Gérer mon abonnement », #81). Copier la ligne affichée dans `.env` :

```
STRIPE_PORTAIL_CONFIG=bpc_...
```

Réglages appliqués (`scripts/configurer-portail-stripe.ts`) :

| Dans le portail, le client peut… | Réglage | Pourquoi |
|---|---|---|
| changer sa carte | `payment_method_update` activé | US-12 |
| annuler son abonnement | `subscription_cancel` : `at_period_end`, sans prorata | RM-09 : effet à la fin de la période payée, aucun remboursement; il reste Ami du Rûcher jusque-là |
| voir ses factures | `invoice_history` activé | — |
| ~~changer de plan~~ | `subscription_update` désactivé | un seul plan |
| ~~changer son courriel ou son adresse~~ | `customer_update` désactivé | le courriel vient de Clerk, l'adresse de livraison est gérée sur le site |

**Modifier un réglage :** changer `REGLAGES` dans le script, puis le relancer. Il retrouve la configuration par sa métadonnée `lmsq` et la **met à jour** (« Configuration du portail mise à jour », même `bpc_…`). Ne pas modifier la configuration à la main dans le tableau de bord : le prochain lancement du script l'écraserait.

## 5. Webhooks en local

Stripe confirme les paiements au serveur par des webhooks (`/api/webhooks/stripe`). En local, la Stripe CLI les relaie.

1. Installer la [Stripe CLI](https://docs.stripe.com/stripe-cli). `stripe login` n'est **pas** nécessaire : le script lui passe la clé de `.env`, donc les événements viennent toujours du même compte que le code.
2. Lancer `npm run dev`, puis, dans un **autre** terminal :
   ```bash
   npm run stripe:ecouter
   ```
3. Copier le secret affiché (`whsec_…`) dans `.env`, puis redémarrer `npm run dev` :
   ```
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```
4. Laisser `stripe:ecouter` ouvert pendant les tests de paiement. Pour envoyer un événement de test sans passer par le site :
   ```bash
   npm run stripe:declencher -- checkout.session.completed
   ```

Le secret reste le même d'un lancement à l'autre pour le même compte.

## 6. Relances des paiements d'abonnement refusés (#84)

Quand le paiement mensuel d'un Ami du Rûcher est refusé, Stripe réessaie automatiquement. Ces réglages **n'existent que dans le tableau de bord** : l'API de Stripe ne permet pas de les lire ni de les modifier, donc aucun script ne peut le faire. À refaire dans chaque compte Stripe utilisé (et une seule fois par compte).

Décisions (#84, Francis, 2026-12-08) :

| Réglage | Valeur | Pourquoi |
|---|---|---|
| Relances | Smart Retries, jusqu'à **8 essais en 1 semaine** | La période de grâce est de 7 jours (RM-05) : la fin des relances et la fin de la grâce tombent ensemble |
| Après l'échec de toutes les relances | **Annuler l'abonnement** | Statut `ANNULE` (webhook `customer.subscription.deleted`) : le client n'est plus Ami du Rûcher (US-13, critère 3) et peut se réabonner avec « Je m'abonne! ». Aucune facture brouillon ne s'accumule, contrairement à « impayé » |
| Courriel de Stripe quand une carte est refusée | **Désactivé** | Le site envoie son propre courriel, en français, à la réception de `invoice.payment_failed` (#83) : un seul courriel par échec |

Procédure, en **mode test** :

1. Tableau de bord de Stripe → **Billing** → **Revenue recovery** → **Retries** ([lien direct](https://dashboard.stripe.com/test/revenue_recovery/retries)).
2. Garder **Smart Retries** activé et choisir **8** essais dans une période de **1 week**.
3. Dans la partie sur le statut de l'abonnement quand toutes les relances échouent (*If all retries for a payment fail*), choisir **Cancel the subscription**.
4. Enregistrer (**Save**).
5. **Revenue recovery** → **Emails** ([lien direct](https://dashboard.stripe.com/test/revenue_recovery/emails)) : désactiver **Send emails when card payments fail**, puis enregistrer.

Les libellés exacts du tableau de bord peuvent changer : se fier au sens de chaque réglage. Le scénario complet (carte `4000 0000 0000 0341`, horloge de test pour avancer le temps : échec, grâce de 7 jours, puis annulation) est vérifié par #85 : voir « Renouvellement refusé » dans « Tester un paiement ».

## 7. Reçus : envoyés par le site seulement (#79)

Décision (#79, Mathieu, 2026-12-10) : **le site envoie tous les reçus**, en français, et Stripe aucun. Un client ne reçoit ainsi jamais deux reçus pour le même paiement. Seul l'**avis de remboursement** reste envoyé par Stripe : le site n'en envoie pas (remboursement automatique de RM-01 ou remboursement fait à la main, #88).

| Paiement | Reçu envoyé par le site | Gabarit |
|---|---|---|
| Commande de produits | `checkout.session.completed` (#72) | `src/lib/courriels/recu.ts` |
| 1er paiement de l'abonnement | `invoice.paid` (`billing_reason` = `subscription_create`), variante de bienvenue | `src/lib/courriels/recu-abonnement.ts` |
| Renouvellement mensuel | `invoice.paid` (`subscription_cycle`) | `src/lib/courriels/recu-abonnement.ts` |

Le réglage des reçus de Stripe s'applique à **tous** les paiements du client (commandes comprises). Il doit donc rester **désactivé** dans chaque compte Stripe utilisé, en test comme en mode réel (pas d'API, tableau de bord seulement) :

1. Tableau de bord de Stripe → **Settings** → **Customer emails** ([lien direct](https://dashboard.stripe.com/test/settings/emails)).
2. Vérifier que **Successful payments** est **désactivé** et que **Refunds** est **activé** : sans l'avis de Stripe, un client remboursé ne recevrait aucun message. Enregistrer si un réglage a changé.

Le site n'envoie pas deux fois le même reçu : un événement rejoué par Stripe n'est pas retraité (table `EvenementWebhook`, RM-14), et Resend refuse un 2e envoi avec la même clé d'idempotence pendant 24 h (`recu-<commande>`, `recu-abonnement-<facture>`).

## Tester un paiement

Sur la page de paiement de Stripe, utiliser une date d'expiration future, n'importe quel CVC et n'importe quel code postal.

| Carte | Résultat |
|---|---|
| `4242 4242 4242 4242` | paiement accepté |
| `4000 0000 0000 0002` | carte refusée |
| `4000 0000 0000 9995` | carte refusée, fonds insuffisants |
| `4000 0025 0000 3155` | demande une authentification 3-D Secure |

Parcours d'achat (#59, #60) : se connecter, ajouter des produits, cliquer sur « Payer ma commande ». La page de Stripe doit afficher le même total que le récapitulatif. Retour sur `/paiement/succes` (« en attente de confirmation », puis « confirmée » à l'arrivée du webhook) ou `/paiement/annule` (flèche de retour de Stripe, avec l'heure de fin de la réservation).

Expiration (RM-02, #173) : une session expire après 31 minutes. Pour ne pas attendre, avec `npm run dev` et `npm run stripe:ecouter` ouverts : cliquer sur « Payer ma commande », laisser la page de Stripe sans payer, puis :

```bash
npm run stripe:expirer                  # affiche les sessions ouvertes et leur commande
npm run stripe:expirer -- cs_test_...   # expire la session choisie
```

Le webhook `checkout.session.expired` passe la commande à `ANNULEE` (visible dans `/compte`) et remet ses produits en stock.

Taxes (RM-17) : elles ne s'appliquent qu'au-dessus de 30 000 $ de ventes dans l'année. Pour les voir, mettre `SEUIL_TAXES_CENTS=0` dans `.env` (et l'enlever après le test), avec un produit taxable dans le panier : TPS et TVQ apparaissent dans le récapitulatif et en lignes séparées chez Stripe.

Abonnement (#78) : se connecter avec un compte qui n'est pas abonné, aller sur `/amis-du-rucher` et cliquer sur « Je m'abonne! ». La page de Stripe affiche 3,00 $ par mois (3,45 $ avec `SEUIL_TAXES_CENTS=0` : TPS 0,15 $ et TVQ 0,30 $). Retour sur `/amis-du-rucher?abonnement=succes` ou `?abonnement=abandon`. Avec `npm run stripe:ecouter` lancé, les webhooks `checkout.session.completed` et `invoice.paid` (#79) enregistrent l'abonnement `ACTIF` dans la BD (table `Abonnement`, fin de période dans un mois) et le reçu de bienvenue est envoyé (affiché dans la console sans `RESEND_API_KEY`); aucun reçu de Stripe ne doit arriver (section 7). La page affiche ensuite « Gérer mon abonnement ».

Gérer l'abonnement (#81, #82) : cliquer sur « Gérer mon abonnement » (`/amis-du-rucher` ou `/compte`) ouvre le portail de Stripe en français. Y annuler l'abonnement : au retour, la ligne `Abonnement` a `annuleFinPeriode` à vrai (webhook `customer.subscription.updated`) et le client reste Ami du Rûcher. Reprendre l'abonnement dans le portail remet `annuleFinPeriode` à faux. Pour voir la fin de l'abonnement sans attendre un mois : Stripe → l'abonnement → **Cancel subscription** → **Immediately** : le webhook `customer.subscription.deleted` passe la ligne à `ANNULE` et la page affiche de nouveau « Je m'abonne! ».

Renouvellement refusé (US-13, #83, #85) : `npm run stripe:essai-echec` fait le scénario avec une horloge de test (Test Clock) de Stripe, qui fait avancer le temps d'un client sans attendre un mois. Préalables : `npm run dev` et `npm run stripe:ecouter` ouverts, et un **compte de test** créé sur le site (ex. `test+clerk_test@exemple.com`, code `424242`), qui n'a jamais rien acheté ni d'abonnement : le script refuse un compte abonné ou qui a déjà un client Stripe, pour ne jamais remplacer un vrai abonnement ni perdre le lien vers un vrai client. Un essai en cours doit être nettoyé (`nettoyer`) avant d'en créer un autre. Une étape à la fois, en regardant la console de `npm run dev` et `/compte` entre chaque :

| Commande (`npm run stripe:essai-echec -- …`) | Ce qu'elle fait | Attendu |
|---|---|---|
| `creer <courriel>` | horloge, client Stripe (enregistré dans le compte) et abonnement payé avec la carte 4242 | `ACTIF`, reçu de bienvenue |
| `refuser <courriel>` | carte `4000 0000 0000 0341` par défaut (enregistrée, mais chaque paiement est refusé), horloge avancée au renouvellement | `EN_RETARD`, `graceJusquA` remplie, **un** avis « Paiement refusé »; le compte reste Ami du Rûcher |
| `avancer <courriel> 2` | horloge avancée de 2 jours : relances de Stripe | toujours `EN_RETARD`, aucun 2e avis |
| `reparer <courriel>` | carte 4242 par défaut et facture en retard payée (ou « Gérer mon abonnement » sur le site) | `ACTIF`, `graceJusquA` vide, reçu de renouvellement |
| `avancer <courriel> 8` (après `refuser`, sans `reparer`) | horloge après le dernier essai | abonnement annulé par Stripe (section 6) : `ANNULE`, plus Ami du Rûcher |
| `etat <courriel>` | état chez Stripe et dans la BD | — |
| `nettoyer <courriel>` | horloge supprimée, avec son client et son abonnement; client retiré du compte | ligne `Abonnement` de l'essai à `ANNULE` (mise à jour par le script, même sans webhook); paiements de l'essai retirés de `PaiementAbonnement` (#111), car ils sont datés à l'heure de l'horloge et fausseraient le seuil de taxes |

`graceJusquA` est calculée avec l'heure réelle, pas celle de l'horloge : après `avancer`, la grâce affichée par le site n'est pas finie. Pour refaire le scénario, lancer `nettoyer`, puis `creer`.

## Déploiement et mode réel

Le passage au compte Stripe officiel (mode réel) et la configuration de Vercel sont décrits pas à pas dans **[docs/stripe-production.md](stripe-production.md)** : clé réelle, prix et portail en mode réel, relances, webhook de production, variables de Vercel par portée (Production en mode réel, Preview en mode test) et premier paiement réel.

## Problèmes fréquents

| Symptôme | Cause probable |
|---|---|
| Un changement de `.env` n'a aucun effet | Variable modifiée dans `.env.example` au lieu de `.env`, ligne en double, fichier non enregistré ou serveur pas redémarré. Vérifier ce qui est lu : `npx tsx -e "require('dotenv/config'); console.log(process.env.NOM_DE_LA_VARIABLE)"` |
| « STRIPE_SECRET_KEY doit être une clé de TEST » | Clé `sk_live_…` : prendre la clé du mode test |
| Le paiement réussit mais la commande reste « en attente » | Normal tant que #63 (traitement de `checkout.session.completed`) n'est pas mergée. Ensuite : `stripe:ecouter` n'est pas lancé, ou `STRIPE_WEBHOOK_SECRET` ne correspond pas au secret affiché |
| Erreur `Invalid string … must be at most N characters` | Un texte envoyé à Stripe dépasse sa limite de longueur : le raccourcir dans le script |
