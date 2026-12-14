import "server-only";

import { env } from "@/lib/env";

// Photos des produits dans Vercel Blob (#45). Le fichier est validé avant (validerImage,
// src/lib/produit.ts). Jeton : BLOB_READ_WRITE_TOKEN (ajouté par Vercel quand un store Blob est
// lié au projet; à copier dans .env pour le développement).

import { del, put } from "@vercel/blob";

const HOTE_BLOB = ".public.blob.vercel-storage.com";

// Faux si aucun store Blob n'est configuré : l'action refuse alors la photo avec un message clair.
export function stockageImagesConfigure(): boolean {
  return Boolean(
    env("BLOB_READ_WRITE_TOKEN") || (env("VERCEL_OIDC_TOKEN") && env("BLOB_STORE_ID")),
  );
}

// Téléverse la photo et renvoie son URL publique (nom unique grâce au suffixe aléatoire).
export async function televerserImageProduit(image: File): Promise<string> {
  const extension = image.type.split("/")[1] ?? "jpg";
  const { url } = await put(`produits/photo.${extension}`, image, {
    access: "public",
    addRandomSuffix: true,
    contentType: image.type,
  });
  return url;
}

// Supprime une photo du store Blob. Ignore les images du dossier public/ (ex. « /images/produit-1.jpg »,
// celles du seed) et ne fait jamais échouer l'enregistrement du produit.
export async function supprimerImageProduit(url: string | null): Promise<void> {
  if (!url || !estImageBlob(url)) return;
  try {
    await del(url);
  } catch (erreur) {
    console.error("Suppression de la photo impossible :", url, erreur);
  }
}

function estImageBlob(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith(HOTE_BLOB);
  } catch {
    return false;
  }
}
