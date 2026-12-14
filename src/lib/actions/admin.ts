"use server";

// Actions de l'espace administrateur. Chacune vérifie le rôle ADMINISTRATEUR côté serveur (RM-08) :
// une server action peut être appelée sans passer par la page /admin.

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { statutApresEnregistrement } from "@/lib/catalogue";
import { prisma } from "@/lib/prisma";
import { validerImage, validerProduit, type ProduitValide } from "@/lib/validation/produit";
import { messageRenvoi } from "@/lib/reprise-courriels";
import { envoyerCourrielsCommande } from "@/lib/services/courriels-commande";
import { exigerAdministrateur } from "@/lib/session";
import { stockageImagesConfigure, supprimerImageProduit, televerserImageProduit } from "@/lib/services/images";
import { schemaBasculeCode, schemaRenvoiCourriels } from "@/lib/validation/admin";
import { validerCodePromo } from "@/lib/validation/code-promo";
import { champsFormulaire, erreursParChamp } from "@/lib/validation/commun";
import { etatInvalide, type EtatAction } from "./etat";

const ERREUR_ENREGISTREMENT: EtatAction = {
  ok: false,
  message: "Le produit n'a pas pu être enregistré. Veuillez réessayer.",
};

// Champs de FormulaireProduit qui affichent leur erreur (ErreurChamp, #174)
const CHAMPS_PRODUIT = [
  "nom",
  "saison",
  "prixUnitaire",
  "annee",
  "format",
  "quantiteDisponible",
  "description",
  "image",
] as const;
const CHAMPS_CODE_PROMO = ["code", "pourcentage", "expireLe", "utilisationsMax"] as const;

// Valide le formulaire et la photo, puis téléverse la photo s'il y en a une.
async function preparerProduit(
  formData: FormData,
  mode: "creation" | "modification",
): Promise<{ erreur: EtatAction } | { produit: ProduitValide; imageUrl: string | null }> {
  const validation = validerProduit(formData, mode);
  const image = validerImage(formData.get("image"));
  if (!validation.succes || !image.succes) {
    const erreurs = validation.succes ? {} : { ...validation.erreurs };
    if (!image.succes) erreurs.image = [image.erreur];
    return { erreur: etatInvalide(erreurs, CHAMPS_PRODUIT) };
  }

  if (!image.image) return { produit: validation.produit, imageUrl: null };
  if (!stockageImagesConfigure()) {
    return {
      erreur: {
        ok: false,
        message: "Le stockage des photos n'est pas configuré (BLOB_READ_WRITE_TOKEN). Enregistrez le produit sans photo.",
      },
    };
  }
  try {
    return { produit: validation.produit, imageUrl: await televerserImageProduit(image.image) };
  } catch (erreur) {
    console.error("Téléversement de la photo impossible :", erreur);
    return { erreur: { ok: false, message: "La photo n'a pas pu être téléversée. Veuillez réessayer." } };
  }
}

// Le catalogue et le tableau de bord affichent le produit modifié
function rafraichirPages() {
  revalidatePath("/admin");
  revalidatePath("/produits");
}

// Champs : nom, prixUnitaire, format, quantiteDisponible, saison, annee, description, image,
// appliquerTaxes, publier (US-08, US-09)
export async function creerProduit(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  await exigerAdministrateur();

  const prepare = await preparerProduit(formData, "creation");
  if ("erreur" in prepare) return prepare.erreur;
  const { produit, imageUrl } = prepare;
  const { publier, ...champs } = produit;

  try {
    await prisma.produit.create({
      data: { ...champs, imageUrl, ...statutApresEnregistrement(publier, champs.quantiteDisponible, null) },
    });
  } catch (erreur) {
    console.error("Création du produit impossible :", erreur);
    await supprimerImageProduit(imageUrl);
    return ERREUR_ENREGISTREMENT;
  }

  rafraichirPages();
  return {
    ok: true,
    message: publier
      ? `« ${champs.nom} » est créé et publié dans le catalogue.`
      : `« ${champs.nom} » est créé en brouillon : il n'est pas encore affiché dans le catalogue.`,
  };
}

// Mêmes champs + « produitId ». Sans nouvelle photo, la photo actuelle est conservée.
// Case « Publier » : BROUILLON → EN_STOCK (#46); quantité 0 → EPUISE et epuiseLe (RM-11).
export async function modifierProduit(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  await exigerAdministrateur();

  const prepare = await preparerProduit(formData, "modification");
  if ("erreur" in prepare) return prepare.erreur;
  const { produit, imageUrl } = prepare;
  if (!("produitId" in produit)) return { ok: false, message: "Le produit à modifier est introuvable." };
  const { produitId, publier, ...champs } = produit;
  // Toujours une chaîne en mode « modification » (requis par le schéma); vérifié pour TypeScript
  if (typeof produitId !== "string") return { ok: false, message: "Le produit à modifier est introuvable." };

  // Lecture et mise à jour dans le même try : une erreur de la base affiche le message d'erreur
  // et supprime la photo téléversée, au lieu de faire échouer l'action
  let actuel: { imageUrl: string | null; epuiseLe: Date | null } | null;
  try {
    actuel = await prisma.produit.findUnique({
      where: { id: produitId },
      select: { imageUrl: true, epuiseLe: true },
    });
    if (!actuel) {
      await supprimerImageProduit(imageUrl);
      return { ok: false, message: "Le produit à modifier est introuvable." };
    }

    await prisma.produit.update({
      where: { id: produitId },
      data: {
        ...champs,
        ...(imageUrl ? { imageUrl } : {}),
        ...statutApresEnregistrement(publier, champs.quantiteDisponible, actuel.epuiseLe),
      },
    });
  } catch (erreur) {
    console.error("Modification du produit impossible :", erreur);
    await supprimerImageProduit(imageUrl);
    return ERREUR_ENREGISTREMENT;
  }

  // Nouvelle photo enregistrée : l'ancienne n'est plus utilisée
  if (imageUrl) await supprimerImageProduit(actuel.imageUrl);

  rafraichirPages();
  return { ok: true, message: `« ${champs.nom} » est modifié.` };
}

// « Renvoyer » dans « Courriels non envoyés » de /admin (#154) : envoie le reçu au client et la copie
// au bénévole livreur qui n'ont pas pu partir après le paiement. Seuls les courriels pas encore
// envoyés partent (recuEnvoyeLe, livraisonEnvoyeeLe) : un 2e clic n'envoie rien en double.
export async function renvoyerCourrielsCommande(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  await exigerAdministrateur();
  const saisie = schemaRenvoiCourriels.safeParse(champsFormulaire(formData));
  if (!saisie.success) return etatInvalide(erreursParChamp(saisie.error), []);
  const { commandeId } = saisie.data;
  const commande = await prisma.commande.findUnique({ where: { id: commandeId }, select: { numero: true } });
  const resultat = await envoyerCourrielsCommande(commandeId);
  if (!commande || !resultat) return { ok: false, message: "Cette commande n'est pas payée." };

  revalidatePath("/admin");
  return messageRenvoi(commande.numero, resultat);
}

// « Créer un code promo » (US-19, #99) : pourcentage, expiration (fin de la journée, heure du Québec),
// utilisations maximales (vide = illimité) et réservé aux Amis du Rûcher (RM-06, RM-10).
export async function creerCodePromo(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  await exigerAdministrateur();
  const validation = validerCodePromo({
    code: formData.get("code"),
    pourcentage: formData.get("pourcentage"),
    expireLe: formData.get("expireLe"),
    utilisationsMax: formData.get("utilisationsMax"),
    reserveAmis: formData.get("reserveAmis"),
  });
  if (!validation.ok) return etatInvalide(validation.erreurs, CHAMPS_CODE_PROMO);

  const { code } = validation.donnees;
  try {
    await prisma.codePromo.create({ data: validation.donnees });
  } catch (erreur) {
    // Code déjà utilisé (clé unique)
    if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === "P2002") {
      return { ok: false, message: `Le code « ${code} » existe déjà.` };
    }
    console.error("Création du code promo impossible :", erreur);
    return { ok: false, message: "Le code promo n'a pas pu être créé. Veuillez réessayer." };
  }
  revalidatePath("/admin");
  return { ok: true, message: `Code « ${code} » créé.` };
}

// « Désactiver » ou « Réactiver » un code (#99). Un code n'est jamais supprimé : les commandes qui
// l'ont utilisé le gardent (Commande.codePromoId). Désactivé, il est refusé comme un code inexistant,
// y compris dans un panier où il était déjà appliqué (revalidé à « Payer ma commande »).
export async function basculerCodePromo(_etat: EtatAction, formData: FormData): Promise<EtatAction> {
  await exigerAdministrateur();
  const saisie = schemaBasculeCode.safeParse(champsFormulaire(formData));
  if (!saisie.success) return etatInvalide(erreursParChamp(saisie.error), []);
  const { codePromoId: id, actif } = saisie.data;

  const { count } = await prisma.codePromo.updateMany({ where: { id }, data: { actif } });
  if (count === 0) return { ok: false, message: "Code promo introuvable." };
  revalidatePath("/admin");
  revalidatePath("/panier");
  return { ok: true, message: actif ? "Le code est réactivé." : "Le code est désactivé." };
}
