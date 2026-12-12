"use client";

import { useEffect, useState } from "react";
import { BarChart3, Banknote, Handshake, Settings2, Share2 } from "lucide-react";
import { useSession } from "@/app/lib/auth-client";
import { affiliationApi, EVENEMENT_RETRAITS } from "@/app/lib/api";
import InfoBanner from "@/app/components/InfoBanner";
import DetailParrain from "@/app/components/affiliation/DetailParrain";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import OngletStats from "./OngletStats";
import OngletRetraits from "./OngletRetraits";
import OngletPartenaires from "./OngletPartenaires";
import OngletReglages from "./OngletReglages";

type Onglet = "stats" | "retraits" | "partenaires" | "reglages";

// Alignés sur affiliation.controller.ts (backend).
const ROLES_GESTION = ["CHEF_CENTRE", "SUPER_ADMIN", "STAFF"];
// Réglages = Paramètres globaux (PATCH /parametres réservé au chef de centre).
const ROLES_REGLAGES = ["CHEF_CENTRE", "SUPER_ADMIN"];

export default function AffiliationPage() {
  const { data: session } = useSession();
  const role = ((session?.user as { role?: string } | undefined)?.role ?? "").toUpperCase();
  const peutGerer = ROLES_GESTION.includes(role);
  const peutModifierReglages = ROLES_REGLAGES.includes(role);

  const [onglet, setOnglet] = useState<Onglet>("stats");
  const [parrain, setParrain] = useState<{ id: string; nom: string } | null>(null);
  const [aPayer, setAPayer] = useState(0);

  useEffect(() => {
    if (!peutGerer) return;
    const charger = () =>
      affiliationApi
        .compteurRetraits()
        .then((r) => setAPayer(r.enAttente))
        .catch(() => {});
    charger();
    window.addEventListener(EVENEMENT_RETRAITS, charger);
    return () => window.removeEventListener(EVENEMENT_RETRAITS, charger);
  }, [peutGerer]);

  const ouvrirParrain = (id: string, nom: string) => setParrain({ id, nom });

  const onglets: { id: Onglet; label: string; icone: typeof Banknote; visible: boolean; pastille?: number }[] = [
    { id: "stats", label: "Statistiques", icone: BarChart3, visible: true },
    { id: "retraits", label: "Retraits", icone: Banknote, visible: peutGerer, pastille: aPayer },
    { id: "partenaires", label: "Partenaires", icone: Handshake, visible: true },
    { id: "reglages", label: "Réglages", icone: Settings2, visible: true },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-[#111c24] p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-xl">
            <Share2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">Parrainage</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Liens d&apos;invitation, cagnottes, retraits à l&apos;agence et partenaires officiels.
            </p>
          </div>
        </div>
        <div className="flex gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
          {onglets
            .filter((o) => o.visible)
            .map(({ id, label, icone: Icone, pastille }) => (
              <button
                key={id}
                onClick={() => setOnglet(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition ${
                  onglet === id
                    ? "bg-white dark:bg-[#111c24] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
                }`}
              >
                <Icone className="w-4 h-4" />
                {label}
                {!!pastille && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-amber-500 text-white text-[11px] flex items-center justify-center">
                    {pastille > 99 ? "99+" : pastille}
                  </span>
                )}
              </button>
            ))}
        </div>
      </div>

      {onglet === "stats" && (
        <InfoBanner title="Comment ça marche">
          Chaque utilisateur a un code et un lien d&apos;invitation dans l&apos;application. Chaque personne
          invitée rapporte un petit gain à sa cagnotte dès que son profil est complet (téléphone
          renseigné). Au seuil de retrait, l&apos;utilisateur demande son retrait dans l&apos;app : il apparaît
          dans « Retraits » ; payez-le à l&apos;agence puis confirmez. Son premier retrait payé fait de lui
          un partenaire officiel : il touche alors une commission à chaque inscription d&apos;un filleul à
          une formation. En cas de faux comptes, ouvrez le parrain et écartez les filleuls suspects :
          leurs gains sont retirés de sa cagnotte.
        </InfoBanner>
      )}

      {onglet === "stats" && <OngletStats onOuvrirParrain={ouvrirParrain} />}
      {onglet === "retraits" && peutGerer && <OngletRetraits onOuvrirParrain={ouvrirParrain} />}
      {onglet === "partenaires" && <OngletPartenaires onOuvrirParrain={ouvrirParrain} />}
      {onglet === "reglages" && <OngletReglages peutModifier={peutModifierReglages} />}

      <Dialog open={!!parrain} onOpenChange={(o) => !o && setParrain(null)}>
        <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Parrainage — {parrain?.nom}</DialogTitle>
          </DialogHeader>
          {parrain && <DetailParrain userId={parrain.id} peutGerer={peutGerer} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
