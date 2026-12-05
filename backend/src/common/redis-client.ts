import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { createRedis } from '../redis';

// One token and factory for process-local Redis clients. Modules inject the shared
// client and the lifecycle provider quits it. Pub/sub needs no dedicated connection:
// ioredis enters subscriber mode per client, and publishers here only call `publish`.
// Connection details (REDIS_URL vs REDIS_HOST/PORT/PASSWORD) live in redis.ts, the
// single factory, so a provider switch stays a one-env change.
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

export function createRedisClient(label = 'Redis'): Redis {
  const client = createRedis();
  client.on('error', (error) => {
    console.error(`${label} error:`, error.message);
  });
  return client;
}

// Nest calls `onModuleDestroy` on each provider instance in the module, so this closes
// the Redis connection opened by the factory above. A factory provider has no lifecycle
// of its own; this class supplies the teardown.
@Injectable()
export class RedisClientLifecycle implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly client: Redis) {}

  async onModuleDestroy(): Promise<void> {
    // Match the old per-service teardown: let shutdown wait for the connection
    // to close, but never reject it (an already-closed client is fine).
    await this.client.quit().catch(() => undefined);
  }
}
