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

/** Ancien lien de partage : on ouvre la bourse directement (voir /formation/[id]). */
export default async function BourseDeepLinkPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  redirect(`/bourses/${id}${await suffixeParrainage(searchParams)}`);
}
