"use client";

import { useReverification, useUser } from "@clerk/nextjs";
import { isClerkAPIResponseError, isReverificationCancelledError } from "@clerk/nextjs/errors";
import type { EmailAddressResource } from "@clerk/nextjs/types";
import type { FormEvent } from "react";
import { useState } from "react";
import { synchroniserCourriel } from "@/lib/actions/compte";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "../components/BoiteMessages";

// Changement de courriel (US-26, #92) : Clerk envoie un code à la nouvelle adresse, et elle ne remplace
// l'ancienne qu'une fois le code vérifié. Ensuite, synchroniserCourriel() recopie dans la BD le
// courriel lu chez Clerk. Si Clerk demande de confirmer l'identité (revérification d'une action
// sensible), useReverification ouvre sa fenêtre puis reprend l'opération.
export default function ModifierCourriel({ courrielActuel }: { courrielActuel: string }) {
  const { user } = useUser();
  const [adresse, setAdresse] = useState<EmailAddressResource | null>(null);
  const [etat, setEtat] = useState<EtatAction>(null);
  const [enCours, setEnCours] = useState(false);

  const creerCourriel = useReverification((courriel: string) => user!.createEmailAddress({ email: courriel }));
  const definirPrincipal = useReverification((id: string) => user!.update({ primaryEmailAddressId: id }));
  const supprimerCourriel = useReverification((ressource: EmailAddressResource) => ressource.destroy());

  // Exécute une étape et affiche son erreur dans la boîte de messages
  async function executer(etape: () => Promise<void>) {
    setEnCours(true);
    setEtat(null);
    try {
      await etape();
    } catch (erreur) {
      setEtat({ ok: false, message: messageErreur(erreur) });
    } finally {
      setEnCours(false);
    }
  }

  // Étape 1 : ajouter la nouvelle adresse au compte Clerk et y envoyer un code
  function envoyerCode(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const courriel = String(new FormData(evenement.currentTarget).get("courriel") ?? "").trim().toLowerCase();

    void executer(async () => {
      if (!user) throw new Error("non connecté");
      if (courriel === courrielActuel.toLowerCase()) {
        setEtat({ ok: false, message: "C'est déjà le courriel de votre compte." });
        return;
      }
      // Une tentative abandonnée a pu laisser l'adresse (non vérifiée) dans le compte : on la reprend
      const existante = user.emailAddresses.find((a) => a.emailAddress.toLowerCase() === courriel);
      const nouvelle = existante ?? (await creerCourriel(courriel));
      await nouvelle.prepareVerification({ strategy: "email_code" });
      setAdresse(nouvelle);
      setEtat({ ok: true, message: `Un code de vérification a été envoyé à ${courriel}.` });
    });
  }

  // Étape 2 : vérifier le code, faire de l'adresse le courriel principal, retirer l'ancienne
  function verifierCode(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const code = String(new FormData(evenement.currentTarget).get("code") ?? "").trim();

    void executer(async () => {
      if (!user || !adresse) throw new Error("non connecté");
      const verifiee = await adresse.attemptVerification({ code });
      if (verifiee.verification.status !== "verified") {
        setEtat({ ok: false, message: "Le code est incorrect." });
        return;
      }

      const ancienne = user.primaryEmailAddress;
      await definirPrincipal(verifiee.id);
      // L'ancienne adresse ne doit plus permettre de se connecter
      if (ancienne && ancienne.id !== verifiee.id) await supprimerCourriel(ancienne);

      setAdresse(null);
      setEtat(await synchroniserCourriel());
    });
  }

  function annuler() {
    setAdresse(null);
    setEtat(null);
  }

  return (
    <div className="bloc-formulaire">
      <h3 className="titre-section">Modifier le courriel :</h3>

      {adresse ? (
        <form key="code" onSubmit={verifierCode} className="bloc-ambre formulaire-simple" aria-busy={enCours}>
          <label className="champ">
            Code reçu à {adresse.emailAddress}
            <input name="code" inputMode="numeric" autoComplete="one-time-code" required />
          </label>
          <div className="rangee-boutons">
            <button type="button" className="btn-action" onClick={annuler} disabled={enCours}>
              Annuler
            </button>
            <button type="submit" className="btn-action" disabled={enCours}>
              Vérifier
            </button>
          </div>
        </form>
      ) : (
        <form key="courriel" onSubmit={envoyerCode} className="bloc-ambre formulaire-simple" aria-busy={enCours}>
          <label className="champ">
            Nouveau courriel
            <input name="courriel" type="email" autoComplete="email" required />
          </label>
          <p className="petit-texte">
            Votre courriel actuel ({courrielActuel}) reste en place tant que le nouveau n&apos;est pas
            vérifié.
          </p>
          <button type="submit" className="btn-action" disabled={enCours}>
            Envoyer le code
          </button>
        </form>
      )}

      <BoiteMessages etat={etat} />
    </div>
  );
}

// Messages de Clerk (en anglais) traduits pour les cas courants
function messageErreur(erreur: unknown): string {
  if (isReverificationCancelledError(erreur)) return "Modification annulée.";
  if (isClerkAPIResponseError(erreur)) {
    switch (erreur.errors[0]?.code) {
      case "form_identifier_exists":
        return "Ce courriel est déjà utilisé par un autre compte.";
      case "form_param_format_invalid":
        return "Le courriel est invalide.";
      case "form_code_incorrect":
        return "Le code est incorrect.";
      case "verification_expired":
        return "Le code a expiré. Annulez et demandez un nouveau code.";
      case "verification_failed":
        return "Trop de tentatives. Annulez et demandez un nouveau code.";
    }
  }
  console.error("Changement de courriel impossible :", erreur);
  return "Le courriel n'a pas pu être modifié. Veuillez réessayer.";
}
