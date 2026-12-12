import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsOptional, Matches } from 'class-validator';

export class UpdateParametresDto {
  @ApiProperty({ example: '+223 71 49 31 77', required: false })
  @Matches(/^\+?[0-9][0-9 .()-]{6,24}$/, {
    message:
      'Numéro WhatsApp invalide : chiffres uniquement, avec l’indicatif (ex. +223 71 49 31 77).',
  })
  @IsOptional()
  whatsappSupport?: string;

  @ApiProperty({ example: 'contact@sahelacademy.org', required: false })
  @IsEmail({}, { message: 'E-mail du support invalide.' })
  @IsOptional()
  emailSupport?: string;

  @ApiProperty({ example: '1', required: false })
  @Matches(/^\d{1,7}$/, {
    message: 'Gain par invitation : nombre entier de F CFA.',
  })
  @IsOptional()
  gainInvitationParrainage?: string;

  @ApiProperty({ example: '5000', required: false })
  @Matches(/^[1-9]\d{0,7}$/, {
    message: 'Seuil de retrait : nombre entier de F CFA (au moins 1).',
  })
  @IsOptional()
  seuilRetraitParrainage?: string;

  @ApiProperty({ example: '2000', required: false })
  @Matches(/^\d{1,7}$/, {
    message: 'Commission partenaire : nombre entier de F CFA.',
  })
  @IsOptional()
  commissionPartenaire?: string;
}
