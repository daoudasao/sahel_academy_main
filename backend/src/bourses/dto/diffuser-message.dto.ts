import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { StatutAdmission } from '@prisma/client';

/** Statuts de candidature qu'une diffusion peut viser. */
export const STATUTS_DIFFUSION = [
  StatutAdmission.admis,
  StatutAdmission.enAttente,
] as const;

/**
 * Message groupé aux candidats d'une bourse. Le titre et le message
 * acceptent les variables {nom}, {prenom}, {email} et {bourse}, remplacées
 * pour chaque destinataire.
 */
export class DiffuserMessageDto {
  @ApiProperty({
    enum: STATUTS_DIFFUSION,
    isArray: true,
    example: ['admis', 'enAttente'],
  })
  @IsArray()
  @ArrayMinSize(1, { message: 'Choisissez au moins un groupe de candidats.' })
  @IsIn(STATUTS_DIFFUSION, { each: true })
  statuts: (typeof STATUTS_DIFFUSION)[number][];

  @ApiProperty({ example: 'Bourse {bourse} : prochaine étape' })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  titre: string;

  @ApiProperty({ example: 'Bonjour {prenom}, la rentrée a lieu lundi à 8 h.' })
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  message: string;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  boutonWhatsapp?: boolean;
}
