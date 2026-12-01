// Classes partagées par les écrans de parrainage (même langage visuel que le reste du dashboard).

export const CARTE =
  "bg-white dark:bg-[#111c24] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs";

export const BOUTON_SECONDAIRE =
  "inline-flex items-center justify-center gap-2 rounded-xl text-xs font-bold bg-white dark:bg-transparent border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 h-10 px-4 cursor-pointer disabled:opacity-50";

export const BOUTON_PRIMAIRE =
  "inline-flex items-center justify-center gap-2 rounded-xl text-xs font-bold text-white h-10 px-4 bg-[#0a2d26] hover:bg-[#0a2d26]/90 dark:bg-emerald-600 dark:hover:bg-emerald-700 cursor-pointer disabled:opacity-50";

export const BOUTON_DANGER =
  "inline-flex items-center justify-center gap-2 rounded-xl text-xs font-bold text-white h-10 px-4 bg-rose-600 hover:bg-rose-700 cursor-pointer disabled:opacity-50";

export const CHAMP =
  "mt-1.5 w-full px-3 py-2 bg-slate-50 dark:bg-[#15222e] border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-[#0a2d26] dark:focus:border-emerald-500";

export const LABEL = "block text-xs font-bold text-slate-600 dark:text-slate-300";

export const formaterDate = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })
    : "—";

export const formaterNombre = (n: number) => n.toLocaleString("fr-FR");

export const LIBELLES_TYPE_RECOMPENSE = {
  FORMATION_GRATUITE: "Formation gratuite",
  REDUCTION: "Réduction",
  AUTRE: "Autre cadeau",
} as const;

export const LIBELLES_STATUT_RECOMPENSE = {
  DEBLOQUEE: "À remettre",
  REMISE: "Remis",
  REFUSEE: "Refusé",
} as const;

export const COULEURS_STATUT_RECOMPENSE = {
  DEBLOQUEE: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
  REMISE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400",
  REFUSEE: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
} as const;

export const LIBELLES_STATUT_FILLEUL = {
  EN_ATTENTE: "Profil incomplet",
  VALIDE: "Validé",
  INVALIDE: "Écarté",
} as const;

export const COULEURS_STATUT_FILLEUL = {
  EN_ATTENTE: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400",
  VALIDE: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400",
  INVALIDE: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400",
} as const;
