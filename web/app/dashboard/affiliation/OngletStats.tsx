"use client";

import { useEffect, useState } from "react";
import { Handshake, Loader2, MousePointerClick, Search, Trophy, UserCheck, Users, Wallet } from "lucide-react";
import {
  affiliationApi,
  type LigneClassement,
  type StatsAffiliation,
} from "@/app/lib/api";
import { exporterEnCsv } from "@/app/lib/export-csv";
import {
  BADGE_PARTENAIRE,
  CARTE,
  formaterFcfa,
  formaterNombre,
} from "@/app/components/affiliation/styles";

const PERIODES = [7, 30, 90] as const;

interface Props {
  onOuvrirParrain: (userId: string, nom: string) => void;
}

export default function OngletStats({ onOuvrirParrain }: Props) {
  const [jours, setJours] = useState<number>(30);
  const [stats, setStats] = useState<StatsAffiliation | null>(null);
  const [classement, setClassement] = useState<LigneClassement[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");

  useEffect(() => {
    affiliationApi
      .stats(jours)
      .then(setStats)
      .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible"));
  }, [jours]);

  useEffect(() => {
    affiliationApi
      .classement(100)
      .then(setClassement)
      .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible"));
  }, []);

  if (erreur) {
    return <div className="p-6 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-sm font-medium">{erreur}</div>;
  }

  const lignes = (classement ?? []).filter((l) => {
    const q = recherche.trim().toLowerCase();
    if (!q) return true;
    return [l.user?.nom, l.user?.email, l.user?.telephone, l.user?.codeParrainage].some((v) =>
      (v ?? "").toLowerCase().includes(q),
    );
  });

  const exporter = () =>
    exporterEnCsv(
      "classement-parrainage",
      ["Rang", "Nom", "E-mail", "Téléphone", "Code", "Partenaire", "Filleuls validés", "Profil incomplet", "Solde (F)"],
      (classement ?? []).map((l) => [
        l.rang,
        l.user?.nom,
        l.user?.email,
        l.user?.telephone,
        l.user?.codeParrainage,
        l.user?.partenaireDepuis ? "oui" : "non",
        l.filleulsValides,
        l.filleulsEnAttente,
        l.solde,
      ]),
    );

  return (
    <div className="space-y-6">
      {/* Compteurs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        {[
          {
            label: "Filleuls validés",
            valeur: stats?.filleulsValides,
            detail: stats ? `${formaterNombre(stats.filleulsEnAttente)} au profil incomplet` : "",
            icone: UserCheck,
            couleur: "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400",
          },
          {
            label: "Parrains actifs",
            valeur: stats?.parrainsActifs,
            detail: "au moins 1 filleul validé",
            icone: Users,
            couleur: "bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400",
          },
          {
            label: "Partenaires officiels",
            valeur: stats?.partenaires,
            detail: stats ? `${formaterFcfa(stats.cagnotte.gainsCommissions)} de commissions` : "",
            icone: Handshake,
            couleur: "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400",
          },
          {
            label: "Liens ouverts",
            valeur: stats?.clics,
            detail:
              stats?.conversion != null
                ? `${Math.round(stats.conversion * 100)} % d'inscriptions sur ${jours} j`
                : `aucun sur ${jours} j`,
            icone: MousePointerClick,
            couleur: "bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400",
          },
          {
            label: "Dû aux parrains",
            valeur: stats?.cagnotte.soldeDu,
            fcfa: true,
            detail: stats
              ? stats.retraitsEnAttente.nombre
                ? `${formaterNombre(stats.retraitsEnAttente.nombre)} retrait(s) à payer · ${formaterFcfa(stats.cagnotte.totalPaye)} déjà payés`
                : `${formaterFcfa(stats.cagnotte.totalPaye)} déjà payés`
              : "",
            icone: Wallet,
            couleur: "bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400",
          },
        ].map(({ label, valeur, detail, icone: Icone, couleur, fcfa }) => (
          <div key={label} className={`${CARTE} p-4 flex items-center gap-3`}>
            <div className={`p-3 rounded-lg ${couleur}`}>
              <Icone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-2xl font-black text-slate-900 dark:text-white whitespace-nowrap">
                {valeur == null ? "…" : fcfa ? formaterFcfa(valeur) : formaterNombre(valeur)}
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
              <div className="text-[11px] text-slate-400 truncate" title={detail}>{detail}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Courbe jour par jour */}
      <div className={`${CARTE} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Inscriptions parrainées</h2>
            <p className="text-xs text-slate-500">
              {stats ? `${formaterNombre(stats.inscriptionsPeriode)} sur les ${jours} derniers jours` : "…"}
            </p>
          </div>
          <div className="flex gap-1.5">
            {PERIODES.map((p) => (
              <button
                key={p}
                onClick={() => setJours(p)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  jours === p
                    ? "bg-[#0a2d26] dark:bg-emerald-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70"
                }`}
              >
                {p} j
              </button>
            ))}
          </div>
        </div>
        {stats ? <Histogramme serie={stats.serie} /> : <div className="h-40 flex items-center justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>}
      </div>

      {/* Classement */}
      <div className={CARTE}>
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" /> Meilleurs parrains
          </h2>
          <div className="flex gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Nom, e-mail, code…"
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-[#15222e] border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium outline-none focus:border-[#0a2d26]"
              />
            </div>
            <button
              onClick={exporter}
              disabled={!classement?.length}
              className="px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              Export CSV
            </button>
          </div>
        </div>
        {!classement ? (
          <div className="p-10 flex justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
        ) : lignes.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-400">
            {classement.length === 0 ? "Aucun filleul validé pour le moment." : "Aucun résultat."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-100 dark:border-slate-800">
                  <th className="px-5 py-2.5 w-14">#</th>
                  <th className="px-3 py-2.5">Parrain</th>
                  <th className="px-3 py-2.5">Code</th>
                  <th className="px-3 py-2.5 text-right">Validés</th>
                  <th className="px-3 py-2.5 text-right">Profil incomplet</th>
                  <th className="px-5 py-2.5 text-right">Cagnotte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {lignes.map((l) => (
                  <tr
                    key={l.user?.id ?? l.rang}
                    onClick={() => l.user && onOuvrirParrain(l.user.id, l.user.nom)}
                    className="hover:bg-slate-50 dark:hover:bg-[#15222e] cursor-pointer"
                  >
                    <td className="px-5 py-3 font-black text-slate-400">{l.rang <= 3 ? ["🥇", "🥈", "🥉"][l.rang - 1] : l.rang}</td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        {l.user?.nom ?? "—"}
                        {l.user?.partenaireDepuis && (
                          <span className={BADGE_PARTENAIRE}>
                            <Handshake className="w-3 h-3" /> Partenaire
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">{l.user?.telephone || l.user?.email}</div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{l.user?.codeParrainage}</td>
                    <td className="px-3 py-3 text-right font-black text-slate-900 dark:text-white">{formaterNombre(l.filleulsValides)}</td>
                    <td className="px-3 py-3 text-right text-slate-500">{formaterNombre(l.filleulsEnAttente)}</td>
                    <td className="px-5 py-3 text-right font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{formaterFcfa(l.solde)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/** Barres jour par jour (inscriptions), avec les liens ouverts en survol. */
function Histogramme({ serie }: { serie: StatsAffiliation["serie"] }) {
  const max = Math.max(1, ...serie.map((j) => j.inscriptions));
  const libelle = (d: string) =>
    new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return (
    <div>
      <div className="h-40 flex items-end gap-[3px]">
        {serie.map((j) => (
          <div key={j.date} className="group relative flex-1 h-full flex items-end">
            <div
              className="w-full rounded-t-[3px] bg-emerald-500/80 group-hover:bg-emerald-600 transition-colors"
              style={{ height: `${(j.inscriptions / max) * 100}%`, minHeight: j.inscriptions ? 3 : 1 }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:block z-10 whitespace-nowrap rounded-lg bg-slate-900 text-white text-[11px] px-2 py-1 shadow-lg">
              <b>{libelle(j.date)}</b> · {j.inscriptions} inscription{j.inscriptions > 1 ? "s" : ""} · {j.clics} lien{j.clics > 1 ? "s" : ""} ouvert{j.clics > 1 ? "s" : ""}
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-2 text-[11px] text-slate-400">
        <span>{libelle(serie[0]?.date)}</span>
        <span>{libelle(serie[serie.length - 1]?.date)}</span>
      </div>
    </div>
  );
}
