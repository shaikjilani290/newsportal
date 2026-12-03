import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../../config/app-config.service';
import { TenantContextService } from '../context/tenant-context';

export interface CacheService {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  delByPrefix(prefix: string): Promise<void>;
  increment(key: string, ttlSeconds?: number): Promise<number>;
  remember<T>(key: string, ttlSeconds: number, factory: () => Promise<T>): Promise<T>;
}

function tenantKey(tenantId: string | null, key: string): string {
  return 't:' + (tenantId ?? 'platform') + ':' + key;
}

const memory = new Map<string, { value: unknown; expiresAt: number }>();

@Injectable()
export class MemoryCacheService implements CacheService, OnModuleDestroy {
  constructor(private readonly context: TenantContextService) {}

  private k(key: string): string {
    return tenantKey(this.context.get()?.tenantId ?? null, key);
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = memory.get(this.k(key));
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      memory.delete(this.k(key));
      return null;
    }
    return entry.value as T;
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    memory.set(this.k(key), { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async del(key: string): Promise<void> {
    memory.delete(this.k(key));
  }

  async delByPrefix(prefix: string): Promise<void> {
    const full = this.k(prefix);
    for (const key of memory.keys()) if (key.startsWith(full)) memory.delete(key);
  }

  async increment(key: string, ttlSeconds = 60): Promise<number> {
    const entry = await this.get<number>(key);
    const next = (entry ?? 0) + 1;
    await this.set(key, next, ttlSeconds);
    return next;
  }

  async remember<T>(key: string, ttlSeconds: number, factory: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const value = await factory();
    await this.set(key, value, ttlSeconds);
    return value;
  }

  async onModuleDestroy(): Promise<void> {
    memory.clear();
  }
}

@Injectable()
export class RedisCacheService implements CacheService, OnModuleDestroy {
  private readonly redis: Redis;

  constructor(private readonly config: AppConfigService, private readonly context: TenantContextService) {
    this.redis = new Redis(config.value.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 2 });
  }

  private k(key: string): string {
    return tenantKey(this.context.get()?.tenantId ?? null, key);
  }

  async get<T>(key: string): Promise<T | null> {
    const value = await this.redis.get(this.k(key));
    return value ? (JSON.parse(value) as T) : null;
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    await this.redis.set(this.k(key), JSON.stringify(value), 'EX', ttlSeconds);
  }

  async del(key: string): Promise<void> {
    await this.redis.del(this.k(key));
  }

  async delByPrefix(prefix: string): Promise<void> {
    const match = this.k(prefix) + '*';
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(cursor, 'MATCH', match, 'COUNT', 100);
      cursor = next;
      if (keys.length) await this.redis.del(...keys);
    } while (cursor !== '0');
  }

  async increment(key: string, ttlSeconds = 60): Promise<number> {
    const full = this.k(key);
    const value = await this.redis.incr(full);
    if (value === 1) await this.redis.expire(full, ttlSeconds);
    return value;
  }

  async remember<T>(key: string, ttlSeconds: number, factory: () => Promise<T>): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const value = await factory();
    await this.set(key, value, ttlSeconds);
    return value;
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
