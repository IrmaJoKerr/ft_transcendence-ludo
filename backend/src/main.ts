import { NestFactory } from '@nestjs/core';
import { ValidationPipe, BadRequestException } from '@nestjs/common';
import type { HttpServer } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { AppModule } from './app.module';
import { PrismaService } from './prisma.service';
import { csrfProtection } from './common/csrf';
import { secret } from './secrets';

// Maps a failing validation (property + class-validator constraint) to a stable
// code the frontend localizes (errors.<CODE>). Constraints without an entry keep
// their English message, so nothing regresses.
const VALIDATION_CODES: Record<string, string> = {
  'username.matches': 'VALIDATION_USERNAME_FORMAT',
  'code.matches': 'VALIDATION_CODE_FORMAT',
  'displayName.isLength': 'VALIDATION_DISPLAY_NAME_LENGTH',
  'displayName.matches': 'VALIDATION_DISPLAY_NAME_CHARS',
  // `email` is the property name in both RegisterDto and UpdateProfileDto, so
  // this one line localizes @IsEmail() failures for signup and profile edits.
  'email.isEmail': 'VALIDATION_EMAIL_FORMAT',
};

// Which failing constraint to prefer when a field breaks more than one rule
// (e.g. an empty display name fails both length and character rules; length is
// the clearer message). Only affects fields that have a mapped code.
const CONSTRAINT_PRIORITY = ['isLength', 'minLength', 'maxLength', 'matches', 'isEmail', 'isUuid'];

// Turns class-validator failures into { code?, message } so DTO validation errors
// are localized as the rest are. Unmapped constraints keep Nest's default shape.
function validationExceptionFactory(errors: ValidationError[]): BadRequestException {
  const messages = errors.flatMap((e) => (e.constraints ? Object.values(e.constraints) : []));
  const message = messages.length > 0 ? messages : ['Invalid request payload'];

  // Pick the first failing field that has a mapped code, independent of the
  // order class-validator reports the errors in.
  let code: string | undefined;
  for (const e of errors) {
    if (!e.constraints) continue;
    const keys = Object.keys(e.constraints);
    const constraint =
      CONSTRAINT_PRIORITY.find((k) => keys.includes(k) && VALIDATION_CODES[`${e.property}.${k}`]) ??
      keys[0];
    const candidate = VALIDATION_CODES[`${e.property}.${constraint}`];
    if (candidate) {
      code = candidate;
      break;
    }
  }

  if (code) return new BadRequestException({ code, message });
  return new BadRequestException({ statusCode: 400, message, error: 'Bad Request' });
}

// Engine result posts can reach a few hundred kilobytes, so their two routes get a 2 MB
// parser; all other requests keep the 100 kB default. Each `type` predicate tests the
// Content-Type, not a media type, so a false answer leaves the stream for the other parser.
const ENGINE_BODY_LIMIT = '2mb';
const DEFAULT_BODY_LIMIT = '100kb';

// What a `type` predicate is handed: the request as it arrives, before routing. `is` is
// Express's content-type test, always there at runtime but absent from Node's own
// IncomingMessage type, which is the shape the option is declared with.
type BodyParserRequest = {
  url?: string;
  is?: (contentType: string) => string | false | null;
};

// `is()` answers the matched media type ('application/json' for `application/json;
// charset=utf-8`), false for another one, and null when the request has no body at all.
const isJsonRequest = (req: BodyParserRequest) => !!req.is?.('application/json');

// The two routes the engine posts a result to. Matched on the URL alone, before
// routing, because a body parser never learns which handler will answer.
export function engineResultRoute(url: string | undefined): boolean {
  if (!url) return false;
  const path = url.split('?')[0];
  return path === '/api/game/end' || /^\/api\/game\/[^/]+\/abandon$/.test(path);
}

// App entry point: builds the NestJS app, sets up trust-proxy, cookies and validation,
// exposes a /health DB check, and starts listening on port 3000.
// Called once at startup from the line below.
async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Socket.IO reverse proxy — the browser talks to ONE origin for everything: the
  // SPA, /api, /ws-socket.io (this backend's own gateway) and /socket.io (the game
  // engine). The deployed image has no nginx in front, so this forwards both the
  // HTTP handshake and the WebSocket upgrade to the engine. Under nginx or the Vite
  // dev server those already own /socket.io and answer first, so it stays inert.
  //
  // Mounted BEFORE the body parsers on purpose: a handshake POST carries a body, and
  // a parser that consumed it would leave the proxy forwarding an empty stream.
  const engineTarget = secret('ENGINE_URL') ?? 'http://ludo-engine:3001';
  const socketProxy = createProxyMiddleware({
    target: engineTarget,
    changeOrigin: true,
    ws: true,
    pathFilter: '/socket.io',
  });
  app.use(socketProxy as never);
  // The WebSocket leg never reaches the Express mount above: it arrives as the HTTP
  // server's `upgrade` event, so the proxy's own upgrade handler is wired directly.
  // A non-matching path (the /ws-socket.io namespace) is left untouched for Nest.
  //
  // Nest attaches its own io server to THIS http server, so both listeners see every
  // upgrade. engine.io ignores paths that aren't its own but starts a 1 s timer that
  // ends an unmatched upgrade socket which has written nothing yet, so the proxy must
  // push the handshake through promptly — which it does on connect. Worst case (the
  // engine still cold-starting) the client's socket.io retry reconnects.
  const proxyUpgrade = (socketProxy as unknown as {
    upgrade: (req: unknown, socket: unknown, head: unknown) => void;
  }).upgrade;
  const nodeServer = app.getHttpServer() as unknown as NodeJS.EventEmitter;
  nodeServer.on('upgrade', (req: unknown, socket: unknown, head: unknown) => {
    proxyUpgrade(req, socket, head);
  });

  // Raised cap first, for the engine result routes only, then the default parser. Each
  // predicate owns its URL half and takes JSON only, so multipart reaches multer intact;
  // a refusing parser leaves the body unread for the next.
  app.useBodyParser('json', {
    limit: ENGINE_BODY_LIMIT,
    type: (req: BodyParserRequest) => engineResultRoute(req.url) && isJsonRequest(req),
  });
  app.useBodyParser('json', {
    limit: DEFAULT_BODY_LIMIT,
    type: (req: BodyParserRequest) => !engineResultRoute(req.url) && isJsonRequest(req),
  });

  // Exactly one proxy hop in every topology: nginx in the compose stack (and the
  // Vite dev proxy), Render's edge router online. Trusting that single hop makes
  // req.ip the real client IP for rate limiting; trusting an address list instead
  // left every Render client sharing the router's private address, i.e. one
  // throttler bucket for the whole internet.
  app.set('trust proxy', 1);

  // JwtStrategy reads the token from req.cookies; without this it's undefined.
  app.use(cookieParser());

  // CSRF: same-host Origin allow-list plus a signed double-submit token in
  // X-CSRF-Token on every mutating /api route. Mounted after cookieParser and
  // before the routes; see common/csrf.ts.
  app.use(csrfProtection);

  // Enforce the class-validator decorators on register/login DTOs, localizing
  // the mapped validation failures (see validationExceptionFactory).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  // Health endpoint. Typed via the generic HttpServer interface because the
  // concrete ExpressAdapter's RequestHandler type is too narrow for a custom
  // handler; same runtime object as app.getHttpAdapter().
  const prisma = app.get(PrismaService);
  const httpServer: HttpServer = app.getHttpAdapter();
  httpServer.get(
    '/health',
    async (
      _req: unknown,
      res: { status: (code: number) => { json: (body: unknown) => unknown } },
    ) => {
      try {
        await prisma.db.$queryRaw`SELECT 1`;
        res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
      } catch {
        res.status(500).json({ status: 'error', timestamp: new Date().toISOString() });
      }
    },
  );

  // Render (and any PaaS) assigns the port through $PORT; locally compose keeps 3000.
  await app.listen(Number(process.env.PORT) || 3000);
}
bootstrap().catch((err) => {
  console.error('Failed to start the backend:', err);
  process.exit(1);
});
