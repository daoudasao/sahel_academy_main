"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy, Gift, GraduationCap, Smartphone, Sparkles, Wallet } from "lucide-react";
import { ANDROID_PACKAGE, PLAY_STORE_URL, PWA_URL } from "@/lib/app-mobile";
import { memoriserCodeParrainage } from "@/lib/parrainage";

type Appareil = "android" | "iphone" | "autre";

const abonnementVide = () => () => {};

function detecterAppareil(): Appareil {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua) || (/Macintosh/i.test(ua) && "ontouchend" in document)) {
    return "iphone";
  }
  return "autre";
}

/** Fiche Google Play avec le code en « referrer » (lisible par l'app après installation). */
const playAvecCode = (code: string) =>
  `${PLAY_STORE_URL}&referrer=${encodeURIComponent(`code=${code}`)}`;

/**
 * Lien Android Intent : ouvre l'invitation dans l'app si elle est installée
 * (le code y est mémorisé), sinon Google Play.
 */
const intentAndroid = (code: string) =>
  `intent://sahel-academy.com/app/invite/${code}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(playAvecCode(code))};end`;

interface Props {
  /** Code valide, ou null si le lien est invalide / le parrain introuvable. */
  code: string | null;
  prenom: string | null;
}

const ATOUTS = [
  { icone: GraduationCap, texte: "Des formations certifiantes, en présentiel et en ligne" },
  { icone: Sparkles, texte: "Des bourses d'études ouvertes toute l'année" },
  { icone: Wallet, texte: "Invite à ton tour tes amis et gagne de l'argent, à retirer à l'agence" },
];

export default function InvitationClient({ code, prenom }: Props) {
  const appareil = useSyncExternalStore(abonnementVide, detecterAppareil, () => "autre" as const);
  const [copie, setCopie] = useState(false);

  // Code gardé pour une inscription sur le site + ouverture comptée.
  useEffect(() => {
    if (code) memoriserCodeParrainage(code);
  }, [code]);

  const copier = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      /* presse-papiers indisponible : le code reste lisible */
    }
  };

  const bouton =
    "w-full py-3.5 px-4 bg-[#0a2d26] hover:bg-[#0d3b32] text-white font-bold text-sm rounded-2xl shadow-lg shadow-emerald-900/10 transition-all flex items-center justify-center gap-3 group";

  // Lien vers l'application web : elle mémorise le code et ouvre l'inscription.
  const lienWeb = code ? `${PWA_URL}/invite/${code}` : `${PWA_URL}/inscription`;

  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50 via-white to-white dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 px-4 pt-14 pb-12">
      <div className="max-w-md mx-auto">
        <Link href="/" className="flex justify-center mb-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/Logo Sahel 250x70-01.png" alt="Sahel Academy" className="h-12 w-auto" />
        </Link>

        <section className="relative overflow-hidden rounded-3xl bg-[#0a2d26] text-white p-7 shadow-xl shadow-emerald-900/20">
          <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-yellow-400/15" aria-hidden="true" />
          <div className="absolute -left-6 -bottom-12 w-32 h-32 rounded-full bg-emerald-400/10" aria-hidden="true" />
          <div className="relative">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-yellow-400 text-slate-900 mb-5">
              <Gift className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              {prenom ? (
                <>
                  <span className="text-yellow-300">{prenom}</span> t&apos;invite sur Sahel Academy
                </>
              ) : (
                "Rejoins Sahel Academy"
              )}
            </h1>
            <p className="mt-3 text-sm text-emerald-50/85 leading-relaxed">
              {code
                ? "Crée ton compte gratuitement avec ce lien : ton inscription sera comptée pour la personne qui t'a invité."
                : "Ce lien d'invitation n'est plus valide, mais tu peux quand même créer ton compte gratuitement."}
            </p>

            {code && (
              <button
                type="button"
                onClick={copier}
                className="mt-6 w-full flex items-center justify-between gap-3 rounded-2xl bg-yellow-50 text-slate-900 px-5 py-4 border-2 border-yellow-300 hover:border-yellow-400 transition cursor-pointer"
                aria-label={`Copier le code ${code}`}
              >
                <span className="text-left">
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-yellow-700">
                    Code de parrainage
                  </span>
                  <span className="block text-2xl font-black tracking-[0.3em]">{code}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-yellow-700">
                  {copie ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copie ? "Copié" : "Copier"}
                </span>
              </button>
            )}
          </div>
        </section>

        <div className="mt-6 space-y-3">
          {appareil === "android" ? (
            <>
              <a href={code ? intentAndroid(code) : PLAY_STORE_URL} className={bouton}>
                <Smartphone className="h-5 w-5 text-emerald-400 group-hover:scale-110 transition-transform" />
                <span>Installer l&apos;application</span>
                <ArrowRight className="w-4 h-4 text-emerald-400/80 ml-auto" />
              </a>
              <p className="text-[11px] text-slate-500 text-center leading-relaxed px-2">
                Après l&apos;installation, ouvre de nouveau ce lien : le code sera
                rempli automatiquement. Sinon, saisis-le à l&apos;inscription.
              </p>
            </>
          ) : (
            <>
              <a href={lienWeb} className={bouton}>
                <Smartphone className="h-5 w-5 text-emerald-400 group-hover:scale-110 transition-transform" />
                <span>Créer mon compte</span>
                <ArrowRight className="w-4 h-4 text-emerald-400/80 ml-auto" />
              </a>
              {appareil === "autre" && (
                <a
                  href={code ? playAvecCode(code) : PLAY_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 border border-slate-300 dark:border-slate-700 hover:border-emerald-600 text-slate-800 dark:text-slate-100 font-bold text-sm rounded-2xl transition-all flex items-center justify-center gap-3"
                >
                  Télécharger l&apos;app Android sur Google Play
                </a>
              )}
            </>
          )}
        </div>

        <ul className="mt-8 space-y-3">
          {ATOUTS.map(({ icone: Icone, texte }) => (
            <li key={texte} className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
              <span className="shrink-0 w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                <Icone className="w-4.5 h-4.5" />
              </span>
              {texte}
            </li>
          ))}
        </ul>

        <p className="mt-10 text-center text-xs text-slate-400">
          <Link href="/" className="hover:underline">
            Découvrir Sahel Academy
          </Link>
        </p>
      </div>
    </main>
  );
}
