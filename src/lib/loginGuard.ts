export type LoginGuardAction = 'check' | 'fail' | 'reset';

export interface AttemptRecord {
  count: number;
  firstAttemptAt: number;
  blockedUntil: number;
}

export interface LoginGuardDecision {
  allowed: boolean;
  status: 200 | 400 | 429;
  remaining: number;
  retryMinutes?: number;
  message?: string;
}

export interface LoginGuardConfig {
  windowMs: number;
  blockMs: number;
  maxAttemptsPerIpUser: number;
  maxAttemptsPerUser: number;
  maxEntries: number;
}

export const DEFAULT_LOGIN_GUARD_CONFIG: LoginGuardConfig = {
  windowMs: 15 * 60 * 1000, // 15 minutes
  blockMs: 15 * 60 * 1000, // 15 minutes lockout
  maxAttemptsPerIpUser: 5, // strict per IP + username
  maxAttemptsPerUser: 12, // global per-username defense against X-Forwarded-For spoofing
  maxEntries: 5000,
};

export function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
}

export function extractClientIp(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  const fwd = headers.get('x-forwarded-for') || '';
  const first = fwd.split(',')[0]?.trim();
  return (first || 'local').slice(0, 64);
}

function pruneMap(map: Map<string, AttemptRecord>, now: number, cfg: LoginGuardConfig) {
  if (map.size < cfg.maxEntries) return;
  for (const [k, v] of map.entries()) {
    if (now > v.blockedUntil && now - v.firstAttemptAt > cfg.windowMs) {
      map.delete(k);
    }
  }
  // If still oversized under heavy attack, evict oldest non-blocked keys
  if (map.size >= cfg.maxEntries) {
    let removed = 0;
    for (const [k, v] of map.entries()) {
      if (v.blockedUntil <= now) {
        map.delete(k);
        removed += 1;
        if (removed >= Math.floor(cfg.maxEntries * 0.25)) break;
      }
    }
  }
}

export class LoginGuardStore {
  private readonly ipUserAttempts = new Map<string, AttemptRecord>();
  private readonly userAttempts = new Map<string, AttemptRecord>();
  private readonly cfg: LoginGuardConfig;

  constructor(config: Partial<LoginGuardConfig> = {}) {
    this.cfg = { ...DEFAULT_LOGIN_GUARD_CONFIG, ...config };
  }

  private getActiveRecord(map: Map<string, AttemptRecord>, key: string, now: number): AttemptRecord | undefined {
    const rec = map.get(key);
    if (!rec) return undefined;
    if (rec.blockedUntil > now) return rec;
    if (now - rec.firstAttemptAt > this.cfg.windowMs) {
      map.delete(key);
      return undefined;
    }
    return rec;
  }

  private registerFailure(
    map: Map<string, AttemptRecord>,
    key: string,
    maxAttempts: number,
    now: number
  ): { blocked: boolean; remaining: number; retryMinutes: number } {
    const current = this.getActiveRecord(map, key, now);
    if (current && current.blockedUntil > now) {
      return {
        blocked: true,
        remaining: 0,
        retryMinutes: Math.max(1, Math.ceil((current.blockedUntil - now) / 60_000)),
      };
    }

    const nextCount = (current?.count ?? 0) + 1;
    const firstAttemptAt = current?.firstAttemptAt ?? now;
    if (nextCount >= maxAttempts) {
      const blockedUntil = now + this.cfg.blockMs;
      map.set(key, { count: nextCount, firstAttemptAt, blockedUntil });
      return {
        blocked: true,
        remaining: 0,
        retryMinutes: Math.ceil(this.cfg.blockMs / 60_000),
      };
    }

    map.set(key, { count: nextCount, firstAttemptAt, blockedUntil: 0 });
    return {
      blocked: false,
      remaining: Math.max(0, maxAttempts - nextCount),
      retryMinutes: 0,
    };
  }

  evaluate(
    action: LoginGuardAction,
    rawUsername: unknown,
    rawIp: string,
    now: number = Date.now()
  ): LoginGuardDecision {
    pruneMap(this.ipUserAttempts, now, this.cfg);
    pruneMap(this.userAttempts, now, this.cfg);

    const username = sanitizeUsername(rawUsername) || 'unknown';
    const ip = rawIp.trim().slice(0, 64) || 'local';
    const ipUserKey = `${ip}:${username}`;
    const userKey = `user:${username}`;

    if (action === 'reset') {
      // Only reset the specific IP+username bucket; keep global bucket if currently blocked
      this.ipUserAttempts.delete(ipUserKey);
      const userRec = this.getActiveRecord(this.userAttempts, userKey, now);
      if (!userRec || userRec.blockedUntil <= now) {
        this.userAttempts.delete(userKey);
      }
      return { allowed: true, status: 200, remaining: this.cfg.maxAttemptsPerIpUser };
    }

    if (action === 'check') {
      const ipRec = this.getActiveRecord(this.ipUserAttempts, ipUserKey, now);
      const userRec = this.getActiveRecord(this.userAttempts, userKey, now);
      const activeBlockUntil = Math.max(ipRec?.blockedUntil ?? 0, userRec?.blockedUntil ?? 0);
      if (activeBlockUntil > now) {
        const retryMinutes = Math.max(1, Math.ceil((activeBlockUntil - now) / 60_000));
        return {
          allowed: false,
          status: 429,
          remaining: 0,
          retryMinutes,
          message: `Juda ko'p noto'g'ri urinish. ${retryMinutes} daqiqadan so'ng qayta urinib ko'ring.`,
        };
      }
      const ipRem = Math.max(0, this.cfg.maxAttemptsPerIpUser - (ipRec?.count ?? 0));
      const userRem = Math.max(0, this.cfg.maxAttemptsPerUser - (userRec?.count ?? 0));
      return { allowed: true, status: 200, remaining: Math.min(ipRem, userRem) };
    }

    // action === 'fail'
    const ipRes = this.registerFailure(this.ipUserAttempts, ipUserKey, this.cfg.maxAttemptsPerIpUser, now);
    const userRes = this.registerFailure(this.userAttempts, userKey, this.cfg.maxAttemptsPerUser, now);

    if (ipRes.blocked || userRes.blocked) {
      const retryMinutes = Math.max(ipRes.retryMinutes, userRes.retryMinutes, 1);
      return {
        allowed: false,
        status: 429,
        remaining: 0,
        retryMinutes,
        message: `Juda ko'p noto'g'ri urinish. Hisob ${retryMinutes} daqiqaga vaqtincha bloklandi.`,
      };
    }

    return {
      allowed: true,
      status: 200,
      remaining: Math.min(ipRes.remaining, userRes.remaining),
    };
  }
}

export type LoginGuardMode = 'upstash_redis' | 'in_memory';

export interface LoginGuardBackend {
  readonly mode: LoginGuardMode;
  evaluate(
    action: LoginGuardAction,
    rawUsername: unknown,
    rawIp: string,
    now?: number
  ): Promise<LoginGuardDecision>;
}

/**
 * Single-instance in-memory backend wrapper.
 * Used only when Upstash Redis REST environment variables are not configured.
 */
export class InMemoryLoginGuardBackend implements LoginGuardBackend {
  readonly mode: LoginGuardMode = 'in_memory';
  private readonly store: LoginGuardStore;

  constructor(config: Partial<LoginGuardConfig> = {}) {
    this.store = new LoginGuardStore(config);
  }

  async evaluate(
    action: LoginGuardAction,
    rawUsername: unknown,
    rawIp: string,
    now: number = Date.now()
  ): Promise<LoginGuardDecision> {
    return this.store.evaluate(action, rawUsername, rawIp, now);
  }
}

interface UpstashPipelineResult {
  result?: unknown;
  error?: string;
}

export interface UpstashRedisLoginGuardOptions {
  restUrl: string;
  restToken: string;
  config?: Partial<LoginGuardConfig>;
  keyPrefix?: string;
  fetchImpl?: typeof fetch;
  fallback?: LoginGuardBackend;
  timeoutMs?: number;
}

/**
 * Distributed login rate limiter backed by Upstash Redis REST API.
 * Uses zero extra npm dependencies and keeps spoof-resistant dual-layer buckets:
 *  - ip+username (strict, maxAttemptsPerIpUser)
 *  - global username (defense against X-Forwarded-For spoofing, maxAttemptsPerUser)
 * Falls back to the provided in-memory backend only on transient network/HTTP errors.
 */
export class UpstashRedisLoginGuard implements LoginGuardBackend {
  readonly mode: LoginGuardMode = 'upstash_redis';
  private readonly restUrl: string;
  private readonly restToken: string;
  private readonly cfg: LoginGuardConfig;
  private readonly keyPrefix: string;
  private readonly fetchImpl: typeof fetch;
  private readonly fallback: LoginGuardBackend;
  private readonly timeoutMs: number;

  constructor(options: UpstashRedisLoginGuardOptions) {
    this.restUrl = options.restUrl.replace(/\/+$/, '');
    this.restToken = options.restToken;
    this.cfg = { ...DEFAULT_LOGIN_GUARD_CONFIG, ...(options.config ?? {}) };
    this.keyPrefix = options.keyPrefix ?? 'artprint:login-guard';
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.fallback = options.fallback ?? new InMemoryLoginGuardBackend(this.cfg);
    this.timeoutMs = options.timeoutMs ?? 2500;
  }

  private async pipeline(commands: Array<Array<string | number>>): Promise<UpstashPipelineResult[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(`${this.restUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(commands),
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Upstash Redis HTTP ${res.status}`);
      }
      const data = (await res.json()) as unknown;
      if (!Array.isArray(data)) {
        throw new Error('Unexpected Upstash Redis pipeline response');
      }
      for (const item of data as UpstashPipelineResult[]) {
        if (item?.error) {
          throw new Error(item.error);
        }
      }
      return data as UpstashPipelineResult[];
    } finally {
      clearTimeout(timer);
    }
  }

  private parseIntResult(value: unknown): number {
    if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.floor(value));
    if (typeof value === 'string') {
      const n = Number.parseInt(value, 10);
      if (Number.isFinite(n)) return Math.max(0, n);
    }
    return 0;
  }

  async evaluate(
    action: LoginGuardAction,
    rawUsername: unknown,
    rawIp: string,
    now: number = Date.now()
  ): Promise<LoginGuardDecision> {
    const username = sanitizeUsername(rawUsername) || 'unknown';
    const ip = rawIp.trim().slice(0, 64) || 'local';

    const ipCountKey = `${this.keyPrefix}:ip:${ip}:${username}:cnt`;
    const ipBlockKey = `${this.keyPrefix}:ip:${ip}:${username}:blk`;
    const userCountKey = `${this.keyPrefix}:u:${username}:cnt`;
    const userBlockKey = `${this.keyPrefix}:u:${username}:blk`;

    try {
      if (action === 'reset') {
        const res = await this.pipeline([['PTTL', userBlockKey], ['DEL', ipCountKey, ipBlockKey]]);
        const userBlockTtl = this.parseIntResult(res[0]?.result);
        // Only clear the global username counter if it is not currently locked out
        if (userBlockTtl <= 0) {
          await this.pipeline([['DEL', userCountKey]]);
        }
        return { allowed: true, status: 200, remaining: this.cfg.maxAttemptsPerIpUser };
      }

      if (action === 'check') {
        const res = await this.pipeline([
          ['GET', ipCountKey],
          ['PTTL', ipBlockKey],
          ['GET', userCountKey],
          ['PTTL', userBlockKey],
        ]);
        const ipCount = this.parseIntResult(res[0]?.result);
        const ipBlockTtl = this.parseIntResult(res[1]?.result);
        const userCount = this.parseIntResult(res[2]?.result);
        const userBlockTtl = this.parseIntResult(res[3]?.result);
        const activeTtlMs = Math.max(ipBlockTtl, userBlockTtl);
        if (activeTtlMs > 0) {
          const retryMinutes = Math.max(1, Math.ceil(activeTtlMs / 60_000));
          return {
            allowed: false,
            status: 429,
            remaining: 0,
            retryMinutes,
            message: `Juda ko'p noto'g'ri urinish. ${retryMinutes} daqiqadan so'ng qayta urinib ko'ring.`,
          };
        }
        const ipRem = Math.max(0, this.cfg.maxAttemptsPerIpUser - ipCount);
        const userRem = Math.max(0, this.cfg.maxAttemptsPerUser - userCount);
        return { allowed: true, status: 200, remaining: Math.min(ipRem, userRem) };
      }

      // action === 'fail'
      const incRes = await this.pipeline([
        ['INCR', ipCountKey],
        ['PTTL', ipCountKey],
        ['PTTL', ipBlockKey],
        ['INCR', userCountKey],
        ['PTTL', userCountKey],
        ['PTTL', userBlockKey],
      ]);
      const ipCount = this.parseIntResult(incRes[0]?.result);
      const ipCountTtl = this.parseIntResult(incRes[1]?.result);
      const ipBlockTtl = this.parseIntResult(incRes[2]?.result);
      const userCount = this.parseIntResult(incRes[3]?.result);
      const userCountTtl = this.parseIntResult(incRes[4]?.result);
      const userBlockTtl = this.parseIntResult(incRes[5]?.result);

      const postCommands: Array<Array<string | number>> = [];
      if (ipCount === 1 || ipCountTtl <= 0) {
        postCommands.push(['PEXPIRE', ipCountKey, this.cfg.windowMs]);
      }
      if (userCount === 1 || userCountTtl <= 0) {
        postCommands.push(['PEXPIRE', userCountKey, this.cfg.windowMs]);
      }

      let nextIpBlockTtl = ipBlockTtl;
      let nextUserBlockTtl = userBlockTtl;
      if (ipBlockTtl <= 0 && ipCount >= this.cfg.maxAttemptsPerIpUser) {
        postCommands.push(['SET', ipBlockKey, '1', 'PX', this.cfg.blockMs]);
        nextIpBlockTtl = this.cfg.blockMs;
      }
      if (userBlockTtl <= 0 && userCount >= this.cfg.maxAttemptsPerUser) {
        postCommands.push(['SET', userBlockKey, '1', 'PX', this.cfg.blockMs]);
        nextUserBlockTtl = this.cfg.blockMs;
      }

      if (postCommands.length > 0) {
        await this.pipeline(postCommands);
      }

      const activeTtlMs = Math.max(nextIpBlockTtl, nextUserBlockTtl);
      if (activeTtlMs > 0) {
        const retryMinutes = Math.max(1, Math.ceil(activeTtlMs / 60_000));
        return {
          allowed: false,
          status: 429,
          remaining: 0,
          retryMinutes,
          message: `Juda ko'p noto'g'ri urinish. Hisob ${retryMinutes} daqiqaga vaqtincha bloklandi.`,
        };
      }

      const ipRem = Math.max(0, this.cfg.maxAttemptsPerIpUser - ipCount);
      const userRem = Math.max(0, this.cfg.maxAttemptsPerUser - userCount);
      return {
        allowed: true,
        status: 200,
        remaining: Math.min(ipRem, userRem),
      };
    } catch {
      // Fail-safe degradation: keep single-instance protection active if Redis is unreachable
      return this.fallback.evaluate(action, rawUsername, rawIp, now);
    }
  }
}

export function createLoginGuardBackend(
  env: Record<string, string | undefined> = process.env,
  config: Partial<LoginGuardConfig> = {}
): { backend: LoginGuardBackend; mode: LoginGuardMode } {
  const restUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const inMemoryFallback = new InMemoryLoginGuardBackend(config);

  if (restUrl && restToken && restUrl.startsWith('https://')) {
    const backend = new UpstashRedisLoginGuard({
      restUrl,
      restToken,
      config,
      fallback: inMemoryFallback,
    });
    return { backend, mode: 'upstash_redis' };
  }

  return { backend: inMemoryFallback, mode: 'in_memory' };
}
