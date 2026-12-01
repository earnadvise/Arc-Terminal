import { Redis } from '@upstash/redis';

export interface Store {
  get<T>(key: string): Promise<T | null>;
  /** Returns false when `nx` was requested and the key already existed. */
  set(key: string, value: unknown, opts?: { nx?: boolean; exSeconds?: number }): Promise<boolean>;
  del(key: string): Promise<void>;
  hincr(key: string, field: string, by: number): Promise<number>;
  hgetall(key: string): Promise<Record<string, number>>;
  lpush(key: string, value: unknown): Promise<void>;
  lrange<T>(key: string, start: number, stop: number): Promise<T[]>;
}

class UpstashStore implements Store {
  constructor(private redis: Redis) {}
  async get<T>(key: string) {
    return (await this.redis.get<T>(key)) ?? null;
  }
  async set(key: string, value: unknown, opts?: { nx?: boolean; exSeconds?: number }) {
    const res = await this.redis.set(key, value as never, {
      ...(opts?.nx ? { nx: true as const } : {}),
      ...(opts?.exSeconds ? { ex: opts.exSeconds } : {}),
    } as never);
    return res !== null;
  }
  async del(key: string) {
    await this.redis.del(key);
  }
  async hincr(key: string, field: string, by: number) {
    return this.redis.hincrby(key, field, by);
  }
  async hgetall(key: string) {
    const raw = (await this.redis.hgetall(key)) as Record<string, unknown> | null;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw ?? {})) out[k] = Number(v) || 0;
    return out;
  }
  async lpush(key: string, value: unknown) {
    await this.redis.lpush(key, value as never);
  }
  async lrange<T>(key: string, start: number, stop: number) {
    return (await this.redis.lrange(key, start, stop)) as T[];
  }
}

/** In-memory store, used by the tests. */
export class MemoryStore implements Store {
  private kv = new Map<string, unknown>();
  async get<T>(key: string) {
    return (this.kv.has(key) ? (this.kv.get(key) as T) : null) ?? null;
  }
  async set(key: string, value: unknown, opts?: { nx?: boolean }) {
    if (opts?.nx && this.kv.has(key)) return false;
    this.kv.set(key, value);
    return true;
  }
  async del(key: string) {
    this.kv.delete(key);
  }
  async hincr(key: string, field: string, by: number) {
    const h = (this.kv.get(key) as Record<string, number> | undefined) ?? {};
    h[field] = (h[field] ?? 0) + by;
    this.kv.set(key, h);
    return h[field];
  }
  async hgetall(key: string) {
    return { ...((this.kv.get(key) as Record<string, number> | undefined) ?? {}) };
  }
  async lpush(key: string, value: unknown) {
    const l = (this.kv.get(key) as unknown[] | undefined) ?? [];
    l.unshift(value);
    this.kv.set(key, l);
  }
  async lrange<T>(key: string, start: number, stop: number) {
    const l = ((this.kv.get(key) as T[] | undefined) ?? []).slice();
    return stop === -1 ? l.slice(start) : l.slice(start, stop + 1);
  }
}

export class StorageNotConfigured extends Error {
  constructor() {
    super('Referral storage is not configured yet.');
    this.name = 'StorageNotConfigured';
  }
}

let cached: Store | null = null;
export function getStore(): Store {
  if (cached) return cached;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new StorageNotConfigured();
  cached = new UpstashStore(new Redis({ url, token }));
  return cached;
}
