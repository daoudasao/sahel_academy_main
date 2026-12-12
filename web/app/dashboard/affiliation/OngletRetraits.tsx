"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CheckCircle2, Handshake, Loader2, Phone, XCircle } from "lucide-react";
import {
  affiliationApi,
  EVENEMENT_RETRAITS,
  type RetraitAffiliation,
  type StatutRetrait,
} from "@/app/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import {
  BADGE_PARTENAIRE,
  BOUTON_DANGER,
  BOUTON_PRIMAIRE,
  BOUTON_SECONDAIRE,
  CARTE,
  CHAMP,
  COULEURS_STATUT_RETRAIT,
  formaterDate,
  formaterFcfa,
  LABEL,
  LIBELLES_STATUT_RETRAIT,
} from "@/app/components/affiliation/styles";

interface Props {
  onOuvrirParrain: (userId: string, nom: string) => void;
}

const FILTRES: { id: StatutRetrait | "tous"; label: string }[] = [
  { id: "EN_ATTENTE", label: "À payer" },
  { id: "PAYE", label: "Payés" },
  { id: "REFUSE", label: "Refusés" },
  { id: "tous", label: "Tous" },
];

/** Demandes de retrait de cagnotte, payées en espèces à l'agence. */
export default function OngletRetraits({ onOuvrirParrain }: Props) {
  const [filtre, setFiltre] = useState<StatutRetrait | "tous">("EN_ATTENTE");
  const [liste, setListe] = useState<RetraitAffiliation[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const [decision, setDecision] = useState<{ r: RetraitAffiliation; type: "payer" | "refuser" } | null>(null);
  const [note, setNote] = useState("");
  const [enCours, setEnCours] = useState(false);

  const charger = useCallback(() => {
    affiliationApi
      .retraits(filtre === "tous" ? undefined : filtre)
      .then(setListe)
      .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible"));
  }, [filtre]);

  useEffect(() => {
    charger();
  }, [charger]);

  const ouvrir = (r: RetraitAffiliation, type: "payer" | "refuser") => {
    setNote("");
    setDecision({ r, type });
  };

  const confirmer = async () => {
    if (!decision) return;
    if (decision.type === "refuser" && !note.trim()) {
      alert("Indiquez le motif du refus : il est envoyé à l'utilisateur.");
      return;
    }
    setEnCours(true);
    try {
      await affiliationApi.traiterRetrait(decision.r.id, {
        decision: decision.type,
        note: note.trim() || undefined,
      });
      setDecision(null);
      window.dispatchEvent(new Event(EVENEMENT_RETRAITS));
      charger();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setEnCours(false);
    }
  };

  const r = decision?.r;
  const premierRetrait = !!r && !r.user?.partenaireDepuis;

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
          <Banknote className="w-10 h-10 mx-auto text-emerald-400 mb-3" />
          <p className="font-bold text-slate-700 dark:text-slate-200">Aucune demande</p>
          <p className="text-xs text-slate-400 mt-1">
            {filtre === "EN_ATTENTE" ? "Aucun retrait en attente de paiement." : "Rien dans cette catégorie."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {liste.map((x) => (
            <div key={x.id} className={`${CARTE} p-4 flex flex-col md:flex-row md:items-center gap-4`}>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 self-start">
                <Banknote className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-black text-slate-900 dark:text-white">{formaterFcfa(x.montant)}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${COULEURS_STATUT_RETRAIT[x.statut]}`}>
                    {LIBELLES_STATUT_RETRAIT[x.statut]}
                  </span>
                  {x.user?.partenaireDepuis && (
                    <span className={BADGE_PARTENAIRE}>
                      <Handshake className="w-3 h-3" /> Partenaire
                    </span>
                  )}
                </div>
                <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  <button
                    onClick={() => x.user && onOuvrirParrain(x.user.id, x.user.nom)}
                    className="font-bold text-[#0a2d26] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {x.user?.nom}
                  </button>
                  {x.user?.telephone && (
                    <a href={`tel:${x.user.telephone}`} className="ml-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:underline">
                      <Phone className="w-3 h-3" /> {x.user.telephone}
                    </a>
                  )}
                  {x.user?.codeParrainage && (
                    <span className="ml-2 font-mono text-xs text-slate-400">{x.user.codeParrainage}</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Demandé le {formaterDate(x.demandeLe)}
                  {x.traiteLe && <> · traité le {formaterDate(x.traiteLe)} par {x.traiteParNom}</>}
                  {x.note && <> · « {x.note} »</>}
                </div>
              </div>
              {x.statut === "EN_ATTENTE" && (
                <div className="flex gap-2 shrink-0">
                  <button className={BOUTON_SECONDAIRE} onClick={() => ouvrir(x, "refuser")}>
                    <XCircle className="w-4 h-4" /> Refuser
                  </button>
                  <button className={BOUTON_PRIMAIRE} onClick={() => ouvrir(x, "payer")}>
                    <CheckCircle2 className="w-4 h-4" /> Payé à l&apos;agence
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
              {decision?.type === "payer" ? "Confirmer le paiement" : "Refuser le retrait"}
            </DialogTitle>
            <DialogDescription className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {decision?.type === "payer"
                ? `Confirmez que ${r?.user?.nom} a reçu ${formaterFcfa(r?.montant ?? 0)} à l'agence. Le montant est déduit de sa cagnotte et il est prévenu.`
                : `La demande de ${r?.user?.nom} est annulée et sa cagnotte reste intacte. Le motif lui est envoyé.`}
            </DialogDescription>
          </DialogHeader>

          {decision?.type === "payer" && premierRetrait && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-sm text-slate-700 dark:text-slate-200">
              <Handshake className="w-4 h-4 mt-0.5 text-indigo-600 shrink-0" />
              <span>
                C&apos;est son <b>premier retrait</b> : il deviendra <b>partenaire officiel</b> et touchera une
                commission à chaque inscription d&apos;un de ses filleuls à une formation.
              </span>
            </div>
          )}

          <label className={`${LABEL} mt-2`}>
            {decision?.type === "refuser" ? "Motif (envoyé à l'utilisateur)" : "Note interne (facultative)"}
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={
                decision?.type === "refuser" ? "Ex. présentez-vous avec une pièce d'identité" : "Payé en espèces à l'agence de…"
              }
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
              {decision?.type === "refuser" ? "Refuser" : "Confirmer le paiement"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
