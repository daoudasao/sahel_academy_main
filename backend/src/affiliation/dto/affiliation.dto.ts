import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  Max,
  Min,
} from 'class-validator';
import { TypeRecompense } from '@prisma/client';

/** Code saisi ou capté par un lien d'invitation (insensible à la casse). */
export class RattacherCodeDto {
  @ApiProperty({ example: 'K7M2QX' })
  @IsString()
  @Length(4, 16)
  @Matches(/^[A-Za-z0-9]+$/, { message: 'Code de parrainage invalide.' })
  code: string;
}

export class EnregistrerClicDto {
  @ApiProperty({ example: 'K7M2QX' })
  @IsString()
  @Length(4, 16)
  @Matches(/^[A-Za-z0-9]+$/)
  code: string;

  @ApiProperty({ required: false, example: 'android' })
  @IsOptional()
  @IsIn(['android', 'ios', 'web'])
  plateforme?: string;
}

export class CreatePalierDto {
  @ApiProperty({
    example: 1000,
    description: 'Nombre de filleuls validés à atteindre',
  })
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  seuil: number;

  @ApiProperty({ example: 'Un cours gratuit' })
  @IsString()
  @Length(2, 120)
  titre: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ enum: TypeRecompense, required: false })
  @IsOptional()
  @IsEnum(TypeRecompense)
  type?: TypeRecompense;

  @ApiProperty({
    required: false,
    description: 'Formation offerte (FORMATION_GRATUITE)',
  })
  @IsOptional()
  @IsString()
  formationId?: string | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export class UpdatePalierDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  seuil?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(2, 120)
  titre?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiProperty({ enum: TypeRecompense, required: false })
  @IsOptional()
  @IsEnum(TypeRecompense)
  type?: TypeRecompense;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  formationId?: string | null;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  actif?: boolean;
}

export const DECISIONS_RECOMPENSE = ['remettre', 'refuser'] as const;
export type DecisionRecompense = (typeof DECISIONS_RECOMPENSE)[number];

export class TraiterRecompenseDto {
  /** « remettre » = cadeau remis ; « refuser » = cadeau non accordé. */
  @ApiProperty({ enum: DECISIONS_RECOMPENSE })
  @IsIn(DECISIONS_RECOMPENSE)
  decision: DecisionRecompense;

  /** Pour une formation gratuite : inscrire le parrain à la formation offerte. */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsBoolean()
  inscrireFormation?: boolean;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export const STATUTS_FILLEUL_ADMIN = ['VALIDE', 'INVALIDE'] as const;

export class ChangerStatutFilleulDto {
  @ApiProperty({ enum: STATUTS_FILLEUL_ADMIN })
  @IsIn(STATUTS_FILLEUL_ADMIN)
  statut: (typeof STATUTS_FILLEUL_ADMIN)[number];
}
