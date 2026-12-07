---
name: tableau
description: Gérer les tâches du tableau GitHub Projects « LMSQ » (Grindy/projects/7) — lister, créer, modifier, faire progresser (changer le statut) ou fermer une tâche/issue. Utiliser dès qu'on parle de tâche, tableau, backlog, issue, priorité, « mettre en cours », « faire avancer » ou « fermer une tâche ».
---

# Tableau de projet LMSQ

Les tâches du projet sont des **issues GitHub** du dépôt `Grindy/LeMiel-sur-Quevillon`, ajoutées au tableau **LMSQ** : https://github.com/users/Grindy/projects/7

Toutes les opérations passent par la CLI `gh` (compte connecté avec le scope `project`).

## Identifiants

| Élément | ID |
|---|---|
| Projet LMSQ (numéro 7, propriétaire `Grindy`) | `PVT_kwHOAGO8N84BoTJW` |
| Champ **Status** | `PVTSSF_lAHOAGO8N84BoTJWzhmz49s` |
| Champ **Priority** | `PVTSSF_lAHOAGO8N84BoTJWzhmz5D4` |
| Champ **Size** | `PVTSSF_lAHOAGO8N84BoTJWzhmz5D8` |
| Champ **Estimate** (nombre) | `PVTF_lAHOAGO8N84BoTJWzhmz5EE` |
| Champ **Start date** (date) | `PVTF_lAHOAGO8N84BoTJWzhmz5EI` |
| Champ **Target date** (date) | `PVTF_lAHOAGO8N84BoTJWzhmz5EQ` |

Options des champs à sélection unique :

| Status | ID | Priority | ID | Size | ID |
|---|---|---|---|---|---|
| Backlog | `f75ad846` | P0 | `79628723` | XS | `6c6483d2` |
| Ready | `61e4505c` | P1 | `0a877460` | S | `f784b110` |
| In progress | `47fc9ee4` | P2 | `da944a9c` | M | `7515a9f1` |
| In review | `df73e18b` | | | L | `817d0097` |
| Done | `98236657` | | | XL | `db339eb2` |

Si une commande échoue à cause d'un ID invalide (champ ou option modifié sur le tableau), rafraîchir avec :

```bash
gh project field-list 7 --owner Grindy --format json
```

puis mettre à jour ce fichier.

Membres (pour `--assignee`) : `Grindy`, `LordEddine`, `powemetal`, `clementlaflamme`.

## Recettes

Dans les exemples : `PROJET=PVT_kwHOAGO8N84BoTJW`, `STATUS=PVTSSF_lAHOAGO8N84BoTJWzhmz49s`.

### Lister les tâches

```bash
gh project item-list 7 --owner Grindy --limit 200 --format json \
  --jq '.items[] | {id, numero: .content.number, titre: .title, status, priority, size, assignees}'
gh issue list --repo Grindy/LeMiel-sur-Quevillon --state open
```

### Retrouver l'ID d'élément du tableau d'une issue

```bash
gh project item-list 7 --owner Grindy --limit 200 --format json \
  --jq '.items[] | select(.content.number == N) | .id'
```

### Créer une tâche

1. Créer l'issue :
   ```bash
   gh issue create --repo Grindy/LeMiel-sur-Quevillon \
     --title "feat: titre court" --body "Description, critères d'acceptation…" \
     [--label enhancement] [--assignee Grindy]
   ```
2. L'ajouter au tableau et récupérer l'ID d'élément :
   ```bash
   gh project item-add 7 --owner Grindy --url <URL_ISSUE> --format json --jq '.id'
   ```
3. Mettre le statut (Backlog par défaut) et, si fournis, la priorité et la taille :
   ```bash
   gh project item-edit --project-id $PROJET --id <ITEM_ID> --field-id $STATUS --single-select-option-id f75ad846
   gh project item-edit --project-id $PROJET --id <ITEM_ID> --field-id PVTSSF_lAHOAGO8N84BoTJWzhmz5D4 --single-select-option-id <PRIORITY>
   gh project item-edit --project-id $PROJET --id <ITEM_ID> --field-id PVTSSF_lAHOAGO8N84BoTJWzhmz5D8 --single-select-option-id <SIZE>
   ```

### Modifier une tâche

- Contenu de l'issue : `gh issue edit N --repo Grindy/LeMiel-sur-Quevillon --title … --body … --add-label … --remove-label … --add-assignee … --remove-assignee …`
- Champs du tableau : `gh project item-edit --project-id $PROJET --id <ITEM_ID> --field-id <CHAMP> ...`
  - sélection : `--single-select-option-id <OPTION>`
  - Estimate : `--number 3`
  - dates : `--date 2026-12-15`
  - effacer une valeur : `--clear`

### Faire progresser une tâche

Changer le Status selon le flux **Backlog → Ready → In progress → In review → Done** :

```bash
gh project item-edit --project-id $PROJET --id <ITEM_ID> --field-id $STATUS --single-select-option-id <STATUT>
gh issue edit N --repo Grindy/LeMiel-sur-Quevillon --add-assignee @me
```

**Toujours** assigner la tâche au membre qui la fait progresser (voir Conventions). `@me` est le compte connecté à `gh` (`gh api user --jq .login`); si le travail est fait pour un autre membre, utiliser son login (voir Membres).

### Fermer une tâche

```bash
gh issue close N --repo Grindy/LeMiel-sur-Quevillon --comment "Résumé de ce qui a été fait"
gh project item-edit --project-id $PROJET --id <ITEM_ID> --field-id $STATUS --single-select-option-id 98236657
```

Une PR qui contient `Closes #N` dans sa description ferme l'issue automatiquement à la fusion; vérifier ensuite que le Status est bien à Done.

## Conventions

- Titres et descriptions en **français**; titres préfixés comme les commits (`feat:`, `fix:`, `docs:`, `chore:`).
- Nouvelle tâche → **Backlog**, sauf indication contraire.
- Au début d'un travail sur une tâche → **In progress**; quand la PR est ouverte → **In review** et mettre `Closes #N` dans la description de la PR; à la fusion → **Done**.
- **Assignation (obligatoire)** : à chaque changement de colonne lié au travail d'un membre (Ready, In progress, In review, Done), ajouter ce membre aux assignés de l'issue (`--add-assignee`, jamais `--remove-assignee` sans demande), pour savoir qui a travaillé sur quelle fonctionnalité. Indiquer l'assigné dans la réponse à l'utilisateur.
- Toujours confirmer avec l'utilisateur avant de fermer une tâche qui n'a pas de PR fusionnée.
- Ne jamais supprimer un élément (`gh project item-delete`, `gh issue delete`) sans demande explicite.
- Après une création ou modification, donner à l'utilisateur le numéro et le lien de l'issue.
