import {
  Body,
  Controller,
  Delete,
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
import { Role, StatutRecompense } from '@prisma/client';
import type { User } from '@prisma/client';
import { AuthGuard } from '../auth/guards/auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { SkipAudit } from '../audit/skip-audit.decorator';
import { AffiliationService } from './affiliation.service';
import {
  ChangerStatutFilleulDto,
  CreatePalierDto,
  EnregistrerClicDto,
  RattacherCodeDto,
  TraiterRecompenseDto,
  UpdatePalierDto,
} from './dto/affiliation.dto';

/** Consultation des statistiques de parrainage (dashboard). */
const ROLES_STATS: Role[] = [
  Role.CHEF_CENTRE,
  Role.STAFF,
  Role.COMMUNITY_MANAGER,
];
/** Remise des cadeaux et écart des filleuls frauduleux. */
const ROLES_GESTION: Role[] = [Role.CHEF_CENTRE, Role.STAFF];

/**
 * Parrainage. Lien d'invitation et paliers publics ; espace personnel pour
 * tout utilisateur connecté ; paliers, stats et cadeaux pour l'équipe
 * (le super admin passe toujours le RolesGuard).
 */
@ApiTags('affiliation')
@Controller('affiliation')
export class AffiliationController {
  constructor(private readonly affiliation: AffiliationService) {}

  // ─── Public ───

  @Get('paliers')
  paliers() {
    return this.affiliation.paliersActifs();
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
  @Get('admin/paliers')
  listerPaliers() {
    return this.affiliation.listerPaliers();
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.CHEF_CENTRE)
  @Post('admin/paliers')
  creerPalier(@Body() dto: CreatePalierDto) {
    return this.affiliation.creerPalier(dto);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.CHEF_CENTRE)
  @Patch('admin/paliers/:id')
  modifierPalier(@Param('id') id: string, @Body() dto: UpdatePalierDto) {
    return this.affiliation.modifierPalier(id, dto);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.CHEF_CENTRE)
  @Delete('admin/paliers/:id')
  supprimerPalier(@Param('id') id: string) {
    return this.affiliation.supprimerPalier(id);
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_GESTION)
  @Get('admin/recompenses')
  listerRecompenses(
    @Query('statut', new ParseEnumPipe(StatutRecompense, { optional: true }))
    statut?: StatutRecompense,
  ) {
    return this.affiliation.listerRecompenses(statut);
  }

  /** Nombre de cadeaux à remettre (pastille du menu). */
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_GESTION)
  @Get('admin/recompenses/compteur')
  compteurRecompenses() {
    return this.affiliation.compteurRecompenses();
  }

  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...ROLES_GESTION)
  @Patch('admin/recompenses/:id')
  traiterRecompense(
    @Param('id') id: string,
    @Body() dto: TraiterRecompenseDto,
    @CurrentUser() user: User,
  ) {
    return this.affiliation.traiterRecompense(id, dto, user);
  }
}
