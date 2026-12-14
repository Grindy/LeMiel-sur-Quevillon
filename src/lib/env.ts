import "server-only";

// Variables d'environnement validées (#171) : schéma dans src/lib/validation/env.ts.
// verifierEnv() valide tout au démarrage (src/instrumentation.ts); env("NOM") lit une variable.
// Rien n'est lu à l'import : le build fonctionne avant d'avoir le secret du webhook, que
// « stripe listen » n'affiche qu'ensuite.

import { validerEnv, validerVariable, type Env } from "@/lib/validation/env";

export function verifierEnv(): void {
  validerEnv(process.env);
}

export function env<N extends keyof Env>(nom: N): Env[N] {
  return validerVariable(nom, process.env);
}
