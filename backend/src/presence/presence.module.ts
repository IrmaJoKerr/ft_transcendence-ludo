import { Module } from '@nestjs/common';
import { PresenceService } from './presence.service';
import { NotificationModule } from '../notification/notification.module';
import { PrismaService } from '../prisma.service';

// No controller (D11): presence has no REST surface. The session socket carries it:
// the connection is the liveness signal, and the badge number arrives on connect
// (`currentCount()`), not from a first-paint read.
@Module({
  imports: [NotificationModule],
  providers: [PresenceService, PrismaService],
  exports: [PresenceService],
})
export class PresenceModule {}
