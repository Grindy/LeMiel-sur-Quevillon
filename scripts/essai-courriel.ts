// Envoie un courriel d'essai pour vérifier la configuration de Resend (#70).
// Usage : npm run courriel:essai [-- adresse@exemple.com]
// Destinataire par défaut : COURRIEL_LIVRAISON. Sans domaine vérifié dans Resend, seule l'adresse
// du propriétaire du compte Resend peut recevoir les courriels.
//
// Lancé avec la condition « react-server » pour pouvoir importer un module marqué « server-only ».

import "dotenv/config";
import { envoyerCourriel } from "../src/lib/courriel";

async function main() {
  const destinataire = process.argv[2] ?? process.env.COURRIEL_LIVRAISON;
  if (!destinataire) {
    throw new Error(
      "Indiquez un destinataire : npm run courriel:essai -- vous@exemple.com, ou définissez COURRIEL_LIVRAISON.",
    );
  }

  const resultat = await envoyerCourriel({
    a: destinataire,
    sujet: "Essai — Le-Miel-sur-Quévillon",
    html: "<p>Bonjour!</p><p>Ce courriel confirme que l'envoi par Resend fonctionne pour <strong>Le-Miel-sur-Quévillon</strong>.</p>",
    texte: "Bonjour!\n\nCe courriel confirme que l'envoi par Resend fonctionne pour Le-Miel-sur-Quévillon.",
  });

  console.log(
    resultat.mode === "envoye"
      ? `Courriel envoyé à ${destinataire} (identifiant Resend : ${resultat.id}).`
      : "RESEND_API_KEY absente : le courriel a été affiché ci-dessus au lieu d'être envoyé.",
  );
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
