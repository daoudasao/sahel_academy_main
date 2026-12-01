-- CreateEnum
CREATE TYPE "StatutParrainage" AS ENUM ('EN_ATTENTE', 'VALIDE', 'INVALIDE');

-- CreateEnum
CREATE TYPE "TypeRecompense" AS ENUM ('FORMATION_GRATUITE', 'REDUCTION', 'AUTRE');

-- CreateEnum
CREATE TYPE "StatutRecompense" AS ENUM ('DEBLOQUEE', 'REMISE', 'REFUSEE');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "codeParrainage" TEXT,
ADD COLUMN     "parrainId" TEXT,
ADD COLUMN     "parrainageStatut" "StatutParrainage",
ADD COLUMN     "parrainageValideLe" TIMESTAMP(3),
ADD COLUMN     "parraineLe" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "paliers_affiliation" (
    "id" TEXT NOT NULL,
    "seuil" INTEGER NOT NULL,
    "titre" TEXT NOT NULL,
    "description" TEXT,
    "type" "TypeRecompense" NOT NULL DEFAULT 'AUTRE',
    "formationId" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "paliers_affiliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recompenses_affiliation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "palierId" TEXT NOT NULL,
    "statut" "StatutRecompense" NOT NULL DEFAULT 'DEBLOQUEE',
    "nbFilleuls" INTEGER NOT NULL,
    "debloqueeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "traiteeLe" TIMESTAMP(3),
    "traiteeParId" TEXT,
    "traiteeParNom" TEXT,
    "note" TEXT,

    CONSTRAINT "recompenses_affiliation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clics_parrainage" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "plateforme" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clics_parrainage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "paliers_affiliation_actif_seuil_idx" ON "paliers_affiliation"("actif", "seuil");

-- CreateIndex
CREATE INDEX "recompenses_affiliation_statut_idx" ON "recompenses_affiliation"("statut");

-- CreateIndex
CREATE UNIQUE INDEX "recompenses_affiliation_userId_palierId_key" ON "recompenses_affiliation"("userId", "palierId");

-- CreateIndex
CREATE INDEX "clics_parrainage_code_idx" ON "clics_parrainage"("code");

-- CreateIndex
CREATE INDEX "clics_parrainage_createdAt_idx" ON "clics_parrainage"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "users_codeParrainage_key" ON "users"("codeParrainage");

-- CreateIndex
CREATE INDEX "users_parrainId_parrainageStatut_idx" ON "users"("parrainId", "parrainageStatut");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_parrainId_fkey" FOREIGN KEY ("parrainId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paliers_affiliation" ADD CONSTRAINT "paliers_affiliation_formationId_fkey" FOREIGN KEY ("formationId") REFERENCES "formations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recompenses_affiliation" ADD CONSTRAINT "recompenses_affiliation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recompenses_affiliation" ADD CONSTRAINT "recompenses_affiliation_palierId_fkey" FOREIGN KEY ("palierId") REFERENCES "paliers_affiliation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

