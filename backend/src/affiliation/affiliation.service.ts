import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  StatutParrainage,
  StatutRetrait,
  TypeMouvementAffiliation,
  TypeNotification,
} from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NON_SUPPRIME } from '../corbeille/corbeille.util';
import { estEquipe, nomDe } from '../auth/roles.util';
import { ParametresService } from '../parametres/parametres.service';
import {
  ChangerStatutFilleulDto,
  EnregistrerClicDto,
  TraiterRetraitDto,
} from './dto/affiliation.dto';

/** Sans 0/O, 1/I/L : un code lisible à l'oral et recopiable sans erreur. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const LONGUEUR_CODE = 6;

/** Délai après la création du compte pendant lequel on peut saisir un code. */
const DELAI_RATTACHEMENT_JOURS = 7;

/** Écran de l'app ouvert par les notifications de parrainage. */
export const ROUTE_PARRAINAGE = '/parrainage';
export const CIBLE_PARRAINAGE = 'parrainage';

/**
 * Filleul qui compte pour son parrain : validé (profil complet), compte
 * toujours actif (non supprimé) et non banni.
 */
const FILLEUL_COMPTE: Prisma.UserWhereInput = {
  parrainageStatut: StatutParrainage.VALIDE,
  actif: true,
  OR: [{ banned: null }, { banned: false }],
};

type Utilisateur = {
  id: string;
  role?: string | null;
  nom?: string | null;
  name?: string | null;
};

/** Prénom seul : un parrain ne voit pas l'identité complète de ses filleuls. */
function prenom(nom?: string | null): string {
  const p = (nom ?? '').trim().split(/\s+/)[0];
  return p || 'Membre';
}

function normaliserCode(code: string): string {
  return code.trim().toUpperCase();
}

/** Entier positif ou nul lu dans les Paramètres (valeur de repli sinon). */
function entier(valeur: string | undefined, repli: number): number {
  const n = Number.parseInt(valeur ?? '', 10);
  return Number.isFinite(n) && n >= 0 ? n : repli;
}

/** « 5 000 F » */
export function formaterFcfa(montant: number): string {
  return `${montant.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} F`;
}

export type ReglesParrainage = {
  gainInvitation: number;
  seuilRetrait: number;
  commissionPartenaire: number;
};

function lienInvitation(code: string): string {
  const base = (
    process.env.SITE_PUBLIC_URL || 'https://sahel-academy.com'
  ).replace(/\/+$/, '');
  // Sous /app/ : les App Links Android ouvrent directement l'application
  // si elle est installée ; sinon le site affiche la page d'invitation.
  return `${base}/app/invite/${code}`;
}

@Injectable()
export class AffiliationService {
  private readonly logger = new Logger(AffiliationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly parametres: ParametresService,
  ) {}

  // ─────────────────────────────────────────
  // Code de parrainage
  // ─────────────────────────────────────────

  private genererCode(): string {
    let code = '';
    for (let i = 0; i < LONGUEUR_CODE; i++)
      code += ALPHABET[randomInt(ALPHABET.length)];
    return code;
  }

  /** Code du compte, créé au premier besoin (les anciens comptes n'en ont pas). */
  private async codeDe(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { codeParrainage: true },
    });
    if (!user) throw new NotFoundException('Utilisateur non trouvé');
    if (user.codeParrainage) return user.codeParrainage;

    for (let essai = 0; essai < 8; essai++) {
      const code = this.genererCode();
      try {
        const maj = await this.prisma.user.updateMany({
          where: { id: userId, codeParrainage: null },
          data: { codeParrainage: code },
        });
        if (maj.count === 1) return code;
        // Attribué entre-temps par une requête concurrente : on le relit.
        const relu = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { codeParrainage: true },
        });
        if (relu?.codeParrainage) return relu.codeParrainage;
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        )
          continue;
        throw e;
      }
    }
    throw new ConflictException(
      'Impossible de générer un code de parrainage, réessayez.',
    );
  }

  private compterFilleuls(parrainId: string) {
    return this.prisma.user.count({ where: { parrainId, ...FILLEUL_COMPTE } });
  }

  // ─────────────────────────────────────────
  // Règles et cagnotte
  // ─────────────────────────────────────────

  /** Gain par invitation, seuil de retrait et commission par défaut (Paramètres). */
  async regles(): Promise<ReglesParrainage> {
    const p = await this.parametres.lire();
    return {
      gainInvitation: entier(p.gainInvitationParrainage, 1),
      seuilRetrait: Math.max(1, entier(p.seuilRetraitParrainage, 5000)),
      commissionPartenaire: entier(p.commissionPartenaire, 0),
    };
  }

  /** Solde de la cagnotte : somme des gains moins les retraits payés. */
  private async solde(
    userId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const r = await client.mouvementAffiliation.aggregate({
      where: { userId },
      _sum: { montant: true },
    });
    return r._sum.montant ?? 0;
  }

  private retraitEnCours(
    userId: string,
    client: Prisma.TransactionClient = this.prisma,
  ) {
    return client.retraitAffiliation.findFirst({
      where: { userId, statut: StatutRetrait.EN_ATTENTE },
      select: { id: true, montant: true, demandeLe: true },
    });
  }

  /**
   * Ajoute un gain à la cagnotte, une seule fois par `cle` (rejouable sans
   * doublon). Prévient le bénéficiaire, et lui dit quand il peut retirer.
   * Renvoie true si le gain a été ajouté.
   */
  private async crediter(gain: {
    userId: string;
    type: TypeMouvementAffiliation;
    montant: number;
    cle: string;
    libelle: string;
    filleulId?: string;
    formationId?: string;
    notification?: { titre: string; message: string };
  }): Promise<boolean> {
    if (gain.montant <= 0) return false;
    const avant = await this.solde(gain.userId);
    const cree = await this.prisma.mouvementAffiliation.createMany({
      data: [
        {
          userId: gain.userId,
          type: gain.type,
          montant: gain.montant,
          cle: gain.cle,
          libelle: gain.libelle,
          filleulId: gain.filleulId,
          formationId: gain.formationId,
        },
      ],
      skipDuplicates: true,
    });
    if (cree.count === 0) return false;

    const { seuilRetrait } = await this.regles();
    const apres = avant + gain.montant;
    const seuilFranchi =
      avant < seuilRetrait &&
      apres >= seuilRetrait &&
      !(await this.retraitEnCours(gain.userId));

    const notif = seuilFranchi
      ? {
          titre: 'Votre cagnotte est prête 💰',
          message: `Vous avez ${formaterFcfa(apres)} de gains de parrainage. Demandez votre retrait dans l'application, puis passez le récupérer à l'agence Sahel Academy.`,
        }
      : gain.notification;
    if (notif) this.notifier(gain.userId, notif.titre, notif.message);
    return true;
  }

  /** Notification de parrainage : un échec d'envoi ne bloque jamais l'action. */
  private notifier(userId: string, titre: string, message: string) {
    void this.notifications
      .creerPourUtilisateurs([userId], {
        type: TypeNotification.systeme,
        titre,
        message,
        cible: CIBLE_PARRAINAGE,
        envoyePar: 'Sahel Academy',
        route: ROUTE_PARRAINAGE,
      })
      .catch((e) =>
        this.logger.warn(
          `Notification de parrainage non envoyée : ${(e as Error)?.message}`,
        ),
      );
  }

  /** Gain du parrain quand un filleul est validé (profil complet). */
  private async crediterInvitation(filleulId: string) {
    const f = await this.prisma.user.findUnique({
      where: { id: filleulId },
      select: { nom: true, parrainId: true, parrainageStatut: true },
    });
    if (!f?.parrainId || f.parrainageStatut !== StatutParrainage.VALIDE) return;
    const { gainInvitation } = await this.regles();
    await this.crediter({
      userId: f.parrainId,
      type: TypeMouvementAffiliation.INVITATION,
      montant: gainInvitation,
      cle: `INV:${filleulId}`,
      libelle: `${prenom(f.nom)} a rejoint Sahel Academy`,
      filleulId,
    });
  }

  /**
   * Commission du partenaire quand son filleul est inscrit à une formation :
   * montant fixe (celui de la formation, sinon celui des Paramètres), une fois
   * par filleul et par formation. Le parrain doit déjà être partenaire.
   * N'échoue jamais : appelé après chaque inscription.
   */
  async crediterCommission(filleulId: string, formationId: string) {
    try {
      const [f, formation] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: filleulId },
          select: {
            nom: true,
            parrainageStatut: true,
            parrain: {
              select: {
                id: true,
                actif: true,
                banned: true,
                partenaireDepuis: true,
              },
            },
          },
        }),
        this.prisma.formation.findFirst({
          where: { id: formationId, ...NON_SUPPRIME },
          select: { titre: true, estBourse: true, commissionPartenaire: true },
        }),
      ]);
      const parrain = f?.parrain;
      if (!f || !parrain || !formation) return;
      if (f.parrainageStatut === StatutParrainage.INVALIDE) return;
      if (!parrain.partenaireDepuis || !parrain.actif || parrain.banned) return;
      // Formation offerte par une bourse : pas de paiement, pas de commission.
      if (formation.estBourse) return;

      const montant =
        formation.commissionPartenaire ??
        (await this.regles()).commissionPartenaire;
      await this.crediter({
        userId: parrain.id,
        type: TypeMouvementAffiliation.COMMISSION,
        montant,
        cle: `COM:${filleulId}:${formationId}`,
        libelle: `${prenom(f.nom)} s'est inscrit à « ${formation.titre} »`,
        filleulId,
        formationId,
        notification: {
          titre: 'Commission gagnée 🎉',
          message: `+${formaterFcfa(montant)} : ${prenom(f.nom)} s'est inscrit à la formation « ${formation.titre} » grâce à vous.`,
        },
      });
    } catch (e) {
      this.logger.error(
        `Commission de parrainage non calculée (${filleulId}, ${formationId})`,
        (e as Error)?.stack,
      );
    }
  }

  // ─────────────────────────────────────────
  // Côté utilisateur
  // ─────────────────────────────────────────

  /** Tout l'espace parrainage de l'utilisateur connecté. */
  async monEspace(userId: string) {
    const code = await this.codeDe(userId);
    const [
      regles,
      solde,
      enCours,
      totaux,
      nbValides,
      nbEnAttente,
      filleuls,
      mouvements,
      retraits,
      moi,
    ] = await Promise.all([
      this.regles(),
      this.solde(userId),
      this.retraitEnCours(userId),
      this.prisma.mouvementAffiliation.groupBy({
        by: ['type'],
        where: { userId },
        _sum: { montant: true },
      }),
      this.compterFilleuls(userId),
      this.prisma.user.count({
        where: {
          parrainId: userId,
          parrainageStatut: StatutParrainage.EN_ATTENTE,
          actif: true,
        },
      }),
      this.prisma.user.findMany({
        where: {
          parrainId: userId,
          actif: true,
          parrainageStatut: { not: StatutParrainage.INVALIDE },
        },
        select: { nom: true, parraineLe: true, parrainageStatut: true },
        orderBy: { parraineLe: 'desc' },
        take: 100,
      }),
      this.prisma.mouvementAffiliation.findMany({
        where: { userId },
        select: {
          id: true,
          type: true,
          montant: true,
          libelle: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.retraitAffiliation.findMany({
        where: { userId },
        select: {
          id: true,
          montant: true,
          statut: true,
          demandeLe: true,
          traiteLe: true,
          note: true,
        },
        orderBy: { demandeLe: 'desc' },
        take: 20,
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { parrainId: true, createdAt: true, partenaireDepuis: true },
      }),
    ]);

    const total = (t: TypeMouvementAffiliation) =>
      totaux.find((x) => x.type === t)?._sum.montant ?? 0;

    return {
      code,
      lien: lienInvitation(code),
      regles,
      solde,
      // Progression vers le seuil de retrait (0 → 1).
      progression: Math.min(1, Math.max(0, solde) / regles.seuilRetrait),
      peutRetirer: !enCours && solde >= regles.seuilRetrait,
      retraitEnCours: enCours,
      partenaire: !!moi?.partenaireDepuis,
      partenaireDepuis: moi?.partenaireDepuis ?? null,
      gainsInvitations: total(TypeMouvementAffiliation.INVITATION),
      gainsCommissions: total(TypeMouvementAffiliation.COMMISSION),
      totalRetire: -total(TypeMouvementAffiliation.RETRAIT),
      filleulsValides: nbValides,
      filleulsEnAttente: nbEnAttente,
      filleuls: filleuls.map((f) => ({
        prenom: prenom(f.nom),
        date: f.parraineLe,
        valide: f.parrainageStatut === StatutParrainage.VALIDE,
      })),
      mouvements,
      retraits,
      // L'app propose la saisie d'un code tant que c'est possible.
      peutSaisirCode: !moi?.parrainId && this.dansLeDelai(moi?.createdAt),
    };
  }

  /**
   * Demande de retrait de toute la cagnotte, à payer à l'agence. Possible dès
   * le seuil atteint, une demande à la fois.
   */
  async demanderRetrait(user: Utilisateur) {
    if (estEquipe(user)) {
      throw new BadRequestException(
        "Les comptes de l'équipe n'ont pas de cagnotte de parrainage.",
      );
    }
    const { seuilRetrait } = await this.regles();
    try {
      const retrait = await this.prisma.$transaction(
        async (tx) => {
          if (await this.retraitEnCours(user.id, tx)) {
            throw new ConflictException(
              'Vous avez déjà une demande de retrait en cours.',
            );
          }
          const solde = await this.solde(user.id, tx);
          if (solde < seuilRetrait) {
            throw new BadRequestException(
              `Le retrait est possible à partir de ${formaterFcfa(seuilRetrait)} (vous avez ${formaterFcfa(Math.max(0, solde))}).`,
            );
          }
          return tx.retraitAffiliation.create({
            data: { userId: user.id, montant: solde },
            select: { id: true, montant: true, statut: true, demandeLe: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      this.logger.log(
        `Parrainage : retrait de ${retrait.montant} F demandé par ${user.id}`,
      );
      return retrait;
    } catch (e) {
      // Deux demandes simultanées : la seconde échoue à la sérialisation.
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2034'
      ) {
        throw new ConflictException(
          'Vous avez déjà une demande de retrait en cours.',
        );
      }
      throw e;
    }
  }

  private dansLeDelai(createdAt?: Date | null): boolean {
    if (!createdAt) return false;
    const limite = DELAI_RATTACHEMENT_JOURS * 24 * 3600 * 1000;
    return Date.now() - createdAt.getTime() <= limite;
  }

  /** Infos publiques d'un code (page d'invitation du site, champ de l'app). */
  async verifierCode(code: string) {
    const parrain = await this.prisma.user.findFirst({
      where: { codeParrainage: normaliserCode(code), actif: true },
      select: { nom: true },
    });
    return parrain
      ? { valide: true, prenom: prenom(parrain.nom) }
      : { valide: false };
  }

  /** Ouverture d'un lien d'invitation (statistiques). Codes inconnus ignorés. */
  async enregistrerClic(dto: EnregistrerClicDto) {
    const code = normaliserCode(dto.code);
    const existe = await this.prisma.user.count({
      where: { codeParrainage: code },
    });
    if (existe) {
      await this.prisma.clicParrainage.create({
        data: { code, plateforme: dto.plateforme },
      });
    }
    return { ok: true };
  }

  /**
   * Rattache l'utilisateur connecté à un parrain. Une seule fois, dans les
   * 7 jours suivant la création du compte. Le filleul ne compte qu'une fois
   * son profil complet (téléphone renseigné).
   */
  async rattacher(user: Utilisateur, codeSaisi: string) {
    if (estEquipe(user)) {
      throw new BadRequestException(
        "Les comptes de l'équipe ne peuvent pas être parrainés.",
      );
    }
    const moi = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        parrainId: true,
        createdAt: true,
        codeParrainage: true,
      },
    });
    if (!moi) throw new NotFoundException('Utilisateur non trouvé');
    if (moi.parrainId)
      throw new ConflictException('Vous avez déjà un parrain.');
    if (!this.dansLeDelai(moi.createdAt)) {
      throw new BadRequestException(
        `Le code de parrainage doit être saisi dans les ${DELAI_RATTACHEMENT_JOURS} jours suivant l'inscription.`,
      );
    }

    const code = normaliserCode(codeSaisi);
    const parrain = await this.prisma.user.findFirst({
      where: { codeParrainage: code, actif: true },
      select: { id: true, nom: true, parrainId: true },
    });
    if (!parrain) throw new NotFoundException('Code de parrainage inconnu.');
    if (parrain.id === moi.id) {
      throw new BadRequestException(
        'Vous ne pouvez pas utiliser votre propre code.',
      );
    }
    // Pas de parrainage croisé (A parraine B qui parraine A).
    if (parrain.parrainId === moi.id) {
      throw new BadRequestException(
        'Ce code appartient à votre propre filleul.',
      );
    }

    // `parrainId: null` dans le where : protège d'une double saisie simultanée.
    const maj = await this.prisma.user.updateMany({
      where: { id: moi.id, parrainId: null },
      data: {
        parrainId: parrain.id,
        parraineLe: new Date(),
        parrainageStatut: StatutParrainage.EN_ATTENTE,
      },
    });
    if (maj.count === 0)
      throw new ConflictException('Vous avez déjà un parrain.');

    this.logger.log(`Parrainage : ${moi.id} rattaché à ${parrain.id}`);
    await this.validerSiProfilComplet(moi.id);
    return { parrain: prenom(parrain.nom) };
  }

  /**
   * Passe un filleul EN_ATTENTE à VALIDE dès que son profil est complet
   * (téléphone renseigné), puis crédite son parrain.
   * Appelé après le rattachement et après chaque mise à jour du profil.
   * N'échoue jamais : le parrainage ne doit pas bloquer une mise à jour de profil.
   */
  async validerSiProfilComplet(userId: string): Promise<void> {
    try {
      const u = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          parrainId: true,
          parrainageStatut: true,
          telephone: true,
          actif: true,
        },
      });
      if (!u?.parrainId || u.parrainageStatut !== StatutParrainage.EN_ATTENTE)
        return;
      if (!u.actif || !u.telephone?.trim()) return;

      const maj = await this.prisma.user.updateMany({
        where: { id: userId, parrainageStatut: StatutParrainage.EN_ATTENTE },
        data: {
          parrainageStatut: StatutParrainage.VALIDE,
          parrainageValideLe: new Date(),
        },
      });
      if (maj.count === 1) await this.crediterInvitation(userId);
    } catch (e) {
      this.logger.error(
        `Validation du parrainage de ${userId} impossible`,
        (e as Error)?.stack,
      );
    }
  }

  // ─────────────────────────────────────────
  // Admin : statistiques
  // ─────────────────────────────────────────

  async stats(jours = 30) {
    const depuis = new Date();
    depuis.setHours(0, 0, 0, 0);
    depuis.setDate(depuis.getDate() - (jours - 1));

    const [
      valides,
      enAttente,
      invalides,
      parrains,
      partenaires,
      clics,
      clicsPeriode,
      parType,
      soldeTotal,
      retraitsEnAttente,
      recents,
      clicsRecents,
    ] = await Promise.all([
      this.prisma.user.count({
        where: { parrainId: { not: null }, ...FILLEUL_COMPTE },
      }),
      this.prisma.user.count({
        where: {
          parrainId: { not: null },
          parrainageStatut: StatutParrainage.EN_ATTENTE,
          actif: true,
        },
      }),
      this.prisma.user.count({
        where: {
          parrainId: { not: null },
          parrainageStatut: StatutParrainage.INVALIDE,
        },
      }),
      this.prisma.user.groupBy({
        by: ['parrainId'],
        where: { parrainId: { not: null }, ...FILLEUL_COMPTE },
      }),
      this.prisma.user.count({ where: { partenaireDepuis: { not: null } } }),
      this.prisma.clicParrainage.count(),
      this.prisma.clicParrainage.count({
        where: { createdAt: { gte: depuis } },
      }),
      this.prisma.mouvementAffiliation.groupBy({
        by: ['type'],
        _sum: { montant: true },
      }),
      this.prisma.mouvementAffiliation.aggregate({ _sum: { montant: true } }),
      this.prisma.retraitAffiliation.aggregate({
        where: { statut: StatutRetrait.EN_ATTENTE },
        _count: { _all: true },
        _sum: { montant: true },
      }),
      this.prisma.user.findMany({
        where: { parrainId: { not: null }, parraineLe: { gte: depuis } },
        select: { parraineLe: true },
      }),
      this.prisma.clicParrainage.findMany({
        where: { createdAt: { gte: depuis } },
        select: { createdAt: true },
      }),
    ]);

    // Série jour par jour (inscriptions parrainées et clics sur les liens).
    const cle = (d: Date) => d.toISOString().slice(0, 10);
    const parJour = new Map<
      string,
      { date: string; inscriptions: number; clics: number }
    >();
    for (let i = 0; i < jours; i++) {
      const d = new Date(depuis);
      d.setDate(depuis.getDate() + i);
      parJour.set(cle(d), { date: cle(d), inscriptions: 0, clics: 0 });
    }
    for (const r of recents) {
      const j = r.parraineLe && parJour.get(cle(r.parraineLe));
      if (j) j.inscriptions++;
    }
    for (const c of clicsRecents) {
      const j = parJour.get(cle(c.createdAt));
      if (j) j.clics++;
    }
    const total = (t: TypeMouvementAffiliation) =>
      parType.find((x) => x.type === t)?._sum.montant ?? 0;

    return {
      filleulsValides: valides,
      filleulsEnAttente: enAttente,
      filleulsInvalides: invalides,
      parrainsActifs: parrains.length,
      partenaires,
      clics,
      clicsPeriode,
      inscriptionsPeriode: recents.length,
      // Part des liens ouverts sur la période qui ont abouti à une inscription.
      // Plafonnée à 100 % : un code saisi à la main ne passe par aucun lien.
      conversion: clicsPeriode
        ? Math.min(1, recents.length / clicsPeriode)
        : null,
      cagnotte: {
        gainsInvitations: total(TypeMouvementAffiliation.INVITATION),
        gainsCommissions: total(TypeMouvementAffiliation.COMMISSION),
        totalPaye: -total(TypeMouvementAffiliation.RETRAIT),
        // Ce que Sahel Academy doit encore aux parrains.
        soldeDu: soldeTotal._sum.montant ?? 0,
      },
      retraitsEnAttente: {
        nombre: retraitsEnAttente._count._all,
        montant: retraitsEnAttente._sum.montant ?? 0,
      },
      serie: [...parJour.values()],
    };
  }

  /** Soldes de plusieurs comptes en une requête. */
  private async soldes(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const lignes = await this.prisma.mouvementAffiliation.groupBy({
      by: ['userId'],
      where: { userId: { in: ids } },
      _sum: { montant: true },
    });
    return new Map(lignes.map((l) => [l.userId, l._sum.montant ?? 0]));
  }

  /** Classement des parrains par nombre de filleuls validés. */
  async classement(limite = 50) {
    const groupes = await this.prisma.user.groupBy({
      by: ['parrainId'],
      where: { parrainId: { not: null }, ...FILLEUL_COMPTE },
      _count: { _all: true },
      orderBy: { _count: { parrainId: 'desc' } },
      take: Math.min(Math.max(limite, 1), 200),
    });
    const ids = groupes.map((g) => g.parrainId!).filter(Boolean);
    const [users, enAttente, soldes] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          nom: true,
          email: true,
          telephone: true,
          image: true,
          codeParrainage: true,
          partenaireDepuis: true,
        },
      }),
      this.prisma.user.groupBy({
        by: ['parrainId'],
        where: {
          parrainId: { in: ids },
          parrainageStatut: StatutParrainage.EN_ATTENTE,
          actif: true,
        },
        _count: { _all: true },
      }),
      this.soldes(ids),
    ]);
    return groupes.map((g, i) => ({
      rang: i + 1,
      user: users.find((u) => u.id === g.parrainId) ?? null,
      filleulsValides: g._count._all,
      filleulsEnAttente:
        enAttente.find((e) => e.parrainId === g.parrainId)?._count._all ?? 0,
      solde: soldes.get(g.parrainId!) ?? 0,
    }));
  }

  /** Partenaires officiels, avec leurs commissions et leur solde. */
  async partenaires() {
    const users = await this.prisma.user.findMany({
      where: { partenaireDepuis: { not: null } },
      select: {
        id: true,
        nom: true,
        email: true,
        telephone: true,
        image: true,
        codeParrainage: true,
        partenaireDepuis: true,
        _count: { select: { filleuls: { where: FILLEUL_COMPTE } } },
      },
      orderBy: { partenaireDepuis: 'desc' },
      take: 500,
    });
    const ids = users.map((u) => u.id);
    const [soldes, commissions] = await Promise.all([
      this.soldes(ids),
      this.prisma.mouvementAffiliation.groupBy({
        by: ['userId'],
        where: {
          userId: { in: ids },
          type: TypeMouvementAffiliation.COMMISSION,
        },
        _sum: { montant: true },
        _count: { _all: true },
      }),
    ]);
    return users.map(({ _count, ...u }) => {
      const c = commissions.find((x) => x.userId === u.id);
      return {
        user: u,
        filleulsValides: _count.filleuls,
        inscriptions: c?._count._all ?? 0,
        commissions: c?._sum.montant ?? 0,
        solde: soldes.get(u.id) ?? 0,
      };
    });
  }

  /** Fiche parrainage d'un utilisateur (dashboard). */
  async detailParrain(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        nom: true,
        email: true,
        telephone: true,
        codeParrainage: true,
        parraineLe: true,
        parrainageStatut: true,
        partenaireDepuis: true,
        parrain: { select: { id: true, nom: true, email: true } },
      },
    });
    if (!user) throw new NotFoundException('Utilisateur non trouvé');
    const [filleuls, mouvements, retraits, nbValides, solde] =
      await Promise.all([
        this.prisma.user.findMany({
          where: { parrainId: userId },
          select: {
            id: true,
            nom: true,
            email: true,
            telephone: true,
            actif: true,
            createdAt: true,
            parraineLe: true,
            parrainageStatut: true,
            parrainageValideLe: true,
          },
          orderBy: { parraineLe: 'desc' },
        }),
        this.prisma.mouvementAffiliation.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        this.prisma.retraitAffiliation.findMany({
          where: { userId },
          orderBy: { demandeLe: 'desc' },
        }),
        this.compterFilleuls(userId),
        this.solde(userId),
      ]);
    return {
      user,
      filleulsValides: nbValides,
      solde,
      filleuls,
      mouvements,
      retraits,
    };
  }

  /**
   * Écarte (fraude, faux compte) ou rétablit un filleul. L'écarter retire de
   * la cagnotte du parrain le gain et les commissions qu'il a rapportés ; le
   * rétablir les rend.
   */
  async changerStatutFilleul(filleulId: string, dto: ChangerStatutFilleulDto) {
    const f = await this.prisma.user.findUnique({
      where: { id: filleulId },
      select: { parrainId: true, telephone: true },
    });
    if (!f?.parrainId)
      throw new NotFoundException("Cet utilisateur n'a pas de parrain.");

    // Rétablir un filleul au profil incomplet le remet en attente.
    const statut =
      dto.statut === 'VALIDE' && !f.telephone?.trim()
        ? StatutParrainage.EN_ATTENTE
        : (dto.statut as StatutParrainage);
    await this.prisma.user.update({
      where: { id: filleulId },
      data: {
        parrainageStatut: statut,
        parrainageValideLe:
          statut === StatutParrainage.VALIDE ? new Date() : null,
      },
    });

    if (statut === StatutParrainage.INVALIDE) {
      await this.prisma.mouvementAffiliation.deleteMany({
        where: {
          filleulId,
          type: {
            in: [
              TypeMouvementAffiliation.INVITATION,
              TypeMouvementAffiliation.COMMISSION,
            ],
          },
        },
      });
    } else {
      if (statut === StatutParrainage.VALIDE)
        await this.crediterInvitation(filleulId);
      const inscriptions = await this.prisma.inscription.findMany({
        where: { userId: filleulId },
        select: { formationId: true },
      });
      for (const i of inscriptions)
        await this.crediterCommission(filleulId, i.formationId);
    }
    return { statut };
  }

  // ─────────────────────────────────────────
  // Admin : retraits à l'agence
  // ─────────────────────────────────────────

  listerRetraits(statut?: StatutRetrait) {
    return this.prisma.retraitAffiliation.findMany({
      where: statut ? { statut } : {},
      include: {
        user: {
          select: {
            id: true,
            nom: true,
            email: true,
            telephone: true,
            image: true,
            codeParrainage: true,
            partenaireDepuis: true,
          },
        },
      },
      orderBy: { demandeLe: 'desc' },
      take: 500,
    });
  }

  compteurRetraits() {
    return this.prisma.retraitAffiliation
      .count({ where: { statut: StatutRetrait.EN_ATTENTE } })
      .then((enAttente) => ({ enAttente }));
  }

  /**
   * Retrait payé à l'agence (déduit de la cagnotte) ou refusé. Le premier
   * retrait payé fait de l'utilisateur un partenaire officiel.
   */
  async traiterRetrait(id: string, dto: TraiterRetraitDto, admin: Utilisateur) {
    const r = await this.prisma.retraitAffiliation.findUnique({
      where: { id },
    });
    if (!r) throw new NotFoundException('Demande de retrait introuvable.');
    if (r.statut !== StatutRetrait.EN_ATTENTE) {
      throw new ConflictException('Cette demande a déjà été traitée.');
    }
    const paye = dto.decision === 'payer';
    const note = dto.note?.trim() || null;

    const devientPartenaire = await this.prisma.$transaction(async (tx) => {
      const maj = await tx.retraitAffiliation.updateMany({
        where: { id, statut: StatutRetrait.EN_ATTENTE },
        data: {
          statut: paye ? StatutRetrait.PAYE : StatutRetrait.REFUSE,
          traiteLe: new Date(),
          traiteParId: admin.id,
          traiteParNom: nomDe(admin),
          note,
        },
      });
      if (maj.count === 0)
        throw new ConflictException('Cette demande a déjà été traitée.');
      if (!paye) return false;

      await tx.mouvementAffiliation.create({
        data: {
          userId: r.userId,
          type: TypeMouvementAffiliation.RETRAIT,
          montant: -r.montant,
          cle: `RET:${id}`,
          libelle: "Retrait payé à l'agence",
        },
      });
      const partenaire = await tx.user.updateMany({
        where: { id: r.userId, partenaireDepuis: null },
        data: { partenaireDepuis: new Date() },
      });
      return partenaire.count === 1;
    });

    if (!paye) {
      this.notifier(
        r.userId,
        'Demande de retrait refusée',
        note
          ? `Votre demande de retrait de ${formaterFcfa(r.montant)} a été refusée : ${note}`
          : `Votre demande de retrait de ${formaterFcfa(r.montant)} a été refusée. Contactez le service client pour en savoir plus.`,
      );
    } else if (devientPartenaire) {
      const { commissionPartenaire } = await this.regles();
      this.notifier(
        r.userId,
        'Bienvenue parmi les partenaires officiels 🤝',
        `Votre retrait de ${formaterFcfa(r.montant)} est payé et vous êtes désormais partenaire officiel de Sahel Academy ! Invitez des personnes à suivre une formation : vous touchez une commission${commissionPartenaire > 0 ? ` (${formaterFcfa(commissionPartenaire)})` : ''} à chaque inscription.`,
      );
    } else {
      this.notifier(
        r.userId,
        'Retrait payé ✅',
        `Votre retrait de ${formaterFcfa(r.montant)} vous a été payé. Merci de faire grandir Sahel Academy !`,
      );
    }
    return this.prisma.retraitAffiliation.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, nom: true, partenaireDepuis: true } },
      },
    });
  }
}
