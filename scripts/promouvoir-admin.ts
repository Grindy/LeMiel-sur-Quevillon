// Donne (ou retire) le rôle ADMINISTRATEUR à un compte (RM-08, #42).
// Usage :
//   npm run admin:promouvoir -- courriel@exemple.com             rend le compte administrateur
//   npm run admin:promouvoir -- courriel@exemple.com --retirer   le remet client
// Le compte doit déjà exister dans la table Utilisateur : se connecter une fois sur le site avec
// Clerk crée la fiche (utilisateurCourant, webhook).
//
// Lancé avec la condition « react-server » pour pouvoir importer src/lib/prisma.ts (« server-only »).

import "dotenv/config";
import { prisma } from "../src/lib/prisma";

async function main() {
  const args = process.argv.slice(2);
  const retirer = args.includes("--retirer");
  const courriel = args.find((a) => !a.startsWith("--"))?.trim().toLowerCase();

  if (!courriel) {
    console.error("Usage : npm run admin:promouvoir -- courriel@exemple.com [--retirer]");
    process.exitCode = 1;
    return;
  }

  const utilisateur = await prisma.utilisateur.findFirst({
    where: { courriel: { equals: courriel, mode: "insensitive" } },
  });
  if (!utilisateur) {
    console.error(`Aucun compte avec le courriel ${courriel}. Connectez-vous d'abord une fois sur le site.`);
    process.exitCode = 1;
    return;
  }

  const role = retirer ? "CLIENT" : "ADMINISTRATEUR";
  await prisma.utilisateur.update({ where: { id: utilisateur.id }, data: { role } });
  console.log(`${utilisateur.prenom} ${utilisateur.nom} (${utilisateur.courriel}) a maintenant le rôle ${role}.`);
}

main()
  .catch((erreur) => {
    console.error(erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
