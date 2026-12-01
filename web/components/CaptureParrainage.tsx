"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { EVENT_AUTH } from "@/lib/useAuth";
import { memoriserCodeParrainage, rattacherSiConnecte } from "@/lib/parrainage";

/**
 * Sur toutes les pages du site : capte un code de parrainage passé dans
 * l'adresse (`?ref=CODE`), puis le rattache dès que le visiteur a un compte
 * (inscription ou connexion sur le site).
 */
export default function CaptureParrainage() {
  const pathname = usePathname();

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref) memoriserCodeParrainage(ref);
    rattacherSiConnecte();
  }, [pathname]);

  useEffect(() => {
    const surAuth = () => rattacherSiConnecte(true);
    window.addEventListener(EVENT_AUTH, surAuth);
    return () => window.removeEventListener(EVENT_AUTH, surAuth);
  }, []);

  return null;
}
