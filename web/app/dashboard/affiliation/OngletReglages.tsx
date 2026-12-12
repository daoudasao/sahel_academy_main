"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Save } from "lucide-react";
import { parametresApi } from "@/app/lib/api";
import {
  BOUTON_PRIMAIRE,
  CARTE,
  CHAMP,
  formaterFcfa,
  LABEL,
} from "@/app/components/affiliation/styles";

interface Props {
  /** Chef de centre / super admin : les autres voient les valeurs sans les modifier. */
  peutModifier: boolean;
}

type Champs = {
  gainInvitationParrainage: string;
  seuilRetraitParrainage: string;
  commissionPartenaire: string;
};

const CHAMPS: { cle: keyof Champs; label: string; aide: string; min: number }[] = [
  {
    cle: "gainInvitationParrainage",
    label: "Gain par personne invitée (F CFA)",
    aide: "Ajouté à la cagnotte du parrain dès que son filleul a complété son profil.",
    min: 0,
  },
  {
    cle: "seuilRetraitParrainage",
    label: "Seuil de retrait (F CFA)",
    aide: "Solde minimum pour demander un retrait à l'agence (commissions des partenaires comprises).",
    min: 1,
  },
  {
    cle: "commissionPartenaire",
    label: "Commission d'un partenaire par inscription (F CFA)",
    aide: "Versée une fois par filleul et par formation. Chaque formation peut avoir son propre montant (fiche formation).",
    min: 0,
  },
];

/** Règles du parrainage, stockées dans les Paramètres globaux. */
export default function OngletReglages({ peutModifier }: Props) {
  const [valeurs, setValeurs] = useState<Champs | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [enregistre, setEnregistre] = useState(false);

  useEffect(() => {
    parametresApi
      .get()
      .then((p) =>
        setValeurs({
          gainInvitationParrainage: p.gainInvitationParrainage,
          seuilRetraitParrainage: p.seuilRetraitParrainage,
          commissionPartenaire: p.commissionPartenaire,
        }),
      )
      .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible"));
  }, []);

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valeurs) return;
    setEnCours(true);
    setErreur(null);
    try {
      const p = await parametresApi.update({
        gainInvitationParrainage: String(Number(valeurs.gainInvitationParrainage) || 0),
        seuilRetraitParrainage: String(Math.max(1, Number(valeurs.seuilRetraitParrainage) || 1)),
        commissionPartenaire: String(Number(valeurs.commissionPartenaire) || 0),
      });
      setValeurs({
        gainInvitationParrainage: p.gainInvitationParrainage,
        seuilRetraitParrainage: p.seuilRetraitParrainage,
        commissionPartenaire: p.commissionPartenaire,
      });
      setEnregistre(true);
      setTimeout(() => setEnregistre(false), 2500);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Enregistrement impossible");
    } finally {
      setEnCours(false);
    }
  };

  if (!valeurs) {
    return erreur ? (
      <div className="p-6 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-sm font-medium">{erreur}</div>
    ) : (
      <div className="p-12 flex justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
    );
  }

  const gain = Number(valeurs.gainInvitationParrainage) || 0;
  const seuil = Math.max(1, Number(valeurs.seuilRetraitParrainage) || 1);
  const commission = Number(valeurs.commissionPartenaire) || 0;

  return (
    <form onSubmit={enregistrer} className={`${CARTE} p-6 space-y-5 max-w-2xl`}>
      <div>
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Règles du parrainage</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Les changements s&apos;appliquent aux prochains gains ; les gains déjà acquis ne bougent pas.
        </p>
      </div>

      {CHAMPS.map((c) => (
        <label key={c.cle} className={LABEL}>
          {c.label}
          <input
            type="number"
            inputMode="numeric"
            min={c.min}
            step={1}
            required
            disabled={!peutModifier}
            value={valeurs[c.cle]}
            onChange={(e) => setValeurs({ ...valeurs, [c.cle]: e.target.value })}
            className={`${CHAMP} disabled:opacity-60`}
          />
          <span className="block mt-1 text-[11px] font-medium text-slate-400">{c.aide}</span>
        </label>
      ))}

      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#15222e] text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        {gain > 0 ? (
          <>
            Un utilisateur doit inviter <b>{Math.ceil(seuil / gain).toLocaleString("fr-FR")} personnes</b> pour
            atteindre {formaterFcfa(seuil)} et faire son premier retrait.
          </>
        ) : (
          <>Le gain par invitation est à 0 : inviter ne rapporte rien.</>
        )}{" "}
        {commission > 0 ? (
          <>Un partenaire touche ensuite {formaterFcfa(commission)} par inscription (sauf montant propre à la formation).</>
        ) : (
          <>
            La commission par défaut est à 0 : seuls les formations qui ont leur propre montant (
            <Link href="/dashboard/formations" className="underline">fiche formation</Link>) rapportent une commission.
          </>
        )}
      </div>

      {erreur && <p className="text-sm text-rose-600 font-medium">{erreur}</p>}

      {peutModifier ? (
        <div className="flex items-center gap-3">
          <button type="submit" className={BOUTON_PRIMAIRE} disabled={enCours}>
            {enCours ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Enregistrer
          </button>
          {enregistre && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
              <CheckCircle2 className="w-4 h-4" /> Enregistré
            </span>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-400">Seul le chef de centre peut modifier ces règles.</p>
      )}
    </form>
  );
}
