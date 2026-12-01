"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Ban, Gift, Loader2, RotateCcw, UserPlus, Users } from "lucide-react";
import { affiliationApi, type DetailParrain as Detail, type FilleulAdmin } from "@/app/lib/api";
import {
  COULEURS_STATUT_FILLEUL,
  COULEURS_STATUT_RECOMPENSE,
  formaterDate,
  LIBELLES_STATUT_FILLEUL,
  LIBELLES_STATUT_RECOMPENSE,
} from "./styles";

interface Props {
  userId: string;
  /** Peut écarter / rétablir un filleul (CHEF_CENTRE, STAFF, SUPER_ADMIN). */
  peutGerer: boolean;
  /** Affiche le lien vers la fiche utilisateur (inutile depuis cette fiche). */
  lienFiche?: boolean;
}

/** Parrainage d'un utilisateur : son parrain, ses filleuls, ses cadeaux. */
export default function DetailParrain({ userId, peutGerer, lienFiche = true }: Props) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);

  const charger = useCallback(
    () =>
      affiliationApi
        .parrain(userId)
        .then((d) => {
          setDetail(d);
          setErreur(null);
        })
        .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible")),
    [userId],
  );

  useEffect(() => {
    charger();
  }, [charger]);

  const changerStatut = async (f: FilleulAdmin) => {
    const ecarter = f.parrainageStatut !== "INVALIDE";
    const ok = window.confirm(
      ecarter
        ? `Écarter ${f.nom} ? Ce filleul ne comptera plus pour son parrain (faux compte, fraude…). Les cadeaux déjà débloqués restent à traiter.`
        : `Rétablir ${f.nom} ? Il comptera à nouveau dès que son profil est complet.`,
    );
    if (!ok) return;
    setEnCours(f.id);
    try {
      await affiliationApi.changerStatutFilleul(f.id, ecarter ? "INVALIDE" : "VALIDE");
      await charger();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setEnCours(null);
    }
  };

  if (erreur) {
    return <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm">{erreur}</div>;
  }
  if (!detail) {
    return (
      <div className="p-8 flex justify-center text-slate-400">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  const { user, filleuls, recompenses, filleulsValides } = detail;
  const enAttente = filleuls.filter((f) => f.parrainageStatut === "EN_ATTENTE" && f.actif).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Code", valeur: user.codeParrainage ?? "—" },
          { label: "Filleuls validés", valeur: filleulsValides },
          { label: "Profil incomplet", valeur: enAttente },
          { label: "Cadeaux", valeur: recompenses.length },
        ].map((c) => (
          <div key={c.label} className="p-3 rounded-xl bg-slate-50 dark:bg-[#15222e] border border-slate-200/80 dark:border-slate-800">
            <div className="text-lg font-black text-slate-900 dark:text-white font-mono">{c.valeur}</div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="inline-flex items-center gap-1.5">
          <UserPlus className="w-3.5 h-3.5" />
          {user.parrain ? (
            <>
              Invité par{" "}
              <Link href={`/dashboard/utilisateurs/${user.parrain.id}`} className="font-bold text-[#0a2d26] dark:text-emerald-400 hover:underline">
                {user.parrain.nom}
              </Link>
              {user.parraineLe && <> le {formaterDate(user.parraineLe)}</>}
            </>
          ) : (
            "Inscrit sans parrain"
          )}
        </span>
        {lienFiche && (
          <Link href={`/dashboard/utilisateurs/${user.id}`} className="font-bold text-[#0a2d26] dark:text-emerald-400 hover:underline">
            Ouvrir la fiche utilisateur →
          </Link>
        )}
      </div>

      {/* Cadeaux */}
      <div>
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 mb-2 flex items-center gap-1.5">
          <Gift className="w-3.5 h-3.5" /> Cadeaux débloqués
        </h3>
        {recompenses.length === 0 ? (
          <p className="text-xs text-slate-400">Aucun palier atteint pour le moment.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl">
            {recompenses.map((r) => (
              <li key={r.id} className="px-3 py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{r.palier.titre}</div>
                  <div className="text-[11px] text-slate-500">
                    Palier {r.palier.seuil} · débloqué le {formaterDate(r.debloqueeLe)}
                    {r.traiteeParNom && <> · traité par {r.traiteeParNom}</>}
                  </div>
                </div>
                <span className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold ${COULEURS_STATUT_RECOMPENSE[r.statut]}`}>
                  {LIBELLES_STATUT_RECOMPENSE[r.statut]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Filleuls */}
      <div>
        <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 mb-2 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5" /> Filleuls ({filleuls.length})
        </h3>
        {filleuls.length === 0 ? (
          <p className="text-xs text-slate-400">Personne n&apos;a encore utilisé son code.</p>
        ) : (
          <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filleuls.map((f) => {
                const statut = f.actif ? f.parrainageStatut ?? "EN_ATTENTE" : null;
                return (
                  <div key={f.id} className="px-3 py-2.5 flex items-center gap-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/dashboard/utilisateurs/${f.id}`}
                        className="font-bold text-slate-800 dark:text-slate-100 hover:underline truncate block"
                      >
                        {f.nom}
                      </Link>
                      <div className="text-[11px] text-slate-500 truncate">
                        {f.email} · {f.telephone || "sans téléphone"} · invité le {formaterDate(f.parraineLe)}
                      </div>
                    </div>
                    {statut ? (
                      <span className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold ${COULEURS_STATUT_FILLEUL[statut]}`}>
                        {LIBELLES_STATUT_FILLEUL[statut]}
                      </span>
                    ) : (
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500">
                        Compte supprimé
                      </span>
                    )}
                    {peutGerer && f.actif && (
                      <button
                        onClick={() => changerStatut(f)}
                        disabled={enCours === f.id}
                        title={f.parrainageStatut === "INVALIDE" ? "Rétablir" : "Écarter (fraude)"}
                        className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                      >
                        {enCours === f.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : f.parrainageStatut === "INVALIDE" ? (
                          <RotateCcw className="w-4 h-4" />
                        ) : (
                          <Ban className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
