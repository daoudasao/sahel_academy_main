"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Loader2, MessageCircle, Send, Users } from "lucide-react";
import InfoBanner from "@/app/components/InfoBanner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/app/components/ui/dialog";
import {
  boursesApi,
  parametresApi,
  type DiffusionBourse,
  type ResultatDiffusion,
} from "@/app/lib/api";

type Statut = DiffusionBourse["statuts"][number];

type BourseResume = { id: string; titre: string };
type Candidat = {
  id: string;
  statut: string;
  nom?: string;
  email?: string;
  user?: { nom?: string; email?: string } | null;
};

const GROUPES: { value: Statut; label: string; desc: string; Icon: typeof CheckCircle2 }[] = [
  { value: "admis", label: "Candidats admis", desc: "Statut « Admis »", Icon: CheckCircle2 },
  { value: "enAttente", label: "Liste d'attente", desc: "Statut « En attente »", Icon: Clock },
];

/** Variables proposées ; le backend les remplace pour chaque candidat. */
const VARIABLES = [
  { cle: "{prenom}", label: "Prénom" },
  { cle: "{nom}", label: "Nom complet" },
  { cle: "{bourse}", label: "Bourse" },
  { cle: "{email}", label: "E-mail" },
];

/** Même règle que le backend (bourses.service › personnaliser). */
function personnaliser(gabarit: string, vars: Record<string, string>) {
  return gabarit.replace(/\{(\w+)\}/g, (brut, cle: string) => vars[cle.toLowerCase()] ?? brut);
}

export default function DiffusionPage() {
  const [bourses, setBourses] = useState<BourseResume[]>([]);
  const [bourseId, setBourseId] = useState("");
  // Candidatures de la bourse `pour` (chargement en cours tant que pour ≠ bourseId).
  const [charge, setCharge] = useState<{ pour: string; liste: Candidat[] }>({ pour: "", liste: [] });
  const [statuts, setStatuts] = useState<Statut[]>(["admis"]);
  const [titre, setTitre] = useState("");
  const [message, setMessage] = useState("Bonjour {prenom},\n\n");
  const [boutonWhatsapp, setBoutonWhatsapp] = useState(true);
  const [whatsapp, setWhatsapp] = useState<string | null>(null);
  const [confirmer, setConfirmer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState<ResultatDiffusion | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const champMessage = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Pré-sélection depuis la page candidatures (?bourse=<id>).
    const id = new URLSearchParams(window.location.search).get("bourse");
    boursesApi
      .list()
      .then((liste: BourseResume[]) => {
        setBourses(liste);
        if (id && liste.some((b) => b.id === id)) setBourseId(id);
      })
      .catch(() => setBourses([]));
    parametresApi.get().then((p) => setWhatsapp(p.whatsappSupport)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!bourseId) return;
    boursesApi
      .candidatures(bourseId)
      .then((liste: Candidat[]) => setCharge({ pour: bourseId, liste }))
      .catch(() => setCharge({ pour: bourseId, liste: [] }));
  }, [bourseId]);

  const choisirBourse = (id: string) => {
    setResultat(null);
    setBourseId(id);
  };

  const chargement = !!bourseId && charge.pour !== bourseId;
  const candidatures = useMemo(
    () => (bourseId && charge.pour === bourseId ? charge.liste : []),
    [bourseId, charge],
  );

  const bourse = bourses.find((b) => b.id === bourseId);
  const compte = (s: Statut) => candidatures.filter((c) => c.statut === s).length;
  const destinataires = useMemo(
    () => candidatures.filter((c) => (statuts as string[]).includes(c.statut)),
    [candidatures, statuts],
  );

  // Aperçu avec le premier destinataire (ou un exemple).
  const exemple = destinataires[0];
  const nomExemple = (exemple?.user?.nom || exemple?.nom || "Aminata Traoré").trim();
  const vars = {
    nom: nomExemple,
    prenom: nomExemple.split(/\s+/)[0],
    email: exemple?.user?.email || exemple?.email || "aminata@exemple.com",
    bourse: bourse?.titre || "Nom de la bourse",
  };

  const basculer = (s: Statut) =>
    setStatuts((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const insererVariable = (cle: string) => {
    const el = champMessage.current;
    if (!el) return setMessage((m) => m + cle);
    const debut = el.selectionStart ?? message.length;
    const fin = el.selectionEnd ?? message.length;
    setMessage(message.slice(0, debut) + cle + message.slice(fin));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(debut + cle.length, debut + cle.length);
    });
  };

  const peutEnvoyer =
    !!bourseId && statuts.length > 0 && destinataires.length > 0 && titre.trim() && message.trim();

  const envoyer = async () => {
    setEnvoi(true);
    setErreur(null);
    try {
      const r = await boursesApi.diffuser(bourseId, {
        statuts,
        titre: titre.trim(),
        message: message.trim(),
        boutonWhatsapp,
      });
      setResultat(r);
      setConfirmer(false);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Envoi impossible.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="w-full max-w-full space-y-4">
      <div className="w-full bg-gradient-to-r from-[#0a2d26] via-[#0d3b32] to-[#124b40] rounded-xl sm:rounded-2xl p-4 sm:p-5 text-white shadow-md relative overflow-hidden">
        <div className="absolute top-0 right-0 -mt-6 -mr-6 w-36 h-36 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-semibold border border-emerald-500/30">
            Diffusion aux candidats
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Messages groupés</h1>
          <p className="text-xs text-emerald-100/75">
            Un message personnalisé envoyé à chaque candidat d&apos;une bourse : dans son chat support et en notification.
          </p>
        </div>
      </div>

      <div className="page-body max-w-[1100px] mx-auto">
        <InfoBanner title="Comment ça marche ?">
          1. Choisissez la bourse et le ou les groupes (admis, liste d&apos;attente). 2. Rédigez le message : les
          variables comme <code>{"{prenom}"}</code> sont remplacées par les informations de chaque candidat.
          3. Chaque candidat le reçoit dans son <strong>chat support</strong> + une <strong>notification push</strong>.
        </InfoBanner>

        {resultat && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <strong>Message envoyé à {resultat.envoyes} candidat{resultat.envoyes > 1 ? "s" : ""}.</strong>
              {resultat.echecs > 0 && <span> {resultat.echecs} envoi(s) ont échoué.</span>}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
          <div className="space-y-6">
            {/* 1. Destinataires */}
            <section className="bg-white dark:bg-[#111c24] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">1. Destinataires</h3>
                  <p className="text-sm text-slate-500">Bourse et groupes de candidats.</p>
                </div>
              </div>

              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Bourse</label>
              <select
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111c24] px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                value={bourseId}
                onChange={(e) => choisirBourse(e.target.value)}
              >
                <option value="">-- Choisir une bourse --</option>
                {bourses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.titre}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                {GROUPES.map(({ value, label, desc, Icon }) => {
                  const actif = statuts.includes(value);
                  return (
                    <button
                      type="button"
                      key={value}
                      onClick={() => basculer(value)}
                      className={`flex items-center gap-3 rounded-xl border-2 p-4 text-left transition-all ${
                        actif
                          ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"
                          : "border-slate-200 dark:border-slate-800 hover:border-slate-300"
                      }`}
                    >
                      <Icon className={`w-6 h-6 shrink-0 ${actif ? "text-emerald-600" : "text-slate-400"}`} />
                      <div className="flex-1">
                        <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{label}</div>
                        <div className="text-xs text-slate-500">{desc}</div>
                      </div>
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                        {bourseId ? (chargement ? "…" : compte(value)) : "–"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 p-3 text-sm font-medium text-emerald-900 dark:text-emerald-200">
                <Send className="w-4 h-4 shrink-0" />
                {bourseId ? (
                  <span>
                    <strong>{destinataires.length}</strong> candidat{destinataires.length > 1 ? "s" : ""} recevra
                    {destinataires.length > 1 ? "ont" : ""} ce message.
                  </span>
                ) : (
                  <span>Choisissez une bourse pour voir les destinataires.</span>
                )}
              </div>
            </section>

            {/* 2. Message */}
            <section className="bg-white dark:bg-[#111c24] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">2. Message</h3>
                  <p className="text-sm text-slate-500">Personnalisé automatiquement pour chaque candidat.</p>
                </div>
              </div>

              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Titre de la notification <span className="text-red-500">*</span>
              </label>
              <input
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111c24] px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="Ex : {bourse} — prochaine étape"
                maxLength={120}
                value={titre}
                onChange={(e) => setTitre(e.target.value)}
              />

              <div className="mt-4 mb-2 flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-300 mr-1">
                  Message <span className="text-red-500">*</span>
                </span>
                {VARIABLES.map((v) => (
                  <button
                    type="button"
                    key={v.cle}
                    onClick={() => insererVariable(v.cle)}
                    className="rounded-full border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100"
                    title={`Insérer ${v.cle}`}
                  >
                    + {v.label}
                  </button>
                ))}
              </div>
              <textarea
                ref={champMessage}
                rows={8}
                maxLength={4000}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111c24] px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />

              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[#25D366]"
                  checked={boutonWhatsapp}
                  onChange={(e) => setBoutonWhatsapp(e.target.checked)}
                />
                <div className="text-sm">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Ajouter le bouton « Contactez-nous sur WhatsApp »
                  </div>
                  <div className="text-slate-500">
                    Ouvre WhatsApp vers le numéro du service client
                    {whatsapp ? (
                      <>
                        {" "}
                        (<strong>{whatsapp}</strong>)
                      </>
                    ) : null}
                    . Modifiable dans{" "}
                    <Link href="/dashboard/parametres" className="text-emerald-700 underline">
                      Paramètres
                    </Link>
                    .
                  </div>
                </div>
              </label>

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  disabled={!peutEnvoyer}
                  onClick={() => {
                    setErreur(null);
                    setConfirmer(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0a2d26] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a2d26]/90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  Envoyer à {destinataires.length} candidat{destinataires.length > 1 ? "s" : ""}
                </button>
              </div>
            </section>
          </div>

          {/* Aperçu */}
          <aside className="lg:sticky lg:top-4 self-start">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d171e] p-4">
              <div className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                Aperçu pour {vars.prenom}
              </div>
              <div className="mb-4 rounded-xl bg-white dark:bg-[#111c24] p-3 shadow-sm border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-400 mb-1">Notification</div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {personnaliser(titre, vars) || "Titre de la notification"}
                </div>
                <div className="text-xs text-slate-500 line-clamp-2">{personnaliser(message, vars)}</div>
              </div>
              <div className="text-[11px] font-semibold text-slate-400 mb-1">Chat support</div>
              <div className="rounded-2xl rounded-bl-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111c24] p-3 shadow-sm">
                <div className="mb-1 text-[11.5px] font-extrabold text-emerald-600">Support Sahel Academy</div>
                <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                  {personnaliser(message, vars)}
                </p>
                {boutonWhatsapp && (
                  <div className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2 text-sm font-bold text-white">
                    <MessageCircle className="w-4 h-4" />
                    Contactez-nous sur WhatsApp
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      <Dialog open={confirmer} onOpenChange={(o) => !envoi && setConfirmer(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmer l&apos;envoi</DialogTitle>
            <DialogDescription>
              {destinataires.length} candidat{destinataires.length > 1 ? "s" : ""} de « {bourse?.titre} » (
              {statuts.map((s) => GROUPES.find((g) => g.value === s)?.label).join(" + ")}) recevront ce message
              dans leur chat support et en notification. Cet envoi ne peut pas être annulé.
            </DialogDescription>
          </DialogHeader>
          {erreur && <p className="text-sm text-red-600">{erreur}</p>}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={envoi}
              onClick={() => setConfirmer(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={envoi}
              onClick={envoyer}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0a2d26] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {envoi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {envoi ? "Envoi en cours…" : "Envoyer"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
