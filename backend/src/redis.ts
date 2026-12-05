import Redis from 'ioredis';
import { secret } from './secrets';

/**
 * The one ioredis factory every backend Redis client goes through.
 *
 * Two connection modes, chosen by env:
 *  - REDIS_URL — a single URL, e.g. `rediss://default:<token>@<host>:6379`
 *    (Upstash and other managed Redis). ioredis enables TLS by itself for the
 *    `rediss://` scheme, which is what a managed provider requires.
 *  - REDIS_HOST / REDIS_PORT / REDIS_PASSWORD — the classic compose form; set
 *    REDIS_TLS=true when the host wants TLS on a bare host/port pair.
 *
 * Returns a NEW client per call: ioredis enters subscriber mode per client, so
 * a pub/sub pair cannot share one connection. Callers own the lifecycle
 * (`quit()` on destroy) and their own `error` listener.
 */
export function createRedis(): Redis {
  const url = secret('REDIS_URL');
  const retryStrategy = (t: number) => Math.min(t * 50, 2000);

  if (url) {
    return new Redis(url, { retryStrategy });
  }

  const host = process.env.REDIS_HOST ?? 'redis';
  const port = parseInt(process.env.REDIS_PORT ?? '6479', 10);
  const password = secret('REDIS_PASSWORD');
  const tls = secret('REDIS_TLS') === 'true' ? {} : undefined;

  return new Redis({ host, port, password, tls, retryStrategy });
}
