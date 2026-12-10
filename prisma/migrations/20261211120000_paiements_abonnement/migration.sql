-- CreateTable
CREATE TABLE "PaiementAbonnement" (
    "id" TEXT NOT NULL,
    "stripeInvoiceId" TEXT NOT NULL,
    "stripeSubscriptionId" TEXT NOT NULL,
    "montantEnCents" INTEGER NOT NULL,
    "payeLe" TIMESTAMP(3) NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaiementAbonnement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaiementAbonnement_stripeInvoiceId_key" ON "PaiementAbonnement"("stripeInvoiceId");

-- CreateIndex
CREATE INDEX "PaiementAbonnement_payeLe_idx" ON "PaiementAbonnement"("payeLe");
