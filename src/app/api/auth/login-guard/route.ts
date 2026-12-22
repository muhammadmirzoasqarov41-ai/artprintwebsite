import { NextResponse } from 'next/server';

interface AttemptRecord {
  count: number;
  firstAttemptAt: number;
  blockedUntil: number;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;
const BLOCK_MS = 15 * 60 * 1000; // 15 minutes lockout

// Note: On a multi-instance Standard Firebase deployment, replace with Redis/Firestore Admin counter.
const attempts = new Map<string, AttemptRecord>();

function getClientKey(request: Request, username: string): string {
  const fwd = request.headers.get('x-forwarded-for') || '';
  const ip = fwd.split(',')[0]?.trim() || 'local';
  const user = username.trim().toLowerCase().slice(0, 32) || 'unknown';
  return `${ip}:${user}`;
}

function pruneExpired(now: number) {
  if (attempts.size > 2000) {
    for (const [k, v] of attempts.entries()) {
      if (now > v.blockedUntil && now - v.firstAttemptAt > WINDOW_MS) {
        attempts.delete(k);
      }
    }
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: 'check' | 'fail' | 'reset';
      username?: string;
    };
    const action = body.action || 'check';
    const username = typeof body.username === 'string' ? body.username : '';
    const key = getClientKey(request, username);
    const now = Date.now();
    pruneExpired(now);

    if (action === 'reset') {
      attempts.delete(key);
      return NextResponse.json({ allowed: true, remaining: MAX_ATTEMPTS });
    }

    const current = attempts.get(key);

    if (action === 'check') {
      if (current && current.blockedUntil > now) {
        const retryMinutes = Math.max(1, Math.ceil((current.blockedUntil - now) / 60_000));
        return NextResponse.json(
          {
            allowed: false,
            remaining: 0,
            retryMinutes,
            message: `Juda ko'p noto'g'ri urinish. ${retryMinutes} daqiqadan so'ng qayta urinib ko'ring.`,
          },
          { status: 429 }
        );
      }
      if (current && now - current.firstAttemptAt > WINDOW_MS) {
        attempts.delete(key);
        return NextResponse.json({ allowed: true, remaining: MAX_ATTEMPTS });
      }
      return NextResponse.json({
        allowed: true,
        remaining: Math.max(0, MAX_ATTEMPTS - (current?.count || 0)),
      });
    }

    // action === 'fail'
    if (!current || now - current.firstAttemptAt > WINDOW_MS) {
      attempts.set(key, { count: 1, firstAttemptAt: now, blockedUntil: 0 });
      return NextResponse.json({
        allowed: true,
        remaining: MAX_ATTEMPTS - 1,
      });
    }

    const nextCount = current.count + 1;
    if (nextCount >= MAX_ATTEMPTS) {
      const blockedUntil = now + BLOCK_MS;
      attempts.set(key, {
        count: nextCount,
        firstAttemptAt: current.firstAttemptAt,
        blockedUntil,
      });
      return NextResponse.json(
        {
          allowed: false,
          remaining: 0,
          retryMinutes: Math.ceil(BLOCK_MS / 60_000),
          message: "Juda ko'p noto'g'ri urinish. Hisob 15 daqiqaga vaqtincha bloklandi.",
        },
        { status: 429 }
      );
    }

    attempts.set(key, {
      count: nextCount,
      firstAttemptAt: current.firstAttemptAt,
      blockedUntil: 0,
    });
    return NextResponse.json({
      allowed: true,
      remaining: MAX_ATTEMPTS - nextCount,
    });
  } catch {
    return NextResponse.json({ allowed: true, remaining: MAX_ATTEMPTS });
  }
}
