// Envoie un courriel d'essai pour vérifier la configuration de Resend (#70).
// Usage :
//   npm run courriel:essai [-- adresse@exemple.com]          courriel simple
//   npm run courriel:essai -- --recu [adresse@exemple.com]   reçu de commande de démonstration (#71)
// Destinataire par défaut : COURRIEL_LIVRAISON. Sans domaine vérifié dans Resend, seule l'adresse
// du propriétaire du compte Resend peut recevoir les courriels.
//
// Lancé avec la condition « react-server » pour pouvoir importer un module marqué « server-only ».

import "dotenv/config";
import { envoyerCourriel } from "../src/lib/courriel";
import { genererRecu } from "../src/lib/courriels/recu";

// Commande de la maquette (popup de confirmation) : 60,00 $ + TPS 0,40 $ + TVQ 0,80 $ = 61,20 $
function recuDeDemonstration(destinataire: string) {
  const maintenant = new Date();
  return genererRecu(
    {
      numero: 12,
      livraisonNom: "Mammy McBee",
      livraisonTelephone: "819-555-0123",
      livraisonLigne1: "15 rue des Pommiers",
      livraisonLigne2: null,
      livraisonVille: "Lebel-sur-Quévillon",
      livraisonCodePostal: "J0Y 1X0",
      sousTotalEnCents: 6000,
      rabaisEnCents: 0,
      tpsEnCents: 40,
      tvqEnCents: 80,
      totalEnCents: 6120,
      creeLe: maintenant,
      payeeLe: maintenant,
      lignes: [
        { nomProduit: "Miel brut", formatProduit: "500 g", saison: "ETE", annee: 2026, quantite: 1, prixUnitaireEnCents: 1200 },
        { nomProduit: "Miel brut", formatProduit: "1 kg", saison: "AUTOMNE", annee: 2026, quantite: 2, prixUnitaireEnCents: 2000 },
        { nomProduit: "Bonbons au miel", formatProduit: "20 mcx", saison: "ETE", annee: 2026, quantite: 1, prixUnitaireEnCents: 800 },
      ],
    },
    { prenom: "Lynda", courriel: destinataire },
  );
}

async function main() {
  const arguments_ = process.argv.slice(2);
  const recu = arguments_.includes("--recu");
  const destinataire = arguments_.find((a) => a !== "--recu") ?? process.env.COURRIEL_LIVRAISON;
  if (!destinataire) {
    throw new Error(
      "Indiquez un destinataire : npm run courriel:essai -- vous@exemple.com, ou définissez COURRIEL_LIVRAISON.",
    );
  }

  const contenu = recu
    ? recuDeDemonstration(destinataire)
    : {
        sujet: "Essai — Le-Miel-sur-Quévillon",
        html: "<p>Bonjour!</p><p>Ce courriel confirme que l'envoi par Resend fonctionne pour <strong>Le-Miel-sur-Quévillon</strong>.</p>",
        texte: "Bonjour!\n\nCe courriel confirme que l'envoi par Resend fonctionne pour Le-Miel-sur-Quévillon.",
      };

  const resultat = await envoyerCourriel({ a: destinataire, ...contenu });

  console.log(
    resultat.mode === "envoye"
      ? `Courriel « ${contenu.sujet} » envoyé à ${destinataire} (identifiant Resend : ${resultat.id}).`
      : "RESEND_API_KEY absente : le courriel a été affiché ci-dessus au lieu d'être envoyé.",
  );
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
