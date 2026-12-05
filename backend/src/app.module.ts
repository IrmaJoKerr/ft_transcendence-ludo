import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerModule } from '@nestjs/throttler';
import { join } from 'node:path';
import { CodedThrottlerGuard } from './throttler.guard';
import { PrismaService } from './prisma.service';
import { AuthModule } from './auth/auth.module';
import { UserModule } from './user/user.module';
import { FriendsModule } from './friends/friends.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { AchievementsModule } from './achievements/achievements.module';
import { StatsModule } from './player-stats/stats.module';
import { MatchModule } from './match/match.module';
import { PresenceModule } from './presence/presence.module';
import { NotificationModule } from './notification/notification.module';
import { RealtimeModule } from './realtime/realtime.module';

// Root NestJS module. Registers every feature module (auth, user, friends,
// leaderboard, achievements, stats, match, presence, notification, realtime) plus
// the global rate-limit guard. NestJS bootstraps this from main.ts.
@Module({
  imports: [
    // The built SPA, served from backend/public so the SPA, /api and the sockets all
    // share ONE origin: the auth cookies are sameSite: lax, so a split-origin SPA
    // would silently break login. deploy/backend.Dockerfile is where public/ comes
    // from in the deployed image; in the compose stack and under `nest start` the
    // folder does not exist, express.static then serves nothing and the SPA fallback
    // 404s, while nginx or Vite keeps answering the SPA.
    //
    // /api is excluded so an unknown API route still answers with the JSON 404
    // instead of index.html. The patterns are matched by path-to-regexp@3 through
    // ServeStaticModule, where a bare `*` is a LITERAL asterisk: '/api/*' matches
    // nothing and silently lets the SPA swallow every 404 under /api. `(.*)` is the
    // working wildcard here.
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      exclude: ['/api', '/api/(.*)'],
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 300 }]),
    AuthModule,
    UserModule,
    FriendsModule,
    LeaderboardModule,
    AchievementsModule,
    StatsModule,
    MatchModule,
    PresenceModule,
    NotificationModule,
    RealtimeModule,
  ],
  providers: [
    PrismaService,
    // APP_GUARD applies the guard to every route. It must be a provider so Nest's DI
    // can construct it: ThrottlerGuard needs its storage and options injected.
    // CodedThrottlerGuard emits a localizable { code, message } 429 body.
    { provide: APP_GUARD, useClass: CodedThrottlerGuard },
  ],
  exports: [PrismaService],
})
export class AppModule {}
