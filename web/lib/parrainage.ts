// Code de parrainage arrivé par un lien partagé (`?ref=CODE` sur une bourse,
// une formation, une publication, ou `/app/invite/CODE`).
//
// Gardé dans le navigateur jusqu'à ce que le visiteur ait un compte : il est
// alors rattaché à son parrain (`POST /affiliation/rattacher`). Le serveur
// refuse ce qui n'est pas permis (compte de plus de 7 jours, parrain déjà
// défini, son propre code…) : le code est alors oublié.

import { enregistrerClicInvitation, normaliserCodeParrainage, rattacherParrain } from "./api";
import { AUTH_KEY } from "./useAuth";

const CLE = "sa_code_parrainage";
/** Au-delà, le lien est considéré comme ancien (le serveur limite aussi à 7 jours). */
const DUREE_MS = 30 * 24 * 3600 * 1000;

export function plateformeNavigateur(): "android" | "ios" | "web" {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  return "web";
}

export function lireCodeParrainage(): string | null {
  try {
    const brut = localStorage.getItem(CLE);
    if (!brut) return null;
    const { code, le } = JSON.parse(brut) as { code: string; le: number };
    if (Date.now() - le > DUREE_MS) {
      localStorage.removeItem(CLE);
      return null;
    }
    return normaliserCodeParrainage(code);
  } catch {
    return null;
  }
}

export function memoriserCodeParrainage(code: string) {
  const c = normaliserCodeParrainage(code);
  if (!c) return;
  try {
    localStorage.setItem(CLE, JSON.stringify({ code: c, le: Date.now() }));
  } catch {
    /* stockage indisponible */
  }
  // Une ouverture comptée par visite et par code.
  try {
    const vu = `invitation-vue-${c}`;
    if (!sessionStorage.getItem(vu)) {
      sessionStorage.setItem(vu, "1");
      enregistrerClicInvitation(c, plateformeNavigateur());
    }
  } catch {
    /* statistique facultative */
  }
}

export function oublierCodeParrainage() {
  try {
    localStorage.removeItem(CLE);
  } catch {
    /* ignore */
  }
}

let enCours = false;

/** Réponses qui ne disent rien du code : on le garde pour réessayer. */
const STATUTS_A_REESSAYER = new Set([0, 401, 429]);

/**
 * Rattache le visiteur connecté au parrain mémorisé. Appelé à chaque page
 * seulement si un compte est mémorisé dans le navigateur, et à chaque
 * connexion / inscription (`force`). Sans session (401), trop d'essais (429)
 * ou hors ligne, le code est gardé ; toute autre réponse le consomme.
 */
export async function rattacherSiConnecte(force = false) {
  const code = lireCodeParrainage();
  if (!code || enCours) return;
  let token: string | undefined;
  try {
    token = (JSON.parse(localStorage.getItem(AUTH_KEY) || "null") as { token?: string } | null)?.token;
  } catch {
    token = undefined;
  }
  if (!token && !force) return;
  enCours = true;
  try {
    const statut = await rattacherParrain(code, token);
    if (!STATUTS_A_REESSAYER.has(statut)) oublierCodeParrainage();
  } finally {
    enCours = false;
  }
}
