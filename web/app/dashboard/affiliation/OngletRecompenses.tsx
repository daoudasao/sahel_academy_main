"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Gift, Loader2, Phone, XCircle } from "lucide-react";
import {
  affiliationApi,
  EVENEMENT_RECOMPENSES,
  type RecompenseAffiliation,
  type StatutRecompense,
} from "@/app/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import {
  BOUTON_DANGER,
  BOUTON_PRIMAIRE,
  BOUTON_SECONDAIRE,
  CARTE,
  CHAMP,
  COULEURS_STATUT_RECOMPENSE,
  formaterDate,
  LABEL,
  LIBELLES_STATUT_RECOMPENSE,
  LIBELLES_TYPE_RECOMPENSE,
} from "@/app/components/affiliation/styles";

interface Props {
  peutGerer: boolean;
  onOuvrirParrain: (userId: string, nom: string) => void;
}

const FILTRES: { id: StatutRecompense | "tous"; label: string }[] = [
  { id: "DEBLOQUEE", label: "À remettre" },
  { id: "REMISE", label: "Remis" },
  { id: "REFUSEE", label: "Refusés" },
  { id: "tous", label: "Tous" },
];

export default function OngletRecompenses({ peutGerer, onOuvrirParrain }: Props) {
  const [filtre, setFiltre] = useState<StatutRecompense | "tous">("DEBLOQUEE");
  const [liste, setListe] = useState<RecompenseAffiliation[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const [decision, setDecision] = useState<{ r: RecompenseAffiliation; type: "remettre" | "refuser" } | null>(null);
  const [note, setNote] = useState("");
  const [inscrire, setInscrire] = useState(true);
  const [enCours, setEnCours] = useState(false);

  const charger = useCallback(() => {
    affiliationApi
      .recompenses(filtre === "tous" ? undefined : filtre)
      .then(setListe)
      .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible"));
  }, [filtre]);

  useEffect(() => {
    charger();
  }, [charger]);

  const ouvrir = (r: RecompenseAffiliation, type: "remettre" | "refuser") => {
    setNote("");
    setInscrire(true);
    setDecision({ r, type });
  };

  const confirmer = async () => {
    if (!decision) return;
    setEnCours(true);
    try {
      await affiliationApi.traiterRecompense(decision.r.id, {
        decision: decision.type,
        note: note.trim() || undefined,
        inscrireFormation:
          decision.type === "remettre" && decision.r.palier.type === "FORMATION_GRATUITE" ? inscrire : undefined,
      });
      setDecision(null);
      window.dispatchEvent(new Event(EVENEMENT_RECOMPENSES));
      charger();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setEnCours(false);
    }
  };

  const palier = decision?.r.palier;

  return (
    <div className="space-y-4">
      <div className={`${CARTE} p-3 flex gap-2 overflow-x-auto`}>
        {FILTRES.map((f) => (
          <button
            key={f.id}
            onClick={() => {
              if (f.id === filtre) return;
              setListe(null);
              setFiltre(f.id);
            }}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              filtre === f.id
                ? "bg-[#0a2d26] dark:bg-emerald-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {erreur ? (
        <div className="p-6 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-sm font-medium">{erreur}</div>
      ) : !liste ? (
        <div className="p-12 flex justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      ) : liste.length === 0 ? (
        <div className={`${CARTE} p-12 text-center`}>
          <Gift className="w-10 h-10 mx-auto text-emerald-400 mb-3" />
          <p className="font-bold text-slate-700 dark:text-slate-200">Aucun cadeau</p>
          <p className="text-xs text-slate-400 mt-1">
            {filtre === "DEBLOQUEE" ? "Aucun cadeau en attente de remise." : "Rien dans cette catégorie."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {liste.map((r) => (
            <div key={r.id} className={`${CARTE} p-4 flex flex-col md:flex-row md:items-center gap-4`}>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 self-start">
                <Gift className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-slate-900 dark:text-white">{r.palier.titre}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${COULEURS_STATUT_RECOMPENSE[r.statut]}`}>
                    {LIBELLES_STATUT_RECOMPENSE[r.statut]}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {LIBELLES_TYPE_RECOMPENSE[r.palier.type]}
                    {r.palier.formation && <> · {r.palier.formation.titre}</>} · palier {r.palier.seuil}
                  </span>
                </div>
                <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  <button
                    onClick={() => r.user && onOuvrirParrain(r.user.id, r.user.nom)}
                    className="font-bold text-[#0a2d26] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {r.user?.nom}
                  </button>
                  {r.user?.telephone && (
                    <a href={`tel:${r.user.telephone}`} className="ml-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:underline">
                      <Phone className="w-3 h-3" /> {r.user.telephone}
                    </a>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {r.nbFilleuls} filleuls au déblocage · le {formaterDate(r.debloqueeLe)}
                  {r.traiteeLe && <> · traité le {formaterDate(r.traiteeLe)} par {r.traiteeParNom}</>}
                  {r.note && <> · « {r.note} »</>}
                </div>
              </div>
              {peutGerer && r.statut === "DEBLOQUEE" && (
                <div className="flex gap-2 shrink-0">
                  <button className={BOUTON_SECONDAIRE} onClick={() => ouvrir(r, "refuser")}>
                    <XCircle className="w-4 h-4" /> Refuser
                  </button>
                  <button className={BOUTON_PRIMAIRE} onClick={() => ouvrir(r, "remettre")}>
                    <CheckCircle2 className="w-4 h-4" /> Cadeau remis
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!decision} onOpenChange={(o) => !o && !enCours && setDecision(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {decision?.type === "remettre" ? "Confirmer la remise du cadeau" : "Refuser le cadeau"}
            </DialogTitle>
            <DialogDescription className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {decision?.type === "remettre"
                ? `${decision.r.user?.nom} sera prévenu que « ${palier?.titre} » lui a été remis.`
                : `Le cadeau « ${palier?.titre} » ne sera pas accordé à ${decision?.r.user?.nom}. Aucune notification n'est envoyée.`}
            </DialogDescription>
          </DialogHeader>

          {decision?.type === "remettre" && palier?.type === "FORMATION_GRATUITE" && palier.formation && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={inscrire}
                onChange={(e) => setInscrire(e.target.checked)}
                className="mt-0.5 accent-emerald-600"
              />
              <span>
                Inscrire directement à <b>{palier.formation.titre}</b> (sans échéance de paiement).
              </span>
            </label>
          )}

          <label className={`${LABEL} mt-2`}>
            Note interne (facultative)
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={decision?.type === "refuser" ? "Pourquoi ? (faux comptes…)" : "Remis en main propre au centre de…"}
              className={CHAMP}
            />
          </label>

          <div className="flex justify-end gap-3 pt-4 border-t mt-2">
            <button className={BOUTON_SECONDAIRE} onClick={() => setDecision(null)} disabled={enCours}>
              Annuler
            </button>
            <button
              className={decision?.type === "refuser" ? BOUTON_DANGER : BOUTON_PRIMAIRE}
              onClick={confirmer}
              disabled={enCours}
            >
              {enCours && <Loader2 className="w-4 h-4 animate-spin" />}
              {decision?.type === "refuser" ? "Refuser" : "Confirmer la remise"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
