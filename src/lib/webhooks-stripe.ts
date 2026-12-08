import "server-only";

// Événements Stripe reçus par /api/webhooks/stripe (#62) : table des gestionnaires et branchement
// sur Prisma. La logique d'idempotence (RM-14) et des tâches lentes (ENF-07) est dans
// src/lib/idempotence-webhook.ts (pur, testé).

import type { Prisma } from "@prisma/client";
import type Stripe from "stripe";
import { traiterAvecIdempotence, type Gestionnaire } from "@/lib/idempotence-webhook";
import { prisma } from "@/lib/prisma";

export type GestionnaireStripe = Gestionnaire<Stripe.Event, Prisma.TransactionClient>;

// Un gestionnaire par type d'événement de la section 3.5 du cahier. Il ne fait que le travail de BD
// avec ctx.tx; les courriels passent par ctx.apres(). Ajouter le type aussi à la liste de
// scripts/ecouter-stripe.ts.
// À venir : checkout.session.completed (#63, #79), checkout.session.expired (#64), invoice.paid (#79),
// invoice.payment_failed (#83), customer.subscription.updated et .deleted (#82), charge.refunded (#88).
const gestionnaires: Partial<Record<Stripe.Event.Type, GestionnaireStripe>> = {};

export function traiterEvenementStripe(evenement: Stripe.Event) {
  return traiterAvecIdempotence(evenement, gestionnaires, (travail) => prisma.$transaction(travail));
}
