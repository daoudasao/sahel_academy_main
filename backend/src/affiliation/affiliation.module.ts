import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { AffiliationController } from './affiliation.controller';
import { AffiliationService } from './affiliation.service';

@Module({
  imports: [NotificationsModule],
  controllers: [AffiliationController],
  providers: [AffiliationService],
  exports: [AffiliationService],
})
export class AffiliationModule {}
