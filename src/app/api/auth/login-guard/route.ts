import { NextResponse } from 'next/server';
import {
  createLoginGuardBackend,
  extractClientIp,
  type LoginGuardAction,
} from '@/lib/loginGuard';

// Uses Upstash Redis REST backend when UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN
// are configured (https://...). Otherwise falls back explicitly to single-instance in-memory store.
const { backend: loginGuard } = createLoginGuardBackend();

const VALID_ACTIONS = new Set<LoginGuardAction>(['check', 'fail', 'reset']);

export async function POST(request: Request) {
  try {
    const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return NextResponse.json({ allowed: false, message: "Noto'g'ri so'rov formati." }, { status: 400 });
    }

    const actionRaw = raw.action ?? 'check';
    if (typeof actionRaw !== 'string' || !VALID_ACTIONS.has(actionRaw as LoginGuardAction)) {
      return NextResponse.json({ allowed: false, message: "Noto'g'ri amal." }, { status: 400 });
    }

    const action = actionRaw as LoginGuardAction;
    const ip = extractClientIp(request.headers);
    const decision = await loginGuard.evaluate(action, raw.username, ip);

    return NextResponse.json(
      {
        allowed: decision.allowed,
        remaining: decision.remaining,
        ...(decision.retryMinutes ? { retryMinutes: decision.retryMinutes } : {}),
        ...(decision.message ? { message: decision.message } : {}),
      },
      { status: decision.status }
    );
  } catch {
    return NextResponse.json({ allowed: false, message: "So'rovni tekshirib bo'lmadi." }, { status: 400 });
  }
}
