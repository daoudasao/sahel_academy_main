-- Bouton « Contactez-nous sur WhatsApp » sous un message du support
-- (messages groupés / diffusions aux candidats d'une bourse).
ALTER TABLE "support_messages" ADD COLUMN "boutonWhatsapp" BOOLEAN NOT NULL DEFAULT false;
