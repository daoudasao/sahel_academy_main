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
  StatutRecompense,
  TypeNotification,
  TypeRecompense,
} from '@prisma/client';
import { randomInt } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NON_SUPPRIME } from '../corbeille/corbeille.util';
import { estEquipe, nomDe } from '../auth/roles.util';
import {
  ChangerStatutFilleulDto,
  CreatePalierDto,
  EnregistrerClicDto,
  TraiterRecompenseDto,
  UpdatePalierDto,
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
  // Côté utilisateur
  // ─────────────────────────────────────────

  /** Tout l'espace parrainage de l'utilisateur connecté. */
  async monEspace(userId: string) {
    const code = await this.codeDe(userId);
    const [nbValides, nbEnAttente, paliers, recompenses, filleuls, moi] =
      await Promise.all([
        this.compterFilleuls(userId),
        this.prisma.user.count({
          where: {
            parrainId: userId,
            parrainageStatut: StatutParrainage.EN_ATTENTE,
            actif: true,
          },
        }),
        this.paliersActifs(),
        this.prisma.recompenseAffiliation.findMany({
          where: { userId },
          include: {
            palier: {
              include: { formation: { select: { id: true, titre: true } } },
            },
          },
          orderBy: { debloqueeLe: 'desc' },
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
        this.prisma.user.findUnique({
          where: { id: userId },
          select: { parrainId: true, createdAt: true },
        }),
      ]);

    const prochain = paliers.find((p) => p.seuil > nbValides) ?? null;
    const precedentSeuil =
      [...paliers].reverse().find((p) => p.seuil <= nbValides)?.seuil ?? 0;

    return {
      code,
      lien: lienInvitation(code),
      filleulsValides: nbValides,
      filleulsEnAttente: nbEnAttente,
      prochainPalier: prochain,
      // Progression entre le palier franchi précédent et le suivant (0 → 1).
      progression: prochain
        ? Math.min(
            1,
            (nbValides - precedentSeuil) /
              Math.max(1, prochain.seuil - precedentSeuil),
          )
        : 1,
      paliers: paliers.map((p) => ({ ...p, atteint: nbValides >= p.seuil })),
      recompenses,
      filleuls: filleuls.map((f) => ({
        prenom: prenom(f.nom),
        date: f.parraineLe,
        valide: f.parrainageStatut === StatutParrainage.VALIDE,
      })),
      // L'app propose la saisie d'un code tant que c'est possible.
      peutSaisirCode: !moi?.parrainId && this.dansLeDelai(moi?.createdAt),
    };
  }

  paliersActifs() {
    return this.prisma.palierAffiliation.findMany({
      where: { actif: true },
      include: { formation: { select: { id: true, titre: true } } },
      orderBy: { seuil: 'asc' },
    });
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
   * (téléphone renseigné), puis met à jour les paliers de son parrain.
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
      if (maj.count === 1) await this.debloquerPaliers(u.parrainId);
    } catch (e) {
      this.logger.error(
        `Validation du parrainage de ${userId} impossible`,
        (e as Error)?.stack,
      );
    }
  }

  /**
   * Crée les récompenses des paliers actifs atteints et pas encore débloqués
   * (cumulatif : tous les paliers franchis sont gagnés), puis prévient le parrain.
   */
  private async debloquerPaliers(parrainId: string) {
    const nb = await this.compterFilleuls(parrainId);
    const atteints = await this.prisma.palierAffiliation.findMany({
      where: {
        actif: true,
        seuil: { lte: nb },
        recompenses: { none: { userId: parrainId } },
      },
      orderBy: { seuil: 'asc' },
    });
    if (atteints.length === 0) return;

    const creees = await this.prisma.recompenseAffiliation.createMany({
      data: atteints.map((p) => ({
        userId: parrainId,
        palierId: p.id,
        nbFilleuls: nb,
      })),
      skipDuplicates: true,
    });
    if (creees.count === 0) return;

    const dernier = atteints[atteints.length - 1];
    await this.notifications
      .creerPourUtilisateurs([parrainId], {
        type: TypeNotification.systeme,
        titre: 'Palier atteint 🎉',
        message:
          atteints.length === 1
            ? `Bravo, ${nb} personnes ont rejoint Sahel Academy grâce à vous ! Vous avez gagné : ${dernier.titre}. Notre équipe vous contactera pour vous le remettre.`
            : `Bravo, ${nb} personnes ont rejoint Sahel Academy grâce à vous ! Vous avez débloqué ${atteints.length} cadeaux. Notre équipe vous contactera pour vous les remettre.`,
        cible: CIBLE_PARRAINAGE,
        envoyePar: 'Sahel Academy',
        route: ROUTE_PARRAINAGE,
      })
      .catch((e) =>
        this.logger.warn(
          `Notification de palier non envoyée : ${(e as Error)?.message}`,
        ),
      );
  }

  /**
   * Après un changement de paliers : débloque pour chaque parrain les paliers
   * désormais atteints (ex. nouveau palier à 10 alors que certains en ont 50).
   */
  private async rattraperTousLesParrains() {
    const minimum = await this.prisma.palierAffiliation.aggregate({
      where: { actif: true },
      _min: { seuil: true },
    });
    const seuilMin = minimum._min.seuil;
    if (!seuilMin) return;

    const groupes = await this.prisma.user.groupBy({
      by: ['parrainId'],
      where: { parrainId: { not: null }, ...FILLEUL_COMPTE },
      _count: { _all: true },
      having: { parrainId: { _count: { gte: seuilMin } } },
    });
    for (const g of groupes) {
      if (g.parrainId) await this.debloquerPaliers(g.parrainId);
    }
  }

  // ─────────────────────────────────────────
  // Admin : paliers
  // ─────────────────────────────────────────

  listerPaliers() {
    return this.prisma.palierAffiliation.findMany({
      include: {
        formation: { select: { id: true, titre: true } },
        _count: { select: { recompenses: true } },
      },
      orderBy: { seuil: 'asc' },
    });
  }

  private async verifierFormation(
    type?: TypeRecompense,
    formationId?: string | null,
  ) {
    if (type === TypeRecompense.FORMATION_GRATUITE && !formationId) {
      throw new BadRequestException('Choisissez la formation offerte.');
    }
    if (formationId) {
      const f = await this.prisma.formation.count({
        where: { id: formationId, ...NON_SUPPRIME },
      });
      if (!f) throw new NotFoundException('Formation introuvable.');
    }
  }

  async creerPalier(dto: CreatePalierDto) {
    const type = dto.type ?? TypeRecompense.AUTRE;
    const formationId =
      type === TypeRecompense.FORMATION_GRATUITE ? dto.formationId : null;
    await this.verifierFormation(type, formationId);
    const palier = await this.prisma.palierAffiliation.create({
      data: {
        seuil: dto.seuil,
        titre: dto.titre.trim(),
        description: dto.description?.trim() || null,
        type,
        formationId: formationId || null,
        actif: dto.actif ?? true,
      },
    });
    await this.rattraperTousLesParrains();
    return palier;
  }

  async modifierPalier(id: string, dto: UpdatePalierDto) {
    const actuel = await this.prisma.palierAffiliation.findUnique({
      where: { id },
    });
    if (!actuel) throw new NotFoundException('Palier introuvable.');
    const type = dto.type ?? actuel.type;
    const formationId =
      type === TypeRecompense.FORMATION_GRATUITE
        ? dto.formationId !== undefined
          ? dto.formationId
          : actuel.formationId
        : null;
    await this.verifierFormation(type, formationId);

    const palier = await this.prisma.palierAffiliation.update({
      where: { id },
      data: {
        seuil: dto.seuil,
        titre: dto.titre?.trim(),
        description:
          dto.description === undefined
            ? undefined
            : dto.description?.trim() || null,
        type,
        formationId: formationId || null,
        actif: dto.actif,
      },
    });
    await this.rattraperTousLesParrains();
    return palier;
  }

  /** Un palier déjà gagné par quelqu'un se désactive, il ne se supprime pas. */
  async supprimerPalier(id: string) {
    const palier = await this.prisma.palierAffiliation.findUnique({
      where: { id },
      include: { _count: { select: { recompenses: true } } },
    });
    if (!palier) throw new NotFoundException('Palier introuvable.');
    if (palier._count.recompenses > 0) {
      throw new ConflictException(
        'Ce palier a déjà été atteint par des utilisateurs : désactivez-le plutôt que de le supprimer.',
      );
    }
    await this.prisma.palierAffiliation.delete({ where: { id } });
    return { supprime: true };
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
      clics,
      clicsPeriode,
      recompenses,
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
      this.prisma.clicParrainage.count(),
      this.prisma.clicParrainage.count({
        where: { createdAt: { gte: depuis } },
      }),
      this.prisma.recompenseAffiliation.groupBy({
        by: ['statut'],
        _count: { _all: true },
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

    const parStatut = Object.fromEntries(
      Object.values(StatutRecompense).map((s) => [
        s,
        recompenses.find((r) => r.statut === s)?._count._all ?? 0,
      ]),
    ) as Record<StatutRecompense, number>;

    return {
      filleulsValides: valides,
      filleulsEnAttente: enAttente,
      filleulsInvalides: invalides,
      parrainsActifs: parrains.length,
      clics,
      clicsPeriode,
      inscriptionsPeriode: recents.length,
      // Part des liens ouverts sur la période qui ont abouti à une inscription.
      // Plafonnée à 100 % : un code saisi à la main ne passe par aucun lien.
      conversion: clicsPeriode
        ? Math.min(1, recents.length / clicsPeriode)
        : null,
      recompenses: parStatut,
      serie: [...parJour.values()],
    };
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
    const [users, enAttente, recompenses] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          nom: true,
          email: true,
          telephone: true,
          image: true,
          codeParrainage: true,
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
      this.prisma.recompenseAffiliation.groupBy({
        by: ['userId'],
        where: { userId: { in: ids } },
        _count: { _all: true },
      }),
    ]);
    return groupes.map((g, i) => ({
      rang: i + 1,
      user: users.find((u) => u.id === g.parrainId) ?? null,
      filleulsValides: g._count._all,
      filleulsEnAttente:
        enAttente.find((e) => e.parrainId === g.parrainId)?._count._all ?? 0,
      recompenses:
        recompenses.find((r) => r.userId === g.parrainId)?._count._all ?? 0,
    }));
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
        parrain: { select: { id: true, nom: true, email: true } },
      },
    });
    if (!user) throw new NotFoundException('Utilisateur non trouvé');
    const [filleuls, recompenses, nbValides] = await Promise.all([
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
      this.prisma.recompenseAffiliation.findMany({
        where: { userId },
        include: { palier: true },
        orderBy: { debloqueeLe: 'desc' },
      }),
      this.compterFilleuls(userId),
    ]);
    return { user, filleulsValides: nbValides, filleuls, recompenses };
  }

  /** Écarte (fraude, faux compte) ou rétablit un filleul. */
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
    // Les récompenses déjà débloquées restent : l'admin peut les refuser.
    if (statut === StatutParrainage.VALIDE)
      await this.debloquerPaliers(f.parrainId);
    return { statut };
  }

  // ─────────────────────────────────────────
  // Admin : récompenses à remettre
  // ─────────────────────────────────────────

  listerRecompenses(statut?: StatutRecompense) {
    return this.prisma.recompenseAffiliation.findMany({
      where: statut ? { statut } : {},
      include: {
        user: {
          select: {
            id: true,
            nom: true,
            email: true,
            telephone: true,
            image: true,
          },
        },
        palier: {
          include: { formation: { select: { id: true, titre: true } } },
        },
      },
      orderBy: { debloqueeLe: 'desc' },
      take: 500,
    });
  }

  compteurRecompenses() {
    return this.prisma.recompenseAffiliation
      .count({ where: { statut: StatutRecompense.DEBLOQUEE } })
      .then((enAttente) => ({ enAttente }));
  }

  async traiterRecompense(
    id: string,
    dto: TraiterRecompenseDto,
    admin: Utilisateur,
  ) {
    const r = await this.prisma.recompenseAffiliation.findUnique({
      where: { id },
      include: { palier: true },
    });
    if (!r) throw new NotFoundException('Récompense introuvable.');
    if (r.statut !== StatutRecompense.DEBLOQUEE) {
      throw new ConflictException('Cette récompense a déjà été traitée.');
    }
    const remise = dto.decision === 'remettre';

    await this.prisma.$transaction(async (tx) => {
      if (
        remise &&
        dto.inscrireFormation &&
        r.palier.type === TypeRecompense.FORMATION_GRATUITE &&
        r.palier.formationId
      ) {
        const formation = await tx.formation.count({
          where: { id: r.palier.formationId, ...NON_SUPPRIME },
        });
        if (!formation)
          throw new NotFoundException('La formation offerte n’existe plus.');
        await tx.inscription.upsert({
          where: {
            userId_formationId: {
              userId: r.userId,
              formationId: r.palier.formationId,
            },
          },
          create: { userId: r.userId, formationId: r.palier.formationId },
          update: {},
        });
      }
      await tx.recompenseAffiliation.update({
        where: { id },
        data: {
          statut: remise ? StatutRecompense.REMISE : StatutRecompense.REFUSEE,
          traiteeLe: new Date(),
          traiteeParId: admin.id,
          traiteeParNom: nomDe(admin),
          note: dto.note?.trim() || null,
        },
      });
    });

    if (remise) {
      await this.notifications
        .creerPourUtilisateurs([r.userId], {
          type: TypeNotification.systeme,
          titre: 'Cadeau remis 🎁',
          message: `Votre cadeau de parrainage « ${r.palier.titre} » vous a été remis. Merci de faire grandir Sahel Academy !`,
          cible: CIBLE_PARRAINAGE,
          envoyePar: 'Sahel Academy',
          route: ROUTE_PARRAINAGE,
        })
        .catch((e) =>
          this.logger.warn(
            `Notification de cadeau non envoyée : ${(e as Error)?.message}`,
          ),
        );
    }
    return this.prisma.recompenseAffiliation.findUnique({
      where: { id },
      include: { palier: true, user: { select: { id: true, nom: true } } },
    });
  }
}
