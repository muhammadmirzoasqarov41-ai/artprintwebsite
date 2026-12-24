'use client';

import { useEffect, useMemo, useState } from 'react';
import { KeyRound, Search, ShieldCheck } from 'lucide-react';
import { StatusText, statusToTone } from '@/components/saas/StatusText';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ACCOUNT_STATUS_LABELS, formatDateTimeUz } from '@/lib/frontend/format';
import { mockPlatformService } from '@/lib/frontend/mockServices';
import type { PreviewUser } from '@/lib/frontend/types';
import { BUSINESS_ROLE_LABELS, PLATFORM_ROLE_LABELS } from '@/lib/saas/roles';
import { cn } from '@/lib/utils';

type ScopeFilter = 'all' | 'platform' | 'business';

export default function PlatformUsersPage() {
  const [users, setUsers] = useState<PreviewUser[]>([]);
  const [query, setQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void mockPlatformService.listUsers().then(setUsers);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (scopeFilter !== 'all' && u.scope !== scopeFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.businessName ?? '').toLowerCase().includes(q)
      );
    });
  }, [users, query, scopeFilter]);

  const roleLabel = (u: PreviewUser) => {
    if (u.scope === 'platform' && u.platformRole) return PLATFORM_ROLE_LABELS[u.platformRole];
    if (u.businessRole) return BUSINESS_ROLE_LABELS[u.businessRole];
    return '—';
  };

  const handleToggleBlock = async (user: PreviewUser) => {
    setBusyId(user.id);
    try {
      const nextStatus = user.status === 'active' ? 'blocked' : 'active';
      const res = await mockPlatformService.updateUserStatus(user.id, nextStatus);
      setUsers((prev) => prev.map((item) => (item.id === user.id ? res.data : item)));
      setFeedback(res.messageUz);
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPasswordPreview = async (user: PreviewUser) => {
    setBusyId(user.id);
    try {
      const res = await mockPlatformService.requestPasswordResetPreview(user.id);
      setFeedback(res.messageUz);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleForceChange = async (user: PreviewUser) => {
    setBusyId(user.id);
    try {
      const res = await mockPlatformService.toggleForcePasswordChange(user.id);
      setUsers((prev) => prev.map((item) => (item.id === user.id ? res.data : item)));
      setFeedback(res.messageUz);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
          Foydalanuvchilar boshqaruvi
        </h1>
        <p className="text-sm text-muted-foreground">
          Barcha platforma va biznes hisoblari. Xavfsizlik qoidasiga ko‘ra haqiqiy parollar
          hech qachon ko‘rsatilmaydi va saqlanmaydi.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <span>
          Parolni boshqarish faqat xavfsiz tiklash havolasi yoki keyingi kirishda almashtirish
          talabi orqali amalga oshiriladi (ushbu sahifada simulyatsiya qilingan).
        </span>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {feedback}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ism, login, email yoki biznes..."
            className="pl-9"
          />
        </div>

        <div className="flex gap-1.5" role="group" aria-label="Rol sohasi filtri">
          {(
            [
              { value: 'all', label: 'Barchasi' },
              { value: 'platform', label: 'Platforma' },
              { value: 'business', label: 'Biznes' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setScopeFilter(opt.value)}
              className={cn(
                'h-8 rounded-md px-3 text-xs font-medium transition-colors',
                scopeFilter === opt.value
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Foydalanuvchi</th>
              <th className="px-5 py-3">Rol / Biznes</th>
              <th className="px-5 py-3">Holat</th>
              <th className="px-5 py-3">So‘nggi faollik</th>
              <th className="px-5 py-3 text-right">Simulyatsiya amallari</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((u) => (
              <tr key={u.id} className="hover:bg-muted/20 transition-colors">
                <td className="px-5 py-3.5">
                  <div className="font-medium text-foreground">{u.displayName}</div>
                  <div className="font-mono text-xs text-muted-foreground">
                    @{u.username} · {u.email}
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <div className="text-foreground">{roleLabel(u)}</div>
                  <div className="text-xs text-muted-foreground">
                    {u.businessName ?? 'AnjurXKassa platforma'}
                    {u.mustChangePassword ? ' · Parol almashtirish kutilmoqda' : ''}
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <StatusText
                    label={ACCOUNT_STATUS_LABELS[u.status]}
                    tone={statusToTone(u.status)}
                  />
                </td>
                <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                  {formatDateTimeUz(u.lastActiveAt)}
                </td>
                <td className="px-5 py-3.5 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === u.id}
                      onClick={() => handleResetPasswordPreview(u)}
                    >
                      <KeyRound className="mr-1 h-3.5 w-3.5" />
                      Tiklash havolasi
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === u.id}
                      onClick={() => handleToggleForceChange(u)}
                    >
                      {u.mustChangePassword ? 'Talabni yechish' : 'Majburiy parol'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={u.status === 'active' ? 'destructive' : 'default'}
                      disabled={busyId === u.id}
                      onClick={() => handleToggleBlock(u)}
                    >
                      {u.status === 'active' ? 'Bloklash' : 'Faollashtirish'}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
