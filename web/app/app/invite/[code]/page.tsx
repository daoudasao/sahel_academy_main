import type { Metadata } from "next";
import { fetchInvitation, normaliserCodeParrainage } from "@/lib/api";
import { IMAGE_PARTAGE } from "@/lib/seo";
import InvitationClient from "@/components/InvitationClient";

/**
 * Lien d'invitation (parrainage) partagé depuis l'application :
 * `sahel-academy.com/app/invite/CODE`.
 *
 * Quand l'app Android est installée, Android ouvre le lien directement dedans
 * (App Links, préfixe /app). Sinon c'est cette page qui s'affiche : elle
 * présente l'invitation et envoie vers Google Play (Android) ou l'application
 * web (iPhone, ordinateur), où le code est prérempli à l'inscription.
 */

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ code: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const code = normaliserCodeParrainage((await params).code);
  const invitation = code ? await fetchInvitation(code) : { valide: false };
  const titre = invitation.valide && invitation.prenom
    ? `${invitation.prenom} t'invite sur Sahel Academy`
    : "Rejoins Sahel Academy";
  const description =
    "Formations certifiantes, bourses d'études et accompagnement. Crée ton compte gratuitement avec ce lien d'invitation.";
  return {
    // Titre complet : le template « %s — Sahel Academy » ferait doublon.
    title: { absolute: titre },
    description,
    // Page personnelle : partageable, mais pas à indexer.
    robots: { index: false, follow: true },
    openGraph: { type: "website", title: titre, description, images: [IMAGE_PARTAGE] },
    twitter: { card: "summary_large_image", title: titre, description, images: [IMAGE_PARTAGE] },
  };
}

export default async function InvitationPage({ params }: PageProps) {
  const code = normaliserCodeParrainage((await params).code);
  const invitation = code ? await fetchInvitation(code) : { valide: false };
  return (
    <InvitationClient
      code={invitation.valide ? code : null}
      prenom={invitation.valide ? invitation.prenom ?? null : null}
    />
  );
}
