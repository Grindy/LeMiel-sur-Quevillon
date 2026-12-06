// Adresse de retour après la connexion ou l'inscription (paramètre « redirect_url » de Clerk).
// On ne garde que le chemin (ex. « /panier ») : même si l'adresse reçue mène à un autre site
// (ex. https://autre-site.com/panier ou //autre-site.com), la redirection reste sur notre site.

export function adresseDeRetour(valeur: string | string[] | undefined): string | null {
  const brute = Array.isArray(valeur) ? valeur[0] : valeur;
  if (!brute) return null;

  let url: URL;
  try {
    url = new URL(brute, "http://lemiel.invalid");
  } catch {
    return null;
  }
  // Seuls les liens web; « javascript: » et autres sont refusés
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return url.pathname + url.search;
}
