"use client";

import { useCallback, useEffect, useState } from "react";
import { Edit2, Gift, Loader2, Plus, Trash2 } from "lucide-react";
import {
  affiliationApi,
  EVENEMENT_RECOMPENSES,
  formationsApi,
  type PalierAffiliation,
  type PalierAffiliationInput,
  type TypeRecompense,
} from "@/app/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import {
  BOUTON_PRIMAIRE,
  BOUTON_SECONDAIRE,
  CARTE,
  CHAMP,
  formaterNombre,
  LABEL,
  LIBELLES_TYPE_RECOMPENSE,
} from "@/app/components/affiliation/styles";

interface Props {
  /** Création / modification réservée au chef de centre (et super admin). */
  peutModifier: boolean;
}

const VIDE: PalierAffiliationInput = {
  seuil: 10,
  titre: "",
  description: "",
  type: "AUTRE",
  formationId: null,
  actif: true,
};

export default function OngletPaliers({ peutModifier }: Props) {
  const [paliers, setPaliers] = useState<PalierAffiliation[] | null>(null);
  const [formations, setFormations] = useState<{ id: string; titre: string }[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);

  const [edition, setEdition] = useState<{ id: string | null; valeurs: PalierAffiliationInput } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreurForm, setErreurForm] = useState<string | null>(null);

  const charger = useCallback(
    () =>
      affiliationApi
        .paliers()
        .then(setPaliers)
        .catch((e) => setErreur(e instanceof Error ? e.message : "Chargement impossible")),
    [],
  );

  useEffect(() => {
    charger();
    if (peutModifier) {
      formationsApi
        .list()
        .then((l) => setFormations(l.map((f: { id: string; titre: string }) => ({ id: f.id, titre: f.titre }))))
        .catch(() => {});
    }
  }, [charger, peutModifier]);

  const ouvrir = (p?: PalierAffiliation) => {
    setErreurForm(null);
    setEdition(
      p
        ? {
            id: p.id,
            valeurs: {
              seuil: p.seuil,
              titre: p.titre,
              description: p.description ?? "",
              type: p.type,
              formationId: p.formationId,
              actif: p.actif,
            },
          }
        : { id: null, valeurs: { ...VIDE } },
    );
  };

  const maj = (champ: Partial<PalierAffiliationInput>) =>
    setEdition((e) => (e ? { ...e, valeurs: { ...e.valeurs, ...champ } } : e));

  const enregistrer = async () => {
    if (!edition) return;
    const v = edition.valeurs;
    if (!v.titre.trim()) return setErreurForm("Donnez un titre au cadeau.");
    if (!Number.isInteger(v.seuil) || v.seuil < 1) return setErreurForm("Le seuil doit être un nombre entier positif.");
    if (v.type === "FORMATION_GRATUITE" && !v.formationId) return setErreurForm("Choisissez la formation offerte.");

    const data: PalierAffiliationInput = {
      ...v,
      titre: v.titre.trim(),
      description: v.description?.trim() || null,
      formationId: v.type === "FORMATION_GRATUITE" ? v.formationId : null,
    };
    setEnCours(true);
    setErreurForm(null);
    try {
      if (edition.id) await affiliationApi.modifierPalier(edition.id, data);
      else await affiliationApi.creerPalier(data);
      setEdition(null);
      // Un nouveau palier peut débloquer des cadeaux : pastilles à jour.
      window.dispatchEvent(new Event(EVENEMENT_RECOMPENSES));
      await charger();
    } catch (e) {
      setErreurForm(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setEnCours(false);
    }
  };

  const basculer = async (p: PalierAffiliation) => {
    try {
      await affiliationApi.modifierPalier(p.id, { actif: !p.actif });
      window.dispatchEvent(new Event(EVENEMENT_RECOMPENSES));
      await charger();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Action impossible");
    }
  };

  const supprimer = async (p: PalierAffiliation) => {
    if (!window.confirm(`Supprimer le palier « ${p.titre} » (${p.seuil} filleuls) ?`)) return;
    try {
      await affiliationApi.supprimerPalier(p.id);
      await charger();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Suppression impossible");
    }
  };

  if (erreur) {
    return <div className="p-6 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-sm font-medium">{erreur}</div>;
  }

  return (
    <div className="space-y-4">
      {peutModifier && (
        <div className="flex justify-end">
          <button className={BOUTON_PRIMAIRE} onClick={() => ouvrir()}>
            <Plus className="w-4 h-4" /> Nouveau palier
          </button>
        </div>
      )}

      {!paliers ? (
        <div className="p-12 flex justify-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
      ) : paliers.length === 0 ? (
        <div className={`${CARTE} p-12 text-center`}>
          <Gift className="w-10 h-10 mx-auto text-emerald-400 mb-3" />
          <p className="font-bold text-slate-700 dark:text-slate-200">Aucun palier</p>
          <p className="text-xs text-slate-400 mt-1">
            Créez un premier palier, par exemple « 1 000 inscrits = un cours gratuit ».
          </p>
        </div>
      ) : (
        <div className="relative pl-6">
          {/* Fil vertical : les paliers se lisent comme une progression */}
          <div className="absolute left-[11px] top-3 bottom-3 w-0.5 bg-slate-200 dark:bg-slate-800" />
          <div className="space-y-3">
            {paliers.map((p) => (
              <div key={p.id} className="relative">
                <div
                  className={`absolute -left-6 top-5 w-[22px] h-[22px] rounded-full border-4 border-white dark:border-[#0b141b] ${
                    p.actif ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                />
                <div className={`${CARTE} p-4 flex flex-col sm:flex-row sm:items-center gap-4 ${p.actif ? "" : "opacity-60"}`}>
                  <div className="w-24 shrink-0">
                    <div className="text-2xl font-black text-slate-900 dark:text-white">{formaterNombre(p.seuil)}</div>
                    <div className="text-[11px] font-medium text-slate-500">filleuls</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white">{p.titre}</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {LIBELLES_TYPE_RECOMPENSE[p.type]}
                      </span>
                      {!p.actif && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-600">Désactivé</span>
                      )}
                    </div>
                    {p.formation && <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">Formation offerte : {p.formation.titre}</div>}
                    {p.description && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{p.description}</p>}
                    <div className="text-[11px] text-slate-400 mt-1">
                      Atteint par {p._count?.recompenses ?? 0} utilisateur{(p._count?.recompenses ?? 0) > 1 ? "s" : ""}
                    </div>
                  </div>
                  {peutModifier && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => basculer(p)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {p.actif ? "Désactiver" : "Activer"}
                      </button>
                      <button onClick={() => ouvrir(p)} title="Modifier" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {(p._count?.recompenses ?? 0) === 0 && (
                        <button onClick={() => supprimer(p)} title="Supprimer" className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Dialog open={!!edition} onOpenChange={(o) => !o && !enCours && setEdition(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">{edition?.id ? "Modifier le palier" : "Nouveau palier"}</DialogTitle>
            <DialogDescription className="text-sm text-slate-600 dark:text-slate-400">
              Un utilisateur qui atteint ce nombre de filleuls validés (profil complet) débloque le cadeau.
              Les paliers se cumulent ; le cadeau est remis après validation de l&apos;équipe.
            </DialogDescription>
          </DialogHeader>

          {edition && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <label className={LABEL}>
                  Filleuls
                  <input
                    type="number"
                    min={1}
                    value={Number.isNaN(edition.valeurs.seuil) ? "" : edition.valeurs.seuil}
                    onChange={(e) => maj({ seuil: parseInt(e.target.value, 10) })}
                    className={CHAMP}
                  />
                </label>
                <label className={`${LABEL} col-span-2`}>
                  Cadeau
                  <input
                    value={edition.valeurs.titre}
                    onChange={(e) => maj({ titre: e.target.value })}
                    maxLength={120}
                    placeholder="Un cours gratuit"
                    className={CHAMP}
                  />
                </label>
              </div>

              <label className={LABEL}>
                Type
                <select
                  value={edition.valeurs.type}
                  onChange={(e) => maj({ type: e.target.value as TypeRecompense })}
                  className={CHAMP}
                >
                  {(Object.keys(LIBELLES_TYPE_RECOMPENSE) as TypeRecompense[]).map((t) => (
                    <option key={t} value={t}>
                      {LIBELLES_TYPE_RECOMPENSE[t]}
                    </option>
                  ))}
                </select>
              </label>

              {edition.valeurs.type === "FORMATION_GRATUITE" && (
                <label className={LABEL}>
                  Formation offerte
                  <select
                    value={edition.valeurs.formationId ?? ""}
                    onChange={(e) => maj({ formationId: e.target.value || null })}
                    className={CHAMP}
                  >
                    <option value="">— Choisir —</option>
                    {formations.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.titre}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className={LABEL}>
                Description (visible dans l&apos;app)
                <textarea
                  value={edition.valeurs.description ?? ""}
                  onChange={(e) => maj({ description: e.target.value })}
                  maxLength={2000}
                  rows={3}
                  placeholder="Conditions, comment le cadeau est remis…"
                  className={CHAMP}
                />
              </label>

              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={edition.valeurs.actif}
                  onChange={(e) => maj({ actif: e.target.checked })}
                  className="accent-emerald-600"
                />
                Palier actif (visible dans l&apos;app et pris en compte)
              </label>

              {erreurForm && <p className="text-xs font-medium text-rose-600">{erreurForm}</p>}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t mt-2">
            <button className={BOUTON_SECONDAIRE} onClick={() => setEdition(null)} disabled={enCours}>
              Annuler
            </button>
            <button className={BOUTON_PRIMAIRE} onClick={enregistrer} disabled={enCours}>
              {enCours && <Loader2 className="w-4 h-4 animate-spin" />}
              Enregistrer
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
