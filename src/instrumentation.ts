// Exécuté une fois au démarrage du serveur Next, avant la première requête : une configuration
// invalide (variable absente, clé Stripe réelle) arrête le démarrage avec un message clair (#171).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { verifierEnv } = await import("@/lib/env");
  verifierEnv();
}
