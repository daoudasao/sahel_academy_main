"use client";

import { useEffect, useState } from "react";
import { Handshake, Loader2, Search } from "lucide-react";
import { affiliationApi, type LignePartenaire } from "@/app/lib/api";
import { exporterEnCsv } from "@/app/lib/export-csv";
import {
  CARTE,
  formaterDate,
  formaterFcfa,
  formaterNombre,
} from "@/app/components/affiliation/styles";

interface Props {
  onOuvrirParrain: (userId: string, nom: string) => void;
}

/** Partenaires officiels (premier retrait payé) et leurs commissions. */
export default function OngletPartenaires({ onOuvrirParrain }: Props) {
  const [liste, setListe] = useState<LignePartenaire[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");

  useEffect(() => {
    affiliationApi
      .partenaires()
      .then(setListe)
      .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible"));
  }, []);

  if (erreur) {
    return <div className="p-6 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-sm font-medium">{erreur}</div>;
  }

  const q = recherche.trim().toLowerCase();
  const lignes = (liste ?? []).filter(
    (l) =>
      !q ||
      [l.user.nom, l.user.email, l.user.telephone, l.user.codeParrainage].some((v) =>
        (v ?? "").toLowerCase().includes(q),
      ),
  );

  const exporter = () =>
    exporterEnCsv(
      "partenaires-sahel-academy",
      ["Nom", "E-mail", "Téléphone", "Code", "Partenaire depuis", "Filleuls validés", "Inscriptions", "Commissions (F)", "Solde (F)"],
      (liste ?? []).map((l) => [
        l.user.nom,
        l.user.email,
        l.user.telephone,
        l.user.codeParrainage,
        formaterDate(l.user.partenaireDepuis),
        l.filleulsValides,
        l.inscriptions,
        l.commissions,
        l.solde,
      ]),
    );

  return (
    <div className={CARTE}>
      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Handshake className="w-4 h-4 text-indigo-500" /> Partenaires officiels
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Un utilisateur devient partenaire à son premier retrait payé. Il touche ensuite une commission à
            chaque inscription d&apos;un filleul à une formation.
          </p>
        </div>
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
            disabled={!liste?.length}
            className="px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            Export CSV
          </button>
        </div>
      </div>
      {!liste ? (
        <div className="p-10 flex justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      ) : lignes.length === 0 ? (
        <p className="p-10 text-center text-sm text-slate-400">
          {liste.length === 0 ? "Aucun partenaire pour le moment." : "Aucun résultat."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-slate-100 dark:border-slate-800">
                <th className="px-5 py-2.5">Partenaire</th>
                <th className="px-3 py-2.5">Depuis</th>
                <th className="px-3 py-2.5 text-right">Filleuls</th>
                <th className="px-3 py-2.5 text-right">Inscriptions</th>
                <th className="px-3 py-2.5 text-right">Commissions</th>
                <th className="px-5 py-2.5 text-right">Cagnotte</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lignes.map((l) => (
                <tr
                  key={l.user.id}
                  onClick={() => onOuvrirParrain(l.user.id, l.user.nom)}
                  className="hover:bg-slate-50 dark:hover:bg-[#15222e] cursor-pointer"
                >
                  <td className="px-5 py-3">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{l.user.nom}</div>
                    <div className="text-[11px] text-slate-500">
                      {l.user.telephone || l.user.email}
                      {l.user.codeParrainage && <span className="ml-2 font-mono">{l.user.codeParrainage}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500 whitespace-nowrap">{formaterDate(l.user.partenaireDepuis)}</td>
                  <td className="px-3 py-3 text-right text-slate-600 dark:text-slate-300">{formaterNombre(l.filleulsValides)}</td>
                  <td className="px-3 py-3 text-right font-black text-slate-900 dark:text-white">{formaterNombre(l.inscriptions)}</td>
                  <td className="px-3 py-3 text-right text-indigo-700 dark:text-indigo-300 font-bold whitespace-nowrap">{formaterFcfa(l.commissions)}</td>
                  <td className="px-5 py-3 text-right font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{formaterFcfa(l.solde)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
