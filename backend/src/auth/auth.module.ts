import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { createRedisClient, REDIS_CLIENT, RedisClientLifecycle } from '../common/redis-client';
import { AuthController } from './auth.controller';
import { AuthAccessService } from './auth.access.service';
import { AuthOAuthService } from './auth.oauth.service';
import { AuthProfileService } from './auth.profile.service';
import { AuthRegistrationService } from './auth.registration.service';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { GoogleStrategy } from './google.strategy';
import { GithubStrategy } from './github.strategy';
import { FortyTwoStrategy } from './fortytwo.strategy';
import { NgrokGoogleStrategy } from './ngrok_google_strategy';
import { NgrokGithubStrategy } from './ngrok_github_strategy';
import { NgrokFortyTwoStrategy } from './ngrok_fortytwo_strategy';
import { MailService } from './mail.service';
import { TwoFactorService } from './twofactor.service';
import { SessionService } from './session.service';
import { LoginLockoutService } from './login-lockout.service';
import { PrismaService } from '../prisma.service';
import { requireSecret, isTunnelConfigured } from '../secrets';
import { sessionJwtOptions } from './session-jwt';
import { NotificationModule } from '../notification/notification.module';
import { AvatarMetaModule } from '../avatar/avatar-meta.module';
import { FriendshipEventsModule } from '../friends/friendship-events.module';

// When a tunnel is configured, both the localhost and ngrok OAuth apps are
// registered at once under distinct passport strategy names, and oauth.guards.ts
// picks per request via the Host header, so local and tunnelled clients can log
// in concurrently. Without a tunnel only the localhost apps exist (see the
// provider list below).

@Module({
  imports: [
    PassportModule,
    JwtModule.register(sessionJwtOptions(requireSecret('JWT_SECRET'))),
    NotificationModule,
    AvatarMetaModule,
    FriendshipEventsModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthAccessService,
    AuthRegistrationService,
    AuthProfileService,
    AuthOAuthService,
    { provide: REDIS_CLIENT, useFactory: () => createRedisClient('Auth Redis') },
    RedisClientLifecycle,
    MailService,
    TwoFactorService,
    SessionService,
    LoginLockoutService,
    JwtStrategy,
    GoogleStrategy,
    GithubStrategy,
    FortyTwoStrategy,
    PrismaService,
    // The ngrok-tunnel OAuth strategies are registered ONLY when a tunnel is
    // configured. Their constructors call requireSecret('NGROK_*'), so
    // registering them unconditionally crashed the boot of a deployment that
    // deliberately has no tunnel (the online image). Being providers, Nest would
    // construct them regardless of the Host header, which is why the gate lives
    // here and not in oauth.guards.ts; the guard asks isTunnelConfigured() too,
    // so neither side can drift.
    ...(isTunnelConfigured()
      ? [NgrokGoogleStrategy, NgrokGithubStrategy, NgrokFortyTwoStrategy]
      : []),
  ],
  // Re-exported so feature modules (e.g. MatchModule) get the *configured*
  // JwtModule rather than registering a second, secret-less instance.
  exports: [AuthService, JwtModule, PassportModule],
})
export class AuthModule {}
