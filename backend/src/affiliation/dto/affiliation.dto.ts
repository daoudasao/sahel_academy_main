import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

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

export const DECISIONS_RETRAIT = ['payer', 'refuser'] as const;
export type DecisionRetrait = (typeof DECISIONS_RETRAIT)[number];

export class TraiterRetraitDto {
  /** « payer » = argent remis à l'agence ; « refuser » = demande annulée. */
  @ApiProperty({ enum: DECISIONS_RETRAIT })
  @IsIn(DECISIONS_RETRAIT)
  decision: DecisionRetrait;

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
