import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role, StatutRetrait } from '@prisma/client';
import type { User } from '@prisma/client';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { SkipAudit } from '../audit/skip-audit.decorator';
import { AffiliationService } from './affiliation.service';
import {
  ChangerStatutFilleulDto,
  EnregistrerClicDto,
  RattacherCodeDto,
  TraiterRetraitDto,
} from './dto/affiliation.dto';

/** Consultation des statistiques de parrainage (dashboard). */
const ROLES_STATS: Role[] = [
  Role.CHEF_CENTRE,
  Role.STAFF,
  Role.COMMUNITY_MANAGER,
];
/** Paiement des retraits à l'agence et écart des filleuls frauduleux. */
const ROLES_GESTION: Role[] = [Role.CHEF_CENTRE, Role.STAFF];

/**
 * Parrainage. Lien d'invitation et règles publics ; cagnotte et demande de
 * retrait pour tout utilisateur connecté ; stats, retraits et partenaires
 * pour l'équipe (le super admin passe toujours le RolesGuard). Les règles
 * (gain, seuil, commission) se modifient dans les Paramètres.
 */
@ApiTags('affiliation')
@Controller('affiliation')
export class AffiliationController {
  constructor(private readonly affiliation: AffiliationService) {}

  // ─── Public ───

  /** Gain par invitation, seuil de retrait et commission par défaut. */
  @Get('regles')
  regles() {
    return this.affiliation.regles();
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('code/:code')
  verifierCode(@Param('code') code: string) {
    return this.affiliation.verifierCode(code);
  }

  @SkipAudit()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('clics')
  enregistrerClic(@Body() dto: EnregistrerClicDto) {
    return this.affiliation.enregistrerClic(dto);
  }

  // ─── Utilisateur connecté ───

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard)
  @Get('me')
  monEspace(@CurrentUser() user: User) {
    return this.affiliation.monEspace(user.id);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('rattacher')
  rattacher(@CurrentUser() user: User, @Body() dto: RattacherCodeDto) {
    return this.affiliation.rattacher(user, dto.code);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('me/retraits')
  demanderRetrait(@CurrentUser() user: User) {
    return this.affiliation.demanderRetrait(user);
  }

  // ─── Dashboard ───

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_STATS)
  @Get('admin/stats')
  stats(@Query('jours', new ParseIntPipe({ optional: true })) jours?: number) {
    return this.affiliation.stats(Math.min(Math.max(jours ?? 30, 7), 365));
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_STATS)
  @Get('admin/classement')
  classement(
    @Query('limite', new ParseIntPipe({ optional: true })) limite?: number,
  ) {
    return this.affiliation.classement(limite ?? 50);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_STATS)
  @Get('admin/parrains/:userId')
  detailParrain(@Param('userId') userId: string) {
    return this.affiliation.detailParrain(userId);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_GESTION)
  @Patch('admin/filleuls/:userId')
  changerStatutFilleul(
    @Param('userId') userId: string,
    @Body() dto: ChangerStatutFilleulDto,
  ) {
    return this.affiliation.changerStatutFilleul(userId, dto);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_STATS)
  @Get('admin/partenaires')
  partenaires() {
    return this.affiliation.partenaires();
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_GESTION)
  @Get('admin/retraits')
  listerRetraits(
    @Query('statut', new ParseEnumPipe(StatutRetrait, { optional: true }))
    statut?: StatutRetrait,
  ) {
    return this.affiliation.listerRetraits(statut);
  }

  /** Nombre de retraits à payer (pastille du menu). */
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_GESTION)
  @Get('admin/retraits/compteur')
  compteurRetraits() {
    return this.affiliation.compteurRetraits();
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_GESTION)
  @Patch('admin/retraits/:id')
  traiterRetrait(
    @Param('id') id: string,
    @Body() dto: TraiterRetraitDto,
    @CurrentUser() user: User,
  ) {
    return this.affiliation.traiterRetrait(id, dto, user);
  }
}
