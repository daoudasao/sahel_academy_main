-- Refonte du parrainage : les paliers/cadeaux (jamais mis en production)
-- sont remplacés par une cagnotte en F CFA, des retraits à l'agence,
-- le statut de partenaire et une commission par formation.
-- CreateEnum
CREATE TYPE "TypeMouvementAffiliation" AS ENUM ('INVITATION', 'COMMISSION', 'RETRAIT');

-- CreateEnum
CREATE TYPE "StatutRetrait" AS ENUM ('EN_ATTENTE', 'PAYE', 'REFUSE');

-- DropForeignKey
ALTER TABLE "paliers_affiliation" DROP CONSTRAINT "paliers_affiliation_formationId_fkey";

-- DropForeignKey
ALTER TABLE "recompenses_affiliation" DROP CONSTRAINT "recompenses_affiliation_userId_fkey";

-- DropForeignKey
ALTER TABLE "recompenses_affiliation" DROP CONSTRAINT "recompenses_affiliation_palierId_fkey";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "partenaireDepuis" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "formations" ADD COLUMN     "commissionPartenaire" INTEGER;

-- DropTable
DROP TABLE "paliers_affiliation";

-- DropTable
DROP TABLE "recompenses_affiliation";

-- DropEnum
DROP TYPE "TypeRecompense";

-- DropEnum
DROP TYPE "StatutRecompense";

-- CreateTable
CREATE TABLE "mouvements_affiliation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "TypeMouvementAffiliation" NOT NULL,
    "montant" INTEGER NOT NULL,
    "cle" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "filleulId" TEXT,
    "formationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mouvements_affiliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retraits_affiliation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "montant" INTEGER NOT NULL,
    "statut" "StatutRetrait" NOT NULL DEFAULT 'EN_ATTENTE',
    "demandeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "traiteLe" TIMESTAMP(3),
    "traiteParId" TEXT,
    "traiteParNom" TEXT,
    "note" TEXT,

    CONSTRAINT "retraits_affiliation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mouvements_affiliation_cle_key" ON "mouvements_affiliation"("cle");

-- CreateIndex
CREATE INDEX "mouvements_affiliation_userId_createdAt_idx" ON "mouvements_affiliation"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "mouvements_affiliation_filleulId_idx" ON "mouvements_affiliation"("filleulId");

-- CreateIndex
CREATE INDEX "retraits_affiliation_statut_idx" ON "retraits_affiliation"("statut");

-- CreateIndex
CREATE INDEX "retraits_affiliation_userId_idx" ON "retraits_affiliation"("userId");

-- AddForeignKey
ALTER TABLE "mouvements_affiliation" ADD CONSTRAINT "mouvements_affiliation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retraits_affiliation" ADD CONSTRAINT "retraits_affiliation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

