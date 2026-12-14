# Mettre Stripe en production (site officiel sur Vercel)

Liste à cocher pour passer les paiements du **mode test** au **mode réel**, avec le compte Stripe officiel de LeMiel-sur-Quévillon et le déploiement de production sur Vercel. Pour le mode test (postes de l'équipe), voir [docs/stripe.md](stripe.md).

À faire **une seule fois**, dans l'ordre. Chaque étape faite dans le mode test doit être **refaite dans le mode réel** : les deux modes ne partagent ni clés, ni prix, ni portail, ni webhooks, ni réglages de relances.

> **Ne jamais** écrire une clé `sk_live_…` dans `.env`, `.env.example`, un commit, une issue, une PR ou un message. Une clé réelle publiée par erreur doit être **révoquée d'abord** (Developers → API keys → Roll key), puis remplacée dans Vercel.

## 0. Décisions à confirmer avec le client

- [ ] **À qui appartient le compte Stripe officiel ?** Il doit être au nom de l'organisme (c'est lui qui encaisse l'argent, hypothèse de la version 1 du cahier), pas d'un membre de l'équipe. Les membres y sont **invités** (Settings → Team) avec un rôle limité.
- [ ] **Qui active le compte ?** L'activation demande les renseignements de l'organisme (OBNL, adresse, représentant) et un **compte bancaire** pour les virements : c'est au client de les fournir.
- [ ] **Test réel après la mise en ligne** (étape 9) : un vrai achat du produit le moins cher, puis un remboursement manuel. Les frais de Stripe de cet achat ne sont pas remboursés : le client doit être d'accord.

## 1. Activer le compte Stripe officiel

- [ ] Tableau de bord de Stripe, **mode test désactivé** (bascule en haut à droite) : suivre **Activate payments** jusqu'au bout.
- [ ] **Settings → Business → Public details** : nom public « LeMiel-sur-Quévillon » (affiché sur la page de paiement, maquette 11.4), courriel et téléphone du soutien, et libellé sur le relevé bancaire (*statement descriptor*).
- [ ] **Settings → Branding** : logo et couleurs (miel, ambre) pour la page de paiement, le portail et les courriels de Stripe.
- [ ] Devise du compte : **CAD**.

> **Depuis #171 (Laboratoires 2 et 3), le code refuse toute clé `sk_live_`, même en production** : l'énoncé exige le mode test seulement. Pour une vraie mise en production, modifier d'abord la règle de `STRIPE_SECRET_KEY` dans `src/lib/validation/env.ts`.

## 2. Clé secrète réelle

- [ ] **Developers → API keys** (mode réel) : révéler la **Secret key** (`sk_live_…`). La garder dans un gestionnaire de mots de passe, pas dans un fichier.

Règle à remettre à ce moment-là : accepter une clé réelle **seulement** si `NODE_ENV=production` **et** `VERCEL_ENV=production`, c'est-à-dire sur le déploiement de production de Vercel. Partout ailleurs (postes, déploiements de prévisualisation), il exige une clé de test : on ne peut pas débiter une vraie carte par erreur.

## 3. Prix de l'abonnement et portail client en mode réel

Les scripts `stripe:prix-amis` et `stripe:portail` sont les mêmes qu'en test. On les lance **une fois** depuis un poste, avec la clé réelle saisie à l'invite, sans l'écrire dans un fichier ni dans l'historique du terminal.

Dans **Git Bash**, à la racine du projet :

```bash
# 1. Saisir la clé sk_live_… (rien ne s'affiche pendant la saisie), puis Entrée
read -rs -p "Clé secrète RÉELLE (sk_live_…) : " STRIPE_SECRET_KEY && export STRIPE_SECRET_KEY && echo

# 2. Lancer les deux scripts. NODE_ENV et VERCEL_ENV lèvent volontairement le verrou de la clé de test,
#    pour ces deux commandes seulement. La clé saisie a priorité sur celle de .env (dotenv ne remplace
#    pas une variable déjà définie).
NODE_ENV=production VERCEL_ENV=production npm run stripe:prix-amis
NODE_ENV=production VERCEL_ENV=production npm run stripe:portail

# 3. Effacer la clé du terminal
unset STRIPE_SECRET_KEY
```

- [ ] Noter la valeur `STRIPE_PRICE_AMIS=price_…` affichée (prix réel, différent de celui du test).
- [ ] Noter la valeur `STRIPE_PORTAIL_CONFIG=bpc_…` affichée (portail réel).
- [ ] **Ne pas** copier ces deux valeurs dans `.env` : elles vont dans Vercel (étape 6). Le `.env` de chaque poste garde les valeurs du test.
- [ ] Vérifier dans le tableau de bord (mode réel) : **Product catalog** → « Amis du Rûcher », 3,00 $ CAD par mois.

Fermer le terminal si un doute subsiste sur la clé (la variable disparaît avec lui).

## 4. Relances des paiements d'abonnement refusés (#84)

Mêmes réglages qu'en test ([docs/stripe.md, étape 6](stripe.md#6-relances-des-paiements-dabonnement-refusés-84)), mais dans le **mode réel** : ces réglages ne se font que dans le tableau de bord.

- [ ] **Billing → Revenue recovery → Retries** ([lien direct, mode réel](https://dashboard.stripe.com/revenue_recovery/retries)) : Smart Retries, **8** essais en **1 week**; si toutes les relances échouent : **Cancel the subscription**; **Save**.
- [ ] **Revenue recovery → Emails** ([lien direct, mode réel](https://dashboard.stripe.com/revenue_recovery/emails)) : désactiver **Send emails when card payments fail**; enregistrer.
- [ ] **Settings → Customer emails** ([lien direct, mode réel](https://dashboard.stripe.com/settings/emails)) : **Successful payments** désactivé, **Refunds** activé (le site n'envoie pas d'avis de remboursement). Le site envoie tous les reçus, commandes et abonnement ([docs/stripe.md, étape 7](stripe.md#7-reçus--envoyés-par-le-site-seulement-79)) : sinon, le client recevrait deux reçus pour le même paiement.

## 5. Webhook de production

En production, ce n'est pas la Stripe CLI qui relaie les événements : Stripe les envoie directement au site.

- [ ] **Developers → Webhooks** (mode réel) → **Add endpoint**.
- [ ] URL : `https://<domaine-du-site>/api/webhooks/stripe` (le domaine de production de Vercel, ou le domaine personnalisé du client).
- [ ] **Version de l'API** : la même que `VERSION_API_STRIPE` dans `src/lib/stripe.ts` (sinon le contenu des événements diffère de ce que le code attend).
- [ ] Événements : exactement ceux de la liste `EVENEMENTS` de `scripts/ecouter-stripe.ts` (section 3.5 du cahier).
- [ ] Après la création : copier le **Signing secret** (`whsec_…`) de cet endpoint. Il est différent de celui de `npm run stripe:ecouter`.

## 6. Variables d'environnement dans Vercel

Vercel → projet → **Settings → Environment Variables**. Chaque variable a une portée : **Production** (site officiel) d'un côté, **Preview** et **Development** de l'autre. Les déploiements de prévisualisation doivent rester en **mode test**.

| Variable | Production | Preview et Development |
|---|---|---|
| `STRIPE_SECRET_KEY` | `sk_live_…` (étape 2) | `sk_test_…` |
| `STRIPE_PRICE_AMIS` | prix réel (étape 3) | prix de test |
| `STRIPE_PORTAIL_CONFIG` | portail réel (étape 3) | portail de test |
| `STRIPE_WEBHOOK_SECRET` | secret de l'endpoint réel (étape 5) | secret d'un endpoint de test, si les prévisualisations reçoivent des webhooks |
| `SEUIL_TAXES_CENTS` | **ne pas définir** (30 000 $ par défaut, RM-17) | facultatif |
| `RESEND_API_KEY` | clé d'API Resend (**obligatoire** : sans elle, aucun reçu ni copie au livreur ne part) | clé d'API Resend (de test) **recommandée** : Vercel exécute aussi les prévisualisations avec `NODE_ENV=production`, donc sans clé les courriels échouent (« RESEND_API_KEY est manquante ») et ne sont **pas** affichés dans les logs. Seul `npm run dev` les affiche dans la console. |
| `COURRIEL_LIVRAISON` | adresse réelle du bénévole livreur (**obligatoire**, #73) | adresse de test de l'équipe |
| `COURRIEL_EXPEDITEUR` | « LeMiel-sur-Quévillon <adresse> », adresse sur le **domaine vérifié** dans Resend (**obligatoire** : par défaut `onboarding@resend.dev`, qui n'envoie qu'au propriétaire du compte Resend) | facultatif |

Les courriels partent **après** le traitement du paiement : si `RESEND_API_KEY`, `COURRIEL_LIVRAISON` ou `COURRIEL_EXPEDITEUR` manque, le paiement réussit quand même, l'erreur est journalisée et la commande apparaît dans **« Courriels non envoyés »** de `/admin` (5 minutes après le paiement), d'où l'administrateur peut la **renvoyer** une fois la variable corrigée (#154). Sans copie, le bénévole ne sait pas qu'il doit livrer : d'où la vérification de l'étape 9.

- [ ] Ajouter ou modifier chaque variable avec la **bonne portée**. Cocher *Sensitive* pour `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` et `RESEND_API_KEY`.
- [ ] Vérifier que `RESEND_API_KEY`, `COURRIEL_LIVRAISON` et `COURRIEL_EXPEDITEUR` sont bien définies en **Production**.
- [ ] **Redéployer** la production (Deployments → … → Redeploy) : une variable modifiée ne s'applique qu'aux nouveaux déploiements.

Le compte Vercel du projet est celui de Mathieu : ces étapes se font avec lui ou par lui.

## 7. Vérifier la configuration

- [ ] Sur le site officiel, connecté, cliquer sur « Payer ma commande » : la page de paiement de Stripe s'ouvre **sans** bannière « mode test » (mode réel). Revenir sans payer.
- [ ] Logs de Vercel (Deployments → le déploiement → Logs) : aucune erreur « STRIPE_SECRET_KEY » ni « Session Stripe … impossible ».
- [ ] Stripe → Developers → Webhooks → l'endpoint réel → **Event deliveries** : l'événement `checkout.session.expired` de ce paiement abandonné (environ 31 minutes plus tard) a reçu une réponse **200**. Une réponse **400** signifie presque toujours un `STRIPE_WEBHOOK_SECRET` qui ne correspond pas.

## 8. Ce qui ne change pas

- Le code : aucune modification n'est nécessaire pour passer en mode réel.
- Les postes de l'équipe : ils restent en mode test, avec leur `.env`.

## 9. Premier paiement réel (avec l'accord du client)

À faire quand toutes les tâches de webhooks sont mergées (#63 paiement, #64 expiration, remboursement RM-04) : sinon la commande reste « en attente ».

- [ ] Sur le site officiel, avec un vrai compte : acheter le produit le moins cher avec une vraie carte.
- [ ] Vérifier : page de paiement de Stripe au nom de LeMiel-sur-Quévillon, total identique au récapitulatif, retour sur la page de confirmation, commande payée dans « Mon compte », reçu par courriel.
- [ ] Vérifier avec le bénévole livreur qu'il a reçu la **copie de la commande** (sujet « Commande n° … à livrer », à l'adresse de `COURRIEL_LIVRAISON`). Sinon : logs de Vercel (erreur « COURRIEL_LIVRAISON est manquante », « RESEND_API_KEY est manquante » ou « Échec de l'envoi du courriel »), corriger la variable, redéployer, puis cliquer sur **Renvoyer** pour cette commande dans « Courriels non envoyés » de `/admin` (#154).
- [ ] Rembourser ce paiement dans Stripe (Payments → le paiement → Refund). La commande doit passer à `REMBOURSEE` (RM-04, webhook `charge.refunded`) et ne plus être comptée dans les ventes.

## Hors de ce guide (à prévoir aussi pour la production)

- **Clerk** : instance de production (clés `pk_live_…`/`sk_live_…`, domaine, webhook `user.created`/`user.updated` et `CLERK_WEBHOOK_SIGNING_SECRET`).
- **Resend** : domaine vérifié pour envoyer des courriels à n'importe quelle adresse (sans domaine vérifié, ou avec l'expéditeur par défaut `onboarding@resend.dev`, seul le propriétaire du compte Resend reçoit les courriels : les reçus des clients **et** la copie au bénévole livreur échouent, sauf si le bénévole est lui-même propriétaire du compte). `RESEND_API_KEY`, `COURRIEL_LIVRAISON` et `COURRIEL_EXPEDITEUR` sont à l'étape 6.
- **Base de données** : `DATABASE_URL` de la base de production (distincte de la base de développement), migrations appliquées (`npx prisma migrate deploy`).
