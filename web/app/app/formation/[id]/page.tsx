import { redirect } from "next/navigation";
import { normaliserCodeParrainage } from "@/lib/api";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ref?: string | string[] }>;
}

/** Garde le code de parrainage du partageur (`?ref=CODE`) en redirigeant. */
async function suffixeParrainage(searchParams: PageProps["searchParams"]) {
  const ref = (await searchParams).ref;
  const code = typeof ref === "string" ? normaliserCodeParrainage(ref) : null;
  return code ? `?ref=${code}` : "";
}

/**
 * Ancien lien de partage. Il affichait un écran intermédiaire « Ouvrir dans
 * l'application / Continuer sur le site » avant tout contenu ; on envoie
 * directement sur la fiche, le téléchargement de l'app étant proposé une fois
 * la demande envoyée.
 */
export default async function FormationDeepLinkPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  redirect(`/formations/${id}${await suffixeParrainage(searchParams)}`);
}
