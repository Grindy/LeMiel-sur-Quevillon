# CLAUDE.md

Ce fichier fournit des indications à Claude Code (claude.ai/code) pour travailler avec le code de ce dépôt.

## Projet

Site web transactionnel pour LeMiel-sur-Quévillon, un organisme apicole à but non lucratif de Lebel-sur-Quévillon (Nord-du-Québec). Le nom de l'organisme s'écrit toujours **LeMiel-sur-Quévillon** (sans trait d'union entre « Le » et « Miel », avec l'accent); `LeMiel-sur-Quevillon` sans accent est seulement le nom technique du dépôt et du paquet npm. Projet scolaire (Maisonneuve, Web transactionnel, A26) construit à partir d'un prototype d'une session précédente. Tous les textes de l'interface, identifiants, noms de classes CSS et commentaires sont en **français** — garder cette convention (ex. `entete`, `contenu`, `produits`, `texteGros`). La fiche de projet (personas, SWOT, etc.) se trouve dans `docs/Seance02_Fiche_Projet_v01.pdf` (protégée par mot de passe).

## Commandes

```bash
npm run dev      # serveur de développement Next.js
npm run build    # build de production
npm run lint     # ESLint (config flat, next core-web-vitals + typescript)
npm test         # tests unitaires Vitest (une exécution); npm run test:watch pour le mode surveillance
npm run courriel:essai -- vous@exemple.com   # envoie un courriel d'essai par Resend (sans clé : affiché dans la console)
npm run courriel:essai -- --recu             # envoie un reçu de commande de démonstration (gabarit src/lib/courriels/recu.ts)
npm run stripe:essai         # vérifie la clé de test de Stripe (lecture du solde, rien n'est créé)
npm run stripe:ecouter       # Stripe CLI avec la clé de .env (même compte que le code) : relaie les événements de la section 3.5 vers /api/webhooks/stripe (liste dans scripts/ecouter-stripe.ts)
npm run stripe:declencher -- checkout.session.completed   # Stripe CLI : déclenche un événement de test dans le compte de la clé de .env
npm run stripe:prix-amis     # crée (une seule fois) le produit et le prix « Amis du Rûcher » (3,00 $ CAD/mois) et affiche STRIPE_PRICE_AMIS
npm run stripe:taxes         # crée (une seule fois) les taux TPS 5 % et TVQ 9,975 % de l'abonnement et affiche STRIPE_TAXE_TPS et STRIPE_TAXE_TVQ
npm run stripe:portail       # crée ou met à jour la configuration du portail client (carte, annulation en fin de période, factures) et affiche STRIPE_PORTAIL_CONFIG
npm run admin:promouvoir -- vous@exemple.com  # donne le rôle ADMINISTRATEUR à un compte existant (--retirer pour le remettre client)
npm run essai:concurrence    # #67 : achats simultanés des derniers exemplaires sur la BD (produits d'essai créés puis supprimés)
npx prisma generate          # régénérer le client Prisma après une modification du schéma
npx prisma migrate dev       # créer/appliquer les migrations (prisma/migrations)
npx prisma db seed           # exécute la commande de seed définie dans prisma.config.ts
```

Les tests unitaires (Vitest, `vitest.config.ts`) sont des fichiers `*.test.ts` placés à côté du code testé dans `src/` (ex. `src/lib/format.test.ts`); l'alias `@/*` y fonctionne. Le code testé ne doit pas importer `server-only` (garder la logique de calcul dans des fonctions pures).

## Stack

- Next.js 16 (App Router) avec React 19 et le React Compiler activé (`reactCompiler: true` dans `next.config.ts`) — éviter la mémoïsation manuelle avec `useMemo`/`useCallback`.
- Tailwind CSS v4 via `@tailwindcss/postcss`. Les couleurs de la marque sont définies dans `@theme` dans `src/app/globals.css` (`miel`, `ambre`, `brule`, `encre`, `aile`), mais la majorité du style est écrite à la main sous forme de classes CSS sémantiques dans `globals.css` plutôt qu'avec des utilitaires Tailwind.
- Prisma 7 + PostgreSQL via `@prisma/adapter-pg` (`PrismaPg`).
- Authentification Clerk (`@clerk/nextjs` 7, traduction `@clerk/localizations`). Aucun mot de passe stocké chez nous (ENF-03).
- Alias de chemin `@/*` → `src/*`.

## Architecture

**Navigation par les routes de l'App Router.** Chaque section est une vraie route : `/` (`src/app/page.tsx`, accueil), `/produits`, `/abeilles`, `/panier`, `/amis-du-rucher`, `/compte`, `/connexion`, `/inscription` et `/admin` (UI selon `docs/maquettes/LMSQFull.png`). `src/app/layout.tsx` affiche `Header`, `<main className="contenu">{children}</main>` et `Footer` autour de chaque page. La navigation se fait avec `<Link>` de `next/link`; `Header` (composant client) utilise `usePathname()` pour la classe `btn-nav-actif` et `aria-current="page"`. Les pages sont des Server Components (pas de `"use client"`) et exportent leur `metadata`. Pour ajouter une section : créer `src/app/<route>/page.tsx` et, au besoin, un `<Link>` dans `Header`.

**Données de démonstration, pas encore de BD ni de Stripe.** Les pages ne lisent jamais Prisma directement :
- `src/lib/services/*` (`server-only`) — fonctions de lecture (`listerProduitsCatalogue`, `obtenirPanier`, `calculerRecapitulatif`, `listerAdresses`, `listerCommandes`…) qui renvoient pour l'instant `src/lib/services/donnees-demo.ts`, typé avec les types Prisma (montants en cents). La branche CRUD remplacera le corps de ces fonctions, puis supprimera `donnees-demo.ts`. **Déjà branché sur Prisma :** `listerProduitsCatalogue` (#33), avec le filtre RM-11, `etatStock()` et `statutApresEnregistrement()` (statut et `epuiseLe` selon la case « Publier » et le stock) dans `src/lib/catalogue.ts` (pur, testé); `listerProduitsAdmin` (#46, ventes de l'année des commandes `PAYEE`). **Rapport annuel des ventes (US-16, #86, #87)** : `/admin?annee=AAAA` (formulaire GET `next/form`) valide l'année avec `validerAnneeRapport()` et affiche `rapportVentesAnnee()` (`src/lib/services/ventes.ts`), regroupé par produit et prix unitaire par `construireRapport()` (`src/lib/rapport.ts`, pur, testé); seules les commandes `PAYEE` comptent.
- `src/lib/actions/*` (`"use server"`) — server actions des formulaires et boutons, **vides** : elles renvoient `ACTION_A_VENIR` (`src/lib/actions/etat.ts`), affiché par le composant `Formulaire` (`useActionState`; il garde la saisie quand l'action renvoie une erreur et ne vide le formulaire qu'après une réussite). Déjà branchées : `creerProduit` et `modifierProduit` (`src/lib/actions/admin.ts`, #44), qui commencent par `exigerAdministrateur()` et valident avec `validerProduit()` et `validerImage()` (`src/lib/produit.ts`).
- **Adresses (US-25) branchées sur la BD** : `listerAdresses()` lit Prisma (adresse par défaut en premier) et `src/lib/actions/adresses.ts` (ajouter, modifier, supprimer, `definirAdresseParDefaut`) vérifie la session et l'appartenance de l'adresse (RM-08). En mode démo, les utilisateurs de démo n'existent pas en BD : tester les adresses avec un vrai compte Clerk.
- **Informations personnelles (US-26, #92) branchées sur la BD** : `InfosPersonnelles` (`/compte`) appelle `modifierInfosPersonnelles` (`src/lib/actions/compte.ts`), qui valide avec `validerInfosPersonnelles()` (`src/lib/infos-personnelles.ts`, pur, testé) et met à jour le prénom et le nom **chez Clerk aussi** (sinon le webhook `user.updated` remettrait les anciens); le téléphone n'existe que dans la BD. Le courriel se change dans `ModifierCourriel` avec l'API client de Clerk (code envoyé à la nouvelle adresse, `useReverification`), puis `synchroniserCourriel()` recopie dans la BD le courriel principal lu chez Clerk.
- **Historique des commandes (US-27, #93) branché sur la BD** : `listerCommandes()` (`src/lib/services/commandes.ts`) lit toutes les commandes de l'utilisateur, de la plus récente à la plus ancienne, avec `nombreProduits` (somme des quantités); `libelleStatutCommande()` (`src/lib/format.ts`) donne le libellé de chaque statut. Les commandes de démonstration ont été retirées de `donnees-demo.ts`.
- **Suppression des données (US-28, #95, #97) branchée sur la BD** : la section « Vos données personnelles » de `/compte` (`SupprimerCompte`) demande une confirmation, puis `supprimerMesDonnees` (`src/lib/actions/compte.ts`) supprime le compte Clerk et appelle `anonymiserUtilisateur()` (`src/lib/services/utilisateurs.ts`) : valeurs neutres de `donneesAnonymisees()` (`src/lib/anonymisation.ts`, pur, testé), `clerkId` vidé, `anonymiseLe` rempli, adresses et panier supprimés, commandes `EN_ATTENTE` annulées (stock remis), commandes conservées. Le webhook `user.deleted` de Clerk fait la même anonymisation en secours. Tant que #96 n'annule pas l'abonnement chez Stripe, la suppression est refusée si `abonnementEncoreFacture()` (`src/lib/abonnement.ts`).
- **Création de la commande (US-02, #59)** : « Payer ma commande » (`LivraisonEtPaiement`) appelle `creerCommande(adresseId)` (`src/lib/actions/commande.ts`). En une transaction : adresse du client revalidée (RM-03, RM-08), commande `EN_ATTENTE` précédente du client annulée et son stock remis (`libererReservation`), stock de chaque ligne réservé par un `updateMany` conditionnel (`reserverProduit`, RM-01; produits dans l'ordre des id), prix relus après le verrouillage (RM-12), commande et lignes copiées (RM-07) construites par `construireCommande()` (`src/lib/commande.ts`, pur, testé : même calcul des taxes et du seuil que le récapitulatif), `expireLe` = +30 min (RM-02). Le panier n'est vidé qu'au paiement (#63). Les exemplaires réservés par les commandes `EN_ATTENTE` du client comptent dans son stock disponible (`quantitesReservees`, `verifierQuantitePanier(produit, quantite, reserve)`). `libererReservation` (`src/lib/services/reservation.ts`) sert aussi à l'expiration (#64).
- **Session Stripe Checkout (US-02, #60)** : après la transaction, `creerCommande` appelle `creerSessionCheckout()` (`src/lib/services/checkout.ts`) : mode `payment`, lignes construites par `lignesCheckout()` (`src/lib/checkout.ts`, pur, testé) à partir de la copie en BD (une ligne par produit, TPS et TVQ en lignes séparées quand elles ne valent pas 0; la somme doit égaler `totalEnCents`, sinon rien n'est envoyé), `metadata.commandeId` (aussi sur le PaymentIntent et dans `client_reference_id`), `expires_at` = +31 min (minimum de Stripe : 30 min) recopié dans `Commande.expireLe`, retour sur `/panier?paiement=succes&session_id={CHECKOUT_SESSION_ID}` ou `?paiement=abandon` (origine lue dans l'en-tête `Origin`). Si Stripe refuse, la réservation est libérée tout de suite. Un 2e « Payer » annule la commande en attente précédente et expire sa session Stripe (`expirerSessionsCheckout()`), pour qu'elle ne puisse plus être payée. **Paiement confirmé (#63)** : le webhook `checkout.session.completed` (`src/lib/webhooks-stripe.ts`, lecture par `analyserSessionTerminee()`, `src/lib/paiement.ts`, pur, testé) passe la commande `EN_ATTENTE` à `PAYEE` (`payeeLe`, identifiants Stripe) et vide le panier; une commande déjà `ANNULEE` payée quand même est réservée de nouveau (`reserverDeNouveau()`) ou, s'il manque du stock, remboursée automatiquement (`REMBOURSEE`, RM-01). Après la transaction (`ctx.apres`), le même gestionnaire envoie le reçu au client (#72) et la copie au bénévole livreur (#73, `genererRecu(…, { pourLivreur: true })`, courriel du client ajouté si la commande n'a pas de téléphone), avec les clés d'idempotence Resend `recu-<id>` et `livraison-<id>` (#74). Ces envois passent par `envoyerCourrielsCommande()` (`src/lib/services/courriels-commande.ts`, #154), qui note chaque courriel parti dans `Commande.recuEnvoyeLe` et `Commande.livraisonEnvoyeeLe`; une commande `PAYEE` depuis plus de 5 minutes dont un courriel manque est listée dans « Courriels non envoyés » de `/admin` (`listerCourrielsNonEnvoyes()`, `CourrielsNonEnvoyes`), avec un bouton « Renvoyer » (`renvoyerCourrielsCommande`, message par `messageRenvoi()`, `src/lib/reprise-courriels.ts`, pur, testé). Au retour `?paiement=succes&session_id=…`, la popup de confirmation (#65) lit la commande par `obtenirCommandeDeSession()` (filtrée sur l'utilisateur) et indique « en cours de confirmation » si le webhook n'est pas encore arrivé. Le client est redirigé avec `window.location.assign(urlPaiement)`.
- **Limite des requêtes (ENF-04, #66)** : `creerCommande` (« Payer ma commande ») et `sAbonner` (« Je m'abonne! ») commencent par `requetePermise(action, utilisateurId)` (`src/lib/services/limite-requetes.ts`), qui compte l'appel dans la table `LimiteRequete` (une ligne par action, utilisateur et minute, incrément atomique `INSERT … ON CONFLICT`) et refuse au-delà de 10 requêtes par minute, en fenêtre glissante estimée (`limiteDepassee()`, `src/lib/limite-requetes.ts`, pur, testé), avec `MESSAGE_TROP_DE_REQUETES`. Si le compteur est illisible (ex. migration pas encore appliquée), la requête est permise et l'erreur journalisée. À ajouter à toute nouvelle action de paiement ou d'abonnement (ex. portail, #81).
- `src/lib/session.ts` — `obtenirSession()` renvoie `null` (invité) ou `{ utilisateur, estAbonne, estAdmin }` à partir de la session **Clerk**; `exigerAdministrateur()` envoie un invité à `/connexion` et un client à l'accueil. Le `layout` passe `connecte` au `Header` (« Mon compte » → `/compte` ou `/connexion`) et `estAdmin` au `Footer` (bouton « Administrer »).
- **Mode démo (développement seulement)** : `LMSQ_ETAT_DEMO=invite|client|abonne|admin` remplace la session Clerk par un utilisateur de `donnees-demo.ts` (`src/lib/mode-demo.ts`), pour voir les états remplis et `/admin` tant que les services ne lisent pas la base. Ignoré en production.

**Authentification Clerk :**
- `src/proxy.ts` (convention Next 16, anciennement `middleware.ts`) : `clerkMiddleware()` seulement. Comme le recommande Clerk, l'accès n'est pas vérifié selon l'adresse : **chaque page et chaque action vérifie la session côté serveur** (`obtenirSession()`, `exigerAdministrateur()`). `/panier` reste visible aux invités.
- `src/app/layout.tsx` : `<ClerkProvider>` en français et aux couleurs du site (`src/lib/apparence-clerk.ts`).
- `/connexion/[[...connexion]]` et `/inscription/[[...inscription]]` : composants `<SignIn/>` et `<SignUp/>` de Clerk (routes attrape-tout pour les étapes de Clerk). « Me déconnecter » est dans `/compte`.
- **Se connecter avec Jimmy du seed** (abonnement actif, commande n° 3) : s'inscrire avec `jimmy+clerk_test@exemple.com` (adresse de test de Clerk en développement : code de vérification `424242`, aucun courriel envoyé) et le prénom et le nom « Jimmy Gagnon ». `synchroniserUtilisateur()` relie le compte à la fiche du seed par le courriel et y recopie le prénom et le nom de Clerk. Après un nouveau seed, il suffit de se reconnecter : aucune fiche n'a plus le `clerkId` du compte, donc la fiche du seed est reliée de nouveau par le courriel.
- `src/lib/utilisateur.ts` : `utilisateurCourant()` lit la fiche `Utilisateur` par `clerkId` et la crée si elle n'existe pas encore (secours au webhook, ex. en local).
- `src/app/api/webhooks/clerk/route.ts` : webhook signé (`user.created`, `user.updated`) → `synchroniserUtilisateur()` (`src/lib/services/utilisateurs.ts`), qui ne crée qu'une fiche par compte et lie une fiche existante sans `clerkId` ayant le même courriel.
- **Abonnement Amis du Rûcher (US-11, #78)** : « Je m'abonne! » (`BoutonAbonnement`, `/amis-du-rucher`; un invité est envoyé à `/connexion?redirect_url=/amis-du-rucher`) appelle `sAbonner()` (`src/lib/actions/abonnement.ts`), puis `creerSessionAbonnement()` (`src/lib/services/abonnement.ts`) : refus si déjà abonné en BD (`ACTIF`, `EN_RETARD`, `IMPAYE`) **ou** chez Stripe (le webhook de #79 peut tarder), décision par `refusAbonnement()` (`src/lib/abonnement-checkout.ts`, pur, testé); une seule demande à la fois par utilisateur (ligne `Utilisateur` verrouillée par `SELECT … FOR UPDATE` pendant les appels à Stripe), refus en mode démo (fiche absente); client Stripe vérifié ou créé et enregistré dans `Utilisateur.stripeCustomerId` (`obtenirClientStripe()`, `src/lib/services/client-stripe.ts` : un client introuvable, d'un autre compte Stripe ou d'un autre mode, est oublié; `creerSessionCheckout` des commandes utilise aussi `clientStripeExistant()`); abonnements `incomplete` annulés et sessions d'abonnement encore ouvertes expirées; taxes RM-17 avec le prix mensuel (`PRIX_AMIS_EN_CENTS`) comme montant : au-dessus du seuil, les TaxRate `STRIPE_TAXE_TPS` et `STRIPE_TAXE_TVQ` sont ajoutés à la ligne (`tauxTaxesAbonnement()`), fixés pour toute la durée de l'abonnement; `metadata.utilisateurId` sur la session et l'abonnement (pour #79); retour sur `/amis-du-rucher?abonnement=succes&session_id={CHECKOUT_SESSION_ID}|abandon` (popups; remerciement seulement si `sessionAbonnementPayee()` confirme un abonnement payé de l'utilisateur connecté). Le client Stripe suit le nom et le courriel modifiés dans « Mon compte » (`mettreAJourClientStripe()`) et est supprimé à la suppression du compte (`anonymiserUtilisateur()`, US-28), qui est refusée tant que Stripe a un abonnement ouvert. L'abonnement n'est enregistré en BD que par le webhook (#79, voir plus bas). `origineDuSite()` est dans `src/lib/origine.ts`.
- **Enregistrement de l'abonnement (US-11, #79)** : `checkout.session.completed` (mode `subscription`) et `invoice.paid` (`src/lib/webhooks-stripe.ts`) relisent l'abonnement chez Stripe et enregistrent son état actuel (`synchroniserAbonnement`), donc l'ordre d'arrivée des événements ne change rien. Traduction par `donneesAbonnement()` (`src/lib/abonnement-stripe.ts`, pur, testé) : statut Stripe → `StatutAbonnement`, `stripePriceId` et `finPeriodeCourante` lus sur le même élément de l'abonnement (celui de `STRIPE_PRICE_AMIS`), `annuleFinPeriode`, `graceJusquA` remis à null quand l'abonnement redevient `ACTIF`. Utilisateur retrouvé par `metadata.utilisateurId`, sinon `stripeCustomerId`. Une seule ligne par utilisateur : un autre abonnement ne la remplace que s'il est ouvert (`decisionEnregistrement()`), pour qu'un vieil événement d'un abonnement annulé n'efface pas un réabonnement; la ligne `Utilisateur` est verrouillée (`SELECT … FOR UPDATE`) avant cette décision. Les transactions des webhooks ont un délai de 15 s (appels à Stripe dans la transaction). Reçu au premier paiement (variante de bienvenue, `subscription_create`) et à chaque renouvellement (`subscription_cycle`), jamais pour une facture à 0 $ ou une autre raison (`recuAbonnement()`; `genererRecuAbonnement()`, `src/lib/courriels/recu-abonnement.ts`). Le site envoie tous les reçus (commandes et abonnement); ceux de Stripe (**Successful payments**) restent désactivés, pour qu'un client ne reçoive jamais deux reçus pour le même paiement, mais l'avis de remboursement de Stripe (**Refunds**) reste activé : le site n'en envoie pas (`docs/stripe.md`, section 7).
- Le bouton « Gérer mon abonnement » n'a pas encore d'action (#81); « Payer ma commande » crée la commande (#59) puis la session Stripe Checkout et redirige vers Stripe (#60). Les popups de retour de paiement s'affichent sur `/panier?paiement=succes&session_id=…` (confirmation, #65) et `/panier?paiement=abandon&commande=<numéro>` (`cancel_url`) : Stripe garde le client sur sa page après un refus de carte, donc au retour `etatPaiementNonFinalise()` (`src/lib/services/checkout.ts`) lit la dernière erreur de paiement de la session et affiche « Carte refusée » avec le motif (`messageRefus()`, `src/lib/refus.ts`, pur, testé, #68) ou « Paiement abandonné » avec l'heure de fin de réservation (`formaterHeure()`). Le webhook `checkout.session.expired` (#64) annule la commande `EN_ATTENTE` et remet son stock (`libererReservation`).
- Composants partagés dans `src/app/components/` : `Banniere`, `Formulaire`, `BoiteMessages`, `SelecteurQuantite`, `Popup`, `ChampsAdresse`, `AjoutPanier`.

**Bouton d'accessibilité pour la taille du texte :** `Header` ajoute/retire la classe `texte-gros` sur `<html>`; `globals.css` agrandit les polices sous `html.texte-gros`.

**Couche base de données (en cours) :**
- `src/lib/prisma.ts` — `PrismaClient` singleton avec l'adaptateur `PrismaPg`, mis en cache sur `globalThis` hors production, marqué `import "server-only"` (ne l'importer que depuis des Server Components / server actions / route handlers, jamais depuis un composant `"use client"` comme `Header`).
- `prisma.config.ts` — configuration Prisma 7 : lit `DATABASE_URL_UNPOOLED` (sinon `DATABASE_URL`) depuis `.env` via `dotenv/config`, pour la ligne de commande seulement; l'URL de la source de données est définie ici, pas dans `schema.prisma`.
- `prisma/schema.prisma` contient le modèle de données (11 modèles, 6 énumérations, noms en français) décrit dans `docs/classes.md` et à la section 9 de `docs/cahier-des-charges.md`; il utilise le générateur `prisma-client-js` (`.gitignore` prévoit déjà `/src/generated/prisma` pour le nouveau générateur `prisma-client`). Toute modification du schéma doit être reportée dans ces deux documents.

## Tableau de projet

Les tâches sont des **issues GitHub** du dépôt, suivies dans le tableau GitHub Projects **LMSQ** : https://github.com/users/Grindy/projects/7 (statuts Backlog → Ready → In progress → In review → Done, champs Priority et Size). Pour lister, créer, modifier, faire progresser ou fermer une tâche, utiliser le skill `/tableau` (`.claude/skills/tableau/SKILL.md`), qui contient les identifiants du tableau et les commandes `gh`. Mettre `Closes #N` dans la description des PR.

**Assignation (obligatoire) :** chaque fois qu'une tâche change de colonne parce qu'un membre y travaille (Ready, In progress, In review, Done), l'assigner au compte GitHub de ce membre (`gh issue edit N --add-assignee @me`, `@me` = compte connecté à `gh`), pour savoir qui a travaillé sur quelle fonctionnalité. On ajoute l'assigné sans retirer les autres : plusieurs membres peuvent avoir travaillé sur la même tâche.

## PR ouvertes qui touchent les mêmes fichiers (obligatoire)

Avant de modifier un fichier (et de nouveau avant un commit ou l'ouverture d'une PR), vérifier si une PR ouverte d'un membre de l'équipe modifie déjà ce fichier :

```bash
gh pr list --repo Grindy/LeMiel-sur-Quevillon --state open \
  --json number,title,author,headRefName,files \
  --jq '.[] | {number, title, auteur: .author.login, branche: .headRefName, fichiers: [.files[].path]}'
```

Ignorer la PR de la branche courante. Si une autre PR touche un fichier visé :

1. Lire ses changements (`gh pr diff N`) et en tenir compte : ne pas réintroduire du code qu'elle retire ou déplace (fichier supprimé ou renommé, prop ou type retiré, etc.), réutiliser ce qu'elle ajoute plutôt que le dupliquer, et ne pas défaire ses choix sans en parler.
2. Si le travail dépend de cette PR, créer la branche à partir de la sienne (`git checkout -b <nouvelle-branche> <branche-de-la-PR>`) et ouvrir la PR avec `--base <branche-de-la-PR>` (GitHub la redirige vers `main` quand la première est fusionnée et sa branche supprimée). Sinon, partir de `main` et limiter les changements aux parties du fichier que l'autre PR ne touche pas.
3. Le signaler à l'utilisateur avant de commencer (numéro de la PR, fichiers en commun, approche choisie) et l'indiquer dans la description de la PR (« Dépend de #N » ou « Touche aussi des fichiers de #N »).

`docs/journal-ia.md` est presque toujours touché : ajouter sa ligne à la fin quand même, mais prévenir qu'un conflit est probable si une autre PR ouverte y ajoute aussi une ligne.

## Journal d'utilisation de l'IA (obligatoire)

Chaque session de travail avec une IA doit être consignée dans `docs/journal-ia.md`, **avant de terminer la tâche** (et avant tout commit qui inclut le travail de la session). Ajouter une ligne par demande significative au tableau du journal, avec les colonnes :

| Colonne | Contenu |
|---|---|
| Date | AAAA-MM-JJ |
| Membre | Le membre de l'équipe qui a fait la demande (nom de l'utilisateur git) |
| Outil | L'outil et le modèle (ex. Claude Code, Opus 5.5) |
| Demande | Ce qui a été demandé, en une ou deux phrases |
| Gardé | Ce qui a été produit et conservé |
| Corrigé et pourquoi | Ce que le membre a refusé, modifié ou tranché, et la raison; « — » si rien |
| Vérification | Comment le résultat a été vérifié (commande exécutée, relecture, test) et par qui |

Règles :
- Ne consigner que les demandes qui produisent ou modifient un livrable (code, schéma, documents du projet). Les petits diagnostics, questions ponctuelles et problèmes d'environnement local (ex. extension VS Code) ne sont pas consignés.
- Ne jamais inventer une vérification : n'écrire que ce qui a réellement été exécuté ou confirmé par le membre.
- Ne pas réécrire ni supprimer les entrées existantes; seulement en ajouter.
- Les entrées sont en ordre chronologique, la plus récente en bas.

## Environnement

`.env` (ignoré par git) doit définir :
- `DATABASE_URL` : chaîne de connexion Postgres; pour Neon, inclure `?sslmode=require`. Le site l'utilise (`src/lib/prisma.ts`) : pour Neon, l'adresse du pooler (`-pooler` dans le nom d'hôte).
- `DATABASE_URL_UNPOOLED` : adresse **directe** de la même base (Neon → Connect, sans « Connection pooling »), utilisée seulement par la ligne de commande de Prisma (`prisma.config.ts` : `migrate`, `studio`). À travers le pooler, le verrou de migration de Prisma (`pg_advisory_lock(72707369)`) peut rester pris par une connexion du pooler et faire échouer les migrations suivantes (P1002). Sans cette variable, `DATABASE_URL` est utilisée.
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` et `CLERK_SECRET_KEY` : clés de l'application Clerk (Configure → API keys). Obligatoires : le site ne démarre pas sans elles. Les clés de développement se partagent en privé dans l'équipe, jamais dans Git.
- `CLERK_WEBHOOK_SIGNING_SECRET` : secret du webhook de Clerk (Configure → Webhooks), quand le webhook est configuré (déploiement).
- `BLOB_READ_WRITE_TOKEN` : jeton du store Vercel Blob des photos de produits (`src/lib/services/images.ts`, #45); ajouté par Vercel quand le store est lié au projet. Sans jeton, le formulaire produit refuse les photos avec un message (le produit peut être enregistré sans photo). Les URL `*.public.blob.vercel-storage.com/produits/**` sont permises dans `next.config.ts`, qui accepte aussi des envois de server actions de 5 Mo (photo de 4 Mo au plus).
- `SEUIL_TAXES_CENTS` (facultatif) : seuil de RM-17 en cents, 3000000 = 30 000 $ par défaut.
- `LMSQ_ETAT_DEMO` (facultatif, développement) : voir le mode démo.
- `STRIPE_SECRET_KEY` : clé secrète de **test** de Stripe (Developers → API keys, `sk_test_…`); `src/lib/stripe.ts` refuse une autre clé hors production. Client : `stripe()` (`server-only`, créé au premier appel), version d'API fixée par `VERSION_API_STRIPE`.
- `STRIPE_WEBHOOK_SECRET` : secret de signature des webhooks (`whsec_…`). En local, celui qu'affiche `npm run stripe:ecouter` (Stripe CLI installée; la clé de `.env` lui est passée, donc `stripe login` n'est pas nécessaire et le compte est toujours le bon); en déploiement, celui de l'endpoint créé dans Stripe → Webhooks.
- `STRIPE_PRICE_AMIS` : identifiant du prix de l'abonnement « Amis du Rûcher » (`price_…`, 3,00 $ CAD par mois avant taxes, sans essai), affiché par `npm run stripe:prix-amis`. Chaque compte Stripe de test a le sien : relancer le script avec sa propre clé (il retrouve le prix par sa `lookup_key` et n'en crée pas un deuxième).
- `STRIPE_TAXE_TPS` et `STRIPE_TAXE_TVQ` : identifiants des taux de taxes de l'abonnement (`txr_…`, #78), affichés par `npm run stripe:taxes` (retrouvés par leur métadonnée `cle`, pas de doublon). Obligatoires seulement quand le seuil de RM-17 est dépassé : l'abonnement est alors refusé s'ils manquent.
- `STRIPE_PORTAIL_CONFIG` : identifiant de la configuration du portail client (`bpc_…`, #80), affiché par `npm run stripe:portail`. Le portail permet de changer la carte, d'annuler à la fin de la période payée sans remboursement (RM-09) et de voir les factures; pas de changement de plan ni de courriel ou d'adresse chez Stripe. Chaque compte de test a la sienne; relancer le script réapplique les réglages de `scripts/configurer-portail-stripe.ts` sans en créer une deuxième.

Procédure de configuration de Stripe pour l'équipe (clé, prix, portail, webhooks, relances, cartes de test, déploiement) : `docs/stripe.md`, à tenir à jour quand un script ou une variable Stripe change. Relances des paiements d'abonnement (#84, tableau de bord seulement, pas d'API) : Smart Retries 8 essais en 1 semaine (= grâce de 7 jours, RM-05), puis abonnement **annulé** (`customer.subscription.deleted` → `ANNULE`); courriel d'échec de Stripe désactivé, car le site envoie le sien (#83). Événements déjà traités par `src/lib/webhooks-stripe.ts` : `charge.refunded` (#88, RM-04) passe la commande `PAYEE` à `REMBOURSEE` sans remise en stock, seulement pour un remboursement total (`analyserRemboursement()`, `src/lib/remboursement.ts`, pur, testé); la commande est retrouvée par `stripePaymentIntentId` ou `metadata.commandeId`.

Courriels (`src/lib/courriel.ts`, Resend) : `RESEND_API_KEY` (sans clé en développement, les courriels sont affichés dans la console; obligatoire en production), `COURRIEL_EXPEDITEUR` (facultatif, « Nom <adresse> »; par défaut `onboarding@resend.dev`) et `COURRIEL_LIVRAISON` (adresse du bénévole livreur, #73). Sans domaine vérifié dans Resend, les courriels ne peuvent être envoyés qu'à l'adresse du propriétaire du compte Resend.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
