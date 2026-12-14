"use server";

// « Vous avez un code promo? » du panier (US-19, #100; RM-06, RM-10). Le code valide est enregistré
// dans Panier.codePromoId (un seul à la fois), puis revalidé et copié dans la commande à
// « Payer ma commande » (creerCommande, #101). Les utilisations ne sont comptées qu'au paiement.

import { revalidatePath } from "next/cache";
import {
  MESSAGE_CODE_CONNEXION,
  MESSAGE_CODE_DEJA_APPLIQUE,
  MESSAGE_CODE_INVALIDE,
  verifierCodePromo,
} from "@/lib/code-promo";
import { MESSAGE_PANIER_VIDE } from "@/lib/commande";
import { prisma } from "@/lib/prisma";
import { utilisationsEnCours } from "@/lib/services/codes-promo";
import { obtenirSession } from "@/lib/session";
import { schemaSaisieCode } from "@/lib/validation/code-promo";
import type { EtatAction } from "./etat";

const ERREUR_CODE: EtatAction = { ok: false, message: "Le code n'a pas pu être appliqué. Veuillez réessayer." };

// Refus levé dans la transaction pour l'annuler
class RefusCode extends Error {}

export async function appliquerCodePromo(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: MESSAGE_CODE_CONNEXION };
  const utilisateurId = session.utilisateur.id;

  // Format vérifié avant de lire la BD (#174) : majuscules, 3 à 30 lettres ou chiffres
  const lecture = schemaSaisieCode.safeParse(formData.get("code"));
  if (!lecture.success) return { ok: false, message: MESSAGE_CODE_INVALIDE };
  const saisie = lecture.data;

  try {
    const pourcentage = await prisma.$transaction(async (tx) => {
      const panier = await tx.panier.findUnique({
        where: { utilisateurId },
        select: { id: true, codePromoId: true, _count: { select: { lignes: true } } },
      });
      if (!panier || panier._count.lignes === 0) throw new RefusCode(MESSAGE_PANIER_VIDE);
      // Un seul code par commande (RM-10) : le second est refusé, même s'il est identique
      if (panier.codePromoId) throw new RefusCode(MESSAGE_CODE_DEJA_APPLIQUE);

      const code = await tx.codePromo.findUnique({ where: { code: saisie } });
      const enCours = code ? await utilisationsEnCours(tx, code.id, utilisateurId) : 0;
      // RM-06 : Ami du Rûcher valide (actif ou en période de grâce), lu dans la session
      const resultat = verifierCodePromo(code, { estAmi: session.estAbonne, enCours });
      if (!resultat.succes || !code) throw new RefusCode(resultat.succes ? MESSAGE_CODE_INVALIDE : resultat.message);

      // Conditionnel : deux « Appliquer » simultanés (deux onglets) n'enregistrent qu'un seul code
      const { count } = await tx.panier.updateMany({
        where: { id: panier.id, codePromoId: null },
        data: { codePromoId: code.id },
      });
      if (count === 0) throw new RefusCode(MESSAGE_CODE_DEJA_APPLIQUE);
      return resultat.pourcentage;
    });
    revalidatePath("/panier");
    return { ok: true, message: `Code « ${saisie} » appliqué : rabais de ${pourcentage} % sur vos produits.` };
  } catch (erreur) {
    if (erreur instanceof RefusCode) return { ok: false, message: erreur.message };
    console.error("Application du code promo impossible :", erreur);
    return ERREUR_CODE;
  }
}

// Bouton « Retirer le code » : permet d'en appliquer un autre, ou de payer quand le code appliqué
// n'est plus valide (expiré ou épuisé depuis).
export async function retirerCodePromo(): Promise<EtatAction> {
  const session = await obtenirSession();
  if (!session) return { ok: false, message: MESSAGE_CODE_CONNEXION };
  try {
    await prisma.panier.updateMany({
      where: { utilisateurId: session.utilisateur.id },
      data: { codePromoId: null },
    });
  } catch (erreur) {
    console.error("Retrait du code promo impossible :", erreur);
    return { ok: false, message: "Le code n'a pas pu être retiré. Veuillez réessayer." };
  }
  revalidatePath("/panier");
  return { ok: true, message: "Le code promo est retiré de votre panier." };
}
