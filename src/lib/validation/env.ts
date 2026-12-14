// Schéma Zod des variables d'environnement (#171). Module PUR (pas de « server-only ») : testé par
// Vitest. Le code du serveur lit les variables par src/lib/env.ts.

import { z } from "zod";

// Une variable vide, ou laissée à la valeur d'exemple de .env.example (« re_... »), compte comme
// absente : une clé d'exemple ne doit pas être prise pour une vraie clé.
function absenteSiExemple(valeur: unknown): unknown {
  if (typeof valeur !== "string") return valeur;
  const texte = valeur.trim();
  return texte === "" || texte.endsWith("...") ? undefined : texte;
}

const obligatoire = (format: RegExp, message: string) =>
  z.preprocess(absenteSiExemple, z.string({ error: "variable absente" }).regex(format, message));
const facultative = (format?: RegExp, message?: string) =>
  z.preprocess(absenteSiExemple, (format ? z.string().regex(format, message) : z.string()).optional());

export const schemaEnv = z.object({
  DATABASE_URL: obligatoire(/^postgres(ql)?:\/\//, "doit commencer par postgresql://"),
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: obligatoire(/^pk_(test|live)_/, "doit commencer par pk_test_"),
  CLERK_SECRET_KEY: obligatoire(/^sk_(test|live)_/, "doit commencer par sk_test_"),
  CLERK_WEBHOOK_SIGNING_SECRET: facultative(/^whsec_/, "doit commencer par whsec_"),

  // Mode test seulement : une clé réelle (sk_live_) est refusée partout, même en production
  STRIPE_SECRET_KEY: obligatoire(/^sk_test_\w+$/, "doit être une clé de TEST (sk_test_…)"),
  STRIPE_WEBHOOK_SECRET: obligatoire(/^whsec_\S+$/, "doit commencer par whsec_ (npm run stripe:ecouter)"),
  STRIPE_PRICE_AMIS: facultative(/^price_\w+$/, "doit commencer par price_ (npm run stripe:prix-amis)"),
  STRIPE_TAXE_TPS: facultative(/^txr_\w+$/, "doit commencer par txr_ (npm run stripe:taxes)"),
  STRIPE_TAXE_TVQ: facultative(/^txr_\w+$/, "doit commencer par txr_ (npm run stripe:taxes)"),
  STRIPE_PORTAIL_CONFIG: facultative(/^bpc_\w+$/, "doit commencer par bpc_ (npm run stripe:portail)"),

  // Adresse du site pour les retours de Stripe; absente : lue dans la requête (src/lib/origine.ts)
  NEXT_PUBLIC_APP_URL: z.preprocess(
    absenteSiExemple,
    z.url({ protocol: /^https?$/, error: "doit être une adresse complète (ex. http://localhost:3000)" }).optional(),
  ),

  RESEND_API_KEY: facultative(/^re_/, "doit commencer par re_"),
  COURRIEL_EXPEDITEUR: facultative(),
  COURRIEL_LIVRAISON: z.preprocess(absenteSiExemple, z.email("doit être une adresse courriel").optional()),

  BLOB_READ_WRITE_TOKEN: facultative(),
  VERCEL_OIDC_TOKEN: facultative(),
  BLOB_STORE_ID: facultative(),

  SEUIL_TAXES_CENTS: facultative(/^\d+$/, "doit être un entier positif, en cents"),
  LMSQ_ETAT_DEMO: facultative(),
});

export type Env = z.output<typeof schemaEnv>;
type Source = Record<string, string | undefined>;

// Les messages donnent le nom de la variable, jamais sa valeur (secrets dans les journaux).
function erreurEnv(nom: PropertyKey, message: string): string {
  return `${String(nom)} : ${message}`;
}

// Toutes les variables, au démarrage du serveur (src/instrumentation.ts)
export function validerEnv(source: Source): Env {
  try {
    return schemaEnv.parse(source);
  } catch (erreur) {
    if (!(erreur instanceof z.ZodError)) throw erreur;
    const details = erreur.issues.map((i) => `  - ${erreurEnv(i.path[0] ?? "?", i.message)}`).join("\n");
    throw new Error(`Configuration invalide, corrigez .env (modèle : .env.example) :\n${details}`);
  }
}

// Une seule variable : les scripts n'ont pas toujours toute la configuration (stripe:ecouter sert
// justement à obtenir STRIPE_WEBHOOK_SECRET).
export function validerVariable<N extends keyof Env>(nom: N, source: Source): Env[N] {
  const resultat = schemaEnv.shape[nom].safeParse(source[nom]);
  if (!resultat.success) throw new Error(erreurEnv(nom, resultat.error.issues[0].message));
  return resultat.data as Env[N];
}
