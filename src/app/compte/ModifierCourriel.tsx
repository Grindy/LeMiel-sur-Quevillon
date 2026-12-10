"use client";

import { useReverification, useSession, useUser } from "@clerk/nextjs";
import { isClerkAPIResponseError, isReverificationCancelledError } from "@clerk/nextjs/errors";
import type { EmailAddressResource, SessionVerificationLevel } from "@clerk/nextjs/types";
import type { FormEvent } from "react";
import { useState } from "react";
import { synchroniserCourriel } from "@/lib/actions/compte";
import type { EtatAction } from "@/lib/actions/etat";
import BoiteMessages from "../components/BoiteMessages";

// Changement de courriel (US-26, #92) : Clerk envoie un code à la nouvelle adresse, et elle ne remplace
// l'ancienne qu'une fois le code vérifié. Ensuite, synchroniserCourriel() recopie dans la BD le
// courriel lu chez Clerk. Si Clerk demande de confirmer l'identité (revérification d'une action
// sensible), la confirmation se fait dans la page, au même endroit que le code du nouveau courriel
// (code envoyé au courriel actuel, ou mot de passe), plutôt que dans la fenêtre de Clerk; l'opération
// reprend ensuite d'elle-même.
type Confirmation = {
  strategie: "email_code" | "password";
  destination: string | null; // courriel (masqué par Clerk) qui reçoit le code
  terminer: () => void; // reprend l'opération de Clerk
  abandonner: () => void; // annule l'opération (ReverificationCancelledError)
};

export default function ModifierCourriel({ courrielActuel }: { courrielActuel: string }) {
  const { user } = useUser();
  const { session } = useSession();
  const [adresse, setAdresse] = useState<EmailAddressResource | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [etat, setEtat] = useState<EtatAction>(null);
  const [enCours, setEnCours] = useState(false);
  const [confirmationEnCours, setConfirmationEnCours] = useState(false);

  const options = {
    onNeedsReverification: ({ complete, cancel, level }: { complete: () => void; cancel: () => void; level: SessionVerificationLevel | undefined }) => {
      void demarrerConfirmation(level ?? "first_factor", complete, cancel);
    },
  };
  const creerCourriel = useReverification((courriel: string) => user!.createEmailAddress({ email: courriel }), options);
  const definirPrincipal = useReverification((id: string) => user!.update({ primaryEmailAddressId: id }), options);
  const supprimerCourriel = useReverification((ressource: EmailAddressResource) => ressource.destroy(), options);

  // Clerk demande de confirmer l'identité : un code est envoyé au courriel actuel (sinon le mot de
  // passe est demandé). Une confirmation à deux facteurs n'est pas offerte : on annule avec un message.
  async function demarrerConfirmation(niveau: SessionVerificationLevel, terminer: () => void, abandonner: () => void) {
    try {
      if (!session) throw new Error("session absente");
      const verification = await session.startVerification({ level: niveau });
      if (verification.status === "complete") return terminer();
      const facteurs = verification.supportedFirstFactors ?? [];
      const parCode = facteurs.find((f) => f.strategy === "email_code");
      if (verification.status === "needs_first_factor" && parCode && "emailAddressId" in parCode) {
        await session.prepareFirstFactorVerification({ strategy: "email_code", emailAddressId: parCode.emailAddressId });
        setConfirmation({ strategie: "email_code", destination: parCode.safeIdentifier ?? null, terminer, abandonner });
        return;
      }
      if (verification.status === "needs_first_factor" && facteurs.some((f) => f.strategy === "password")) {
        setConfirmation({ strategie: "password", destination: null, terminer, abandonner });
        return;
      }
      abandonner();
      setEtat({ ok: false, message: "Déconnectez-vous puis reconnectez-vous avant de modifier votre courriel." });
    } catch (erreur) {
      console.error("Confirmation d'identité impossible :", erreur);
      abandonner();
    }
  }

  function confirmerIdentite(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    if (!confirmation || !session) return;
    const saisie = String(new FormData(evenement.currentTarget).get("secret") ?? "").trim();
    setConfirmationEnCours(true);
    setEtat(null);
    const essai =
      confirmation.strategie === "email_code"
        ? session.attemptFirstFactorVerification({ strategy: "email_code", code: saisie })
        : session.attemptFirstFactorVerification({ strategy: "password", password: saisie });
    essai
      .then((verification) => {
        if (verification.status !== "complete") {
          setEtat({ ok: false, message: "Votre identité n'a pas pu être confirmée." });
          return;
        }
        setConfirmation(null);
        confirmation.terminer();
      })
      .catch((erreur: unknown) => setEtat({ ok: false, message: messageErreur(erreur) }))
      .finally(() => setConfirmationEnCours(false));
  }

  function abandonnerConfirmation() {
    confirmation?.abandonner();
    setConfirmation(null);
  }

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
      // Une tentative abandonnée a pu laisser l'adresse dans le compte : on la reprend
      const existante = user.emailAddresses.find((a) => a.emailAddress.toLowerCase() === courriel);
      // Déjà vérifiée (ex. ancienne adresse que la suppression n'a pas retirée, ou changement
      // interrompu après la vérification) : Clerk refuse un 2e code (« already verified »). La
      // personne a déjà prouvé qu'elle la possède : elle devient le courriel principal tout de suite.
      if (existante?.verification.status === "verified") {
        await rendrePrincipale(existante);
        return;
      }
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

      await rendrePrincipale(verifiee);
    });
  }

  // L'adresse vérifiée devient le courriel principal; l'ancienne est retirée du compte Clerk (elle
  // ne doit plus permettre de se connecter), puis la BD est mise à jour
  async function rendrePrincipale(verifiee: EmailAddressResource) {
    if (!user) throw new Error("non connecté");
    const ancienne = user.primaryEmailAddress;
    await definirPrincipal(verifiee.id);
    if (ancienne && ancienne.id !== verifiee.id) await supprimerCourriel(ancienne);

    setAdresse(null);
    setEtat(await synchroniserCourriel());
  }

  function annuler() {
    setAdresse(null);
    setEtat(null);
  }

  return (
    <div className="bloc-formulaire">
      <h3 className="titre-section">Modifier le courriel :</h3>

      {confirmation ? (
        <form key="identite" onSubmit={confirmerIdentite} className="bloc-ambre formulaire-simple" aria-busy={confirmationEnCours}>
          {confirmation.strategie === "email_code" ? (
            <label className="champ">
              Pour confirmer votre identité, entrez le code reçu à {confirmation.destination ?? courrielActuel}
              <input name="secret" inputMode="numeric" autoComplete="one-time-code" required />
            </label>
          ) : (
            <label className="champ">
              Pour confirmer votre identité, entrez votre mot de passe
              <input name="secret" type="password" autoComplete="current-password" required />
            </label>
          )}
          <div className="rangee-boutons">
            <button type="button" className="btn-action" onClick={abandonnerConfirmation} disabled={confirmationEnCours}>
              Annuler
            </button>
            <button type="submit" className="btn-action" disabled={confirmationEnCours}>
              Confirmer
            </button>
          </div>
        </form>
      ) : adresse ? (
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
      case "form_password_incorrect":
        return "Le mot de passe est incorrect.";
      case "verification_expired":
        return "Le code a expiré. Annulez et demandez un nouveau code.";
      case "verification_failed":
        return "Trop de tentatives. Annulez et demandez un nouveau code.";
    }
  }
  console.error("Changement de courriel impossible :", erreur);
  return "Le courriel n'a pas pu être modifié. Veuillez réessayer.";
}
