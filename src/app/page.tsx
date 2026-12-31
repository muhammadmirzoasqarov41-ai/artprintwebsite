"use client";

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  TrendingUp,
  Wallet,
  Eye,
  Printer,
  Pencil,
  Trash2,
  Banknote,
  Building2,
  ClipboardList,
  CheckCircle2,
  Bell,
  Clock,
  Users,
  ShieldCheck,
  UserCheck,
  History,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { ArtprintLoadingScreen, CatLoader } from '@/components/pos/CatLoader';
import { AppShell } from '@/components/pos/AppShell';
import type { OverviewChartPoint } from '@/components/pos/OverviewChart';
import { getAuditActionLabel } from '@/lib/auditLabels';

const OverviewChart = dynamic(
  () => import('@/components/pos/OverviewChart').then((mod) => mod.OverviewChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[220px] flex items-center justify-center">
        <CatLoader size="sm" />
      </div>
    ),
  }
);
import { TransactionCancelDialog } from '@/components/pos/TransactionCancelDialog';
import { TransactionFormModal } from '@/components/pos/TransactionFormModal';
import { TransactionDetailModal } from '@/components/pos/TransactionDetailModal';
import { ReceiptPrintModal } from '@/components/pos/ReceiptPrintModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { usePosData } from '@/contexts/PosDataContext';
import {
  formatPaymentMethodLabel,
  REPORT_STATUS_LABELS,
  ROLE_LABELS,
  TRANSACTION_TYPE_LABELS,
  type PosTransaction,
  type TransactionType,
} from '@/types';
import { formatUzs, toIntUzs } from '@/lib/currencyUtils';
import {
  formatDateTimeUz,
  formatDateUz,
  getPresetDateRange,
  shiftDateKey,
  toTashkentDateKey,
  type DatePreset,
} from '@/lib/dateUtils';
import { computePeriodComparison } from '@/lib/accounting';

const PERIOD_TABS: ReadonlyArray<{ id: DatePreset; label: string }> = [
  { id: 'today', label: 'Bugun' },
  { id: 'yesterday', label: 'Kecha' },
  { id: 'week', label: 'Shu hafta' },
  { id: 'month', label: 'Shu oy' },
  { id: 'custom', label: 'Boshqa sana' },
];

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

function getNotificationExpiryMs(n: { createdAt: string; expiresAt?: string }): number {
  if (n.expiresAt) {
    const ms = new Date(n.expiresAt).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  const created = new Date(n.createdAt).getTime();
  return Number.isNaN(created) ? 0 : created + FOUR_HOURS_MS;
}

function formatRemainingUz(remainingMs: number): string {
  if (remainingMs <= 0) return 'muddati tugagan';
  const totalMins = Math.ceil(remainingMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours > 0 && mins > 0) return `${hours} soat ${mins} daq qoldi`;
  if (hours > 0) return `${hours} soat qoldi`;
  return `${mins} daq qoldi`;
}

export default function DashboardPage() {
  const { user, userPreferences, loading: authLoading, authReady } = useAuth();
  const {
    transactions,
    members,
    auditLogs,
    reports,
    notifications,
    summary,
    dataLoading,
    summaryLoading,
    hasMoreTransactions,
    fetchRangeTransactions,
    role,
    isSuperAdmin,
    isEmployee,
    canAddIncome,
    canAddExpense,
    canAddTransfer,
    canEditTransaction,
    canCancelTransaction,
  } = usePosData();

  const [preset, setPreset] = React.useState<DatePreset>('month');
  const [customStart, setCustomStart] = React.useState(shiftDateKey(toTashkentDateKey(), -6));
  const [customEnd, setCustomEnd] = React.useState(toTashkentDateKey());
  const [searchQuery, setSearchQuery] = React.useState('');
  const [nowMs, setNowMs] = React.useState(0);

  React.useEffect(() => {
    setNowMs(Date.now());
    if (notifications.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, [notifications.length]);

  // Modals
  const [formOpen, setFormOpen] = React.useState(false);
  const [formType, setFormType] = React.useState<TransactionType>('income');
  const [editingTx, setEditingTx] = React.useState<PosTransaction | null>(null);
  const [detailTx, setDetailTx] = React.useState<PosTransaction | null>(null);
  const [receiptTx, setReceiptTx] = React.useState<PosTransaction | null>(null);
  const [cancelTx, setCancelTx] = React.useState<PosTransaction | null>(null);

  const range = React.useMemo(
    () => getPresetDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  // When Firestore holds more than the live 200-doc window, fetch the full period (including
  // previous comparison period) so KPI totals and delta % reflect ALL real transactions.
  const [rangeTransactions, setRangeTransactions] = React.useState<PosTransaction[] | null>(null);
  const [loadedRangeKey, setLoadedRangeKey] = React.useState<string | null>(null);
  const rangeStartMs = range.prevStart?.getTime() ?? range.start?.getTime() ?? null;
  const rangeEndMs = range.end?.getTime() ?? null;
  const rangeKey = `${preset}:${rangeStartMs ?? 'all'}:${rangeEndMs ?? 'all'}`;

  React.useEffect(() => {
    if (!user || isSuperAdmin || dataLoading || !hasMoreTransactions) {
      setRangeTransactions(null);
      setLoadedRangeKey(null);
      return;
    }

    let cancelled = false;
    const bufferMs = 24 * 60 * 60 * 1000;
    const startIso = rangeStartMs !== null ? new Date(rangeStartMs - bufferMs).toISOString() : undefined;
    const endIso = rangeEndMs !== null ? new Date(rangeEndMs + bufferMs).toISOString() : undefined;

    fetchRangeTransactions(startIso, endIso)
      .then((rows) => {
        if (!cancelled) {
          setRangeTransactions(rows);
          setLoadedRangeKey(rangeKey);
        }
      })
      .catch((err) => {
        console.error('Range transactions fetch error:', err);
        if (!cancelled) {
          setLoadedRangeKey(rangeKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, isSuperAdmin, dataLoading, hasMoreTransactions, rangeStartMs, rangeEndMs, rangeKey, fetchRangeTransactions]);

  const needsFullRange = !isSuperAdmin && hasMoreTransactions;
  const rangeLoading = needsFullRange && loadedRangeKey !== rangeKey;
  const balanceLoading = dataLoading || summaryLoading;
  const periodCardsLoading = dataLoading || rangeLoading || summaryLoading;
  const periodContentLoading = dataLoading || rangeLoading;

  const periodSourceTransactions = React.useMemo(() => {
    if (periodContentLoading) return [];
    if (!hasMoreTransactions || !rangeTransactions) return transactions;
    const byId = new Map<string, PosTransaction>();
    for (const tx of rangeTransactions) byId.set(tx.id, tx);
    for (const tx of transactions) byId.set(tx.id, tx); // live edits/cancels/adds always win
    return Array.from(byId.values()).sort((a, b) => {
      const dt = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dt !== 0) return dt;
      return b.id.localeCompare(a.id);
    });
  }, [periodContentLoading, hasMoreTransactions, rangeTransactions, transactions]);

  const periodComparison = React.useMemo(
    () =>
      computePeriodComparison(
        periodSourceTransactions,
        range.start,
        range.end,
        range.prevStart,
        range.prevEnd
      ),
    [periodSourceTransactions, range.start, range.end, range.prevStart, range.prevEnd]
  );

  const filteredTransactions = React.useMemo(() => {
    const startMs = range.start ? range.start.getTime() : null;
    const endMs = range.end ? range.end.getTime() : null;
    const q = searchQuery.trim().toLowerCase();

    return periodSourceTransactions.filter((tx) => {
      const ms = new Date(tx.date).getTime();
      if (startMs !== null && ms < startMs) return false;
      if (endMs !== null && ms > endMs) return false;
      if (q) {
        const hay = `${tx.txNumber} ${tx.description || ''} ${tx.category} ${tx.customerName || ''} ${formatPaymentMethodLabel(tx.paymentMethod)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [periodSourceTransactions, range.start, range.end, searchQuery]);

  // Compact daily overview chart
  const chartData = React.useMemo<OverviewChartPoint[]>(() => {
    const dayMap = new Map<string, { income: number; expense: number }>();
    const active = filteredTransactions.filter(
      (t) => t.status === 'confirmed' && t.type !== 'transfer'
    );
    active.forEach((tx) => {
      const key = toTashkentDateKey(tx.date);
      const cur = dayMap.get(key) || { income: 0, expense: 0 };
      if (tx.type === 'income') cur.income += toIntUzs(tx.amount);
      else cur.expense += toIntUzs(tx.amount);
      dayMap.set(key, cur);
    });
    return Array.from(dayMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([key, vals]) => ({
        label: formatDateUz(`${key}T12:00:00+05:00`).slice(0, 5),
        income: vals.income,
        expense: vals.expense,
      }));
  }, [filteredTransactions]);

  const openQuickModal = (type: TransactionType) => {
    setEditingTx(null);
    setFormType(type);
    setFormOpen(true);
  };

  const renderDelta = (pct: number | null, invertGood = false) => {
    if (pct === null) {
      return <span className="text-[11px] text-muted-foreground">Avvalgi davr bilan solishtirib bo&apos;lmaydi</span>;
    }
    const isPositive = pct > 0;
    const isGood = invertGood ? pct <= 0 : pct >= 0;
    return (
      <span className={`text-[11px] font-medium ${isGood ? 'text-emerald-600' : 'text-red-600'}`}>
        {isPositive ? `+${pct}%` : `${pct}%`} avvalgi davrga nisbatan
      </span>
    );
  };

  if (!authReady || authLoading || (!user && dataLoading)) {
    return (
      <ArtprintLoadingScreen
        label="Yuklanmoqda"
        sublabel="Boshqaruv paneli yuklanmoqda"
      />
    );
  }

  if (isSuperAdmin) {
    const activeMembersCount = members.filter((m) => m.active).length;
    const inactiveMembersCount = members.length - activeMembersCount;
    const superAdminCount = members.filter((m) => m.role === 'super_admin').length;
    const bossCount = members.filter((m) => m.role === 'boss').length;
    const employeeCount = members.filter((m) => m.role === 'employee').length;
    const sortedMembers = [...members].sort((a, b) => {
      const aTime = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
      const bTime = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
      return bTime - aTime;
    });

    return (
      <AppShell
        title="Boshqaruv paneli"
        headerActions={
          <Button asChild size="sm" className="h-9 gap-1.5">
            <Link href="/foydalanuvchilar">
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Foydalanuvchilar</span>
            </Link>
          </Button>
        }
      >
        <div className="space-y-5">
          {/* 4 Oversight Summary Cards (NO finance / kirim / chiqim) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                  JAMI FOYDALANUVCHILAR
                </span>
                <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Users className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-foreground">
                  {members.length}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  Tizimdagi barcha hisoblar
                </div>
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                  FAOL FOYDALANUVCHILAR
                </span>
                <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                  <UserCheck className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600">
                  {activeMembersCount}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {inactiveMembersCount} ta faol emas
                </div>
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                  BOSS / XODIMLAR
                </span>
                <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-primary flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-foreground">
                  {bossCount} / {employeeCount}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {superAdminCount} ta Super Admin
                </div>
              </div>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                  AUDIT YOZUVLARI
                </span>
                <div className="h-9 w-9 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
                  <History className="h-5 w-5" />
                </div>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-foreground">
                  {auditLogs.length}
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  So&apos;nggi tizim harakatlari
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {/* Users status & last logins */}
            <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-foreground">Foydalanuvchilar holati</h2>
                  <p className="text-xs text-muted-foreground">Oxirgi kirish vaqti va lavozimlar</p>
                </div>
                <Link
                  href="/foydalanuvchilar"
                  className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                >
                  Barchasini boshqarish →
                </Link>
              </div>
              {dataLoading ? (
                <div className="py-10 flex items-center justify-center">
                  <CatLoader size="md" />
                </div>
              ) : sortedMembers.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Foydalanuvchilar topilmadi.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                        <th className="py-2.5 px-4">Foydalanuvchi</th>
                        <th className="py-2.5 px-4">Lavozim</th>
                        <th className="py-2.5 px-4">Holat</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Oxirgi kirish</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {sortedMembers.slice(0, 12).map((m) => (
                        <tr key={m.uid} className="hover:bg-muted/30">
                          <td className="py-2.5 px-4 min-w-0">
                            <div className="text-xs font-semibold text-foreground truncate">
                              {m.displayName}
                            </div>
                            {m.username && (
                              <div className="text-[11px] font-mono text-muted-foreground truncate">
                                @{m.username}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                            <span className="font-medium text-foreground">
                              {ROLE_LABELS[m.role]}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold ${
                                m.active
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                  : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                              }`}
                            >
                              {m.active ? 'Faol' : 'Faol emas'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                            {m.lastLoginAt ? formatDateTimeUz(m.lastLoginAt) : 'Kirmagan'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Recent Audit Logs */}
            <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-foreground">So&apos;nggi harakatlar</h2>
                  <p className="text-xs text-muted-foreground">Kim va qachon nima qilgani nazorati</p>
                </div>
                <Link
                  href="/audit"
                  className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                >
                  To&apos;liq jurnal →
                </Link>
              </div>
              {dataLoading ? (
                <div className="py-10 flex items-center justify-center">
                  <CatLoader size="md" />
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Hozircha harakatlar qayd etilmagan.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                        <th className="py-2.5 px-4 whitespace-nowrap">Vaqt</th>
                        <th className="py-2.5 px-4">Foydalanuvchi</th>
                        <th className="py-2.5 px-4">Amal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {auditLogs.slice(0, 12).map((log) => (
                        <tr key={log.id} className="hover:bg-muted/30">
                          <td className="py-2.5 px-4 text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                            {formatDateTimeUz(log.createdAt)}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="text-xs font-semibold text-foreground">
                              {log.actorName || 'Noma\'lum'}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {ROLE_LABELS[log.actorRole]}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-foreground">
                            {getAuditActionLabel(log.action)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </div>
      </AppShell>
    );
  }

  if (isEmployee) {
    const todayKey = toTashkentDateKey();
    const todayReport = reports.find((r) => r.date === todayKey);
    const approvedCount = reports.filter((r) => r.status === 'tasdiqlandi').length;
    const pendingCount = reports.filter((r) => r.status === 'yangi' || r.status === 'korib_chiqilmoqda').length;
    const displayName = userPreferences?.displayName || user?.displayName || userPreferences?.username || 'Xodim';
    const activeNotifications = notifications.filter((n) => {
      if (nowMs === 0) return true;
      return getNotificationExpiryMs(n) > nowMs;
    });

    return (
      <AppShell
        title="Boshqaruv paneli"
        headerActions={
          <div className="flex items-center gap-2">
            <Button asChild size="sm" className="h-9 gap-1.5">
              <Link href="/ishchilar-hisobotlari">
                <ClipboardList className="h-4 w-4" />
                Kunlik hisobot
              </Link>
            </Button>
            {canAddIncome && (
              <Button
                size="sm"
                onClick={() => openQuickModal('income')}
                className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 gap-1.5"
              >
                <ArrowDownLeft className="h-4 w-4" />
                <span className="hidden sm:inline">Kirim</span>
              </Button>
            )}
            {canAddExpense && (
              <Button
                size="sm"
                onClick={() => openQuickModal('expense')}
                className="bg-red-600 hover:bg-red-700 text-white h-9 gap-1.5"
              >
                <ArrowUpRight className="h-4 w-4" />
                <span className="hidden sm:inline">Chiqim</span>
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          {/* Welcome Banner */}
          <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <h2 className="text-xl font-bold text-foreground">
              Xush kelibsiz, {displayName}!
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Lavozim: <strong className="text-foreground">{ROLE_LABELS[role]}</strong> · Bugungi sana:{' '}
              <span className="font-mono">{formatDateUz(`${todayKey}T12:00:00+05:00`)}</span>
            </p>
          </section>

          {/* Personal KPI Cards (NO company profit/balances) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Bugungi hisobot
                </span>
                <Clock className="h-4 w-4 text-primary" />
              </div>
              <div className="text-lg font-bold text-foreground">
                {todayReport ? REPORT_STATUS_LABELS[todayReport.status] : 'Topshirilmagan'}
              </div>
              <Link href="/ishchilar-hisobotlari" className="text-xs font-semibold text-primary hover:underline">
                {todayReport ? "Hisobotni ko'rish →" : "Hozir topshirish →"}
              </Link>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Tasdiqlangan hisobotlar
                </span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600">
                {approvedCount}
              </div>
              <span className="text-xs text-muted-foreground">Jami {reports.length} ta hisobotdan</span>
            </div>

            <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                  Ko&apos;rib chiqilmoqda
                </span>
                <ClipboardList className="h-4 w-4 text-amber-600" />
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-600">
                {pendingCount}
              </div>
              <span className="text-xs text-muted-foreground">Rahbariyat tasdig&apos;ini kutmoqda</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Boss Announcements */}
            <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">Rahbariyat xabarlari</h3>
              </div>
              {activeNotifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Hozircha faol xabarlar yo&apos;q.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {activeNotifications.slice(0, 6).map((n) => {
                    const remainingMs = nowMs > 0 ? getNotificationExpiryMs(n) - nowMs : FOUR_HOURS_MS;
                    return (
                      <div key={n.id} className="p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">{n.title}</span>
                          <span className="text-[11px] text-muted-foreground font-mono shrink-0">
                            {formatDateTimeUz(n.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground whitespace-pre-wrap">{n.message}</p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] text-primary font-medium">{n.senderName || 'Rahbariyat'}</span>
                          {nowMs > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300 rounded px-1.5 py-0.5">
                              <Clock className="h-3 w-3" />
                              {formatRemainingUz(remainingMs)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Personal Activity */}
            <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">Mening so&apos;nggi hisobotlarim</h3>
                <Link href="/ishchilar-hisobotlari" className="text-xs font-semibold text-primary hover:underline">
                  Barchasi →
                </Link>
              </div>
              {reports.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Hali kunlik hisobot topshirmagansiz.
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {reports.slice(0, 5).map((r) => (
                    <div key={r.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-muted-foreground">{r.date}</div>
                        <div className="text-sm text-foreground truncate mt-0.5">{r.completedWork}</div>
                      </div>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-muted shrink-0">
                        {REPORT_STATUS_LABELS[r.status]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Full income & expense transaction table (same data as Owner/Boss) */}
          <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-foreground">Barcha kirim va chiqim tranzaksiyalari</h3>
                <p className="text-xs text-muted-foreground">
                  {transactions.length} ta yuklangan yozuv · To&apos;liq ro&apos;yxat, filtr va eksport uchun bo&apos;limga o&apos;ting.
                </p>
              </div>
              <Link href="/tranzaksiyalar" className="text-xs font-semibold text-primary hover:underline">
                Barchasini ko&apos;rish →
              </Link>
            </div>
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                Hozircha tranzaksiyalar yo&apos;q.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                      <th className="py-2.5 px-3 whitespace-nowrap">ID</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Sana</th>
                      <th className="py-2.5 px-3">Izoh</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Toifa</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Tur</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Summa</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">To&apos;lov usuli</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Holat</th>
                      <th className="py-2.5 px-3 text-right whitespace-nowrap">Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {transactions.slice(0, 15).map((tx) => {
                      const isInc = tx.type === 'income';
                      const isExp = tx.type === 'expense';
                      const isCancelled = tx.status === 'cancelled';
                      const isLegacyMissing = !tx.paymentMethod || tx.paymentMethod === 'bank';
                      const methodText =
                        tx.type === 'transfer' && tx.toPaymentMethod
                          ? `${formatPaymentMethodLabel(tx.paymentMethod)} → ${formatPaymentMethodLabel(tx.toPaymentMethod)}`
                          : formatPaymentMethodLabel(tx.paymentMethod);

                      return (
                        <tr
                          key={tx.id}
                          className={`hover:bg-muted/30 transition-colors ${isCancelled ? 'opacity-55' : ''}`}
                        >
                          <td className="py-2.5 px-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                            {tx.txNumber}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                            {formatDateTimeUz(tx.date)}
                          </td>
                          <td className="py-2.5 px-3 max-w-[220px]">
                            <div className="text-xs font-medium text-foreground truncate">
                              {tx.description || tx.customerName || tx.category}
                            </div>
                            {tx.customerName && tx.description && (
                              <div className="text-[11px] text-muted-foreground truncate">
                                {tx.customerName}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-muted-foreground whitespace-nowrap">
                            {tx.category}
                          </td>
                          <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                            <span
                              className={
                                isCancelled
                                  ? 'text-muted-foreground line-through'
                                  : isInc
                                    ? 'font-semibold text-emerald-600'
                                    : isExp
                                      ? 'font-semibold text-red-600'
                                      : 'font-semibold text-primary'
                              }
                            >
                              {TRANSACTION_TYPE_LABELS[tx.type]}
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                              isCancelled
                                ? 'line-through text-muted-foreground'
                                : isInc
                                  ? 'text-emerald-600'
                                  : isExp
                                    ? 'text-red-600'
                                    : 'text-foreground'
                            }`}
                          >
                            {isInc ? '+' : isExp ? '-' : ''}
                            {formatUzs(tx.amount)}
                          </td>
                          <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                            <span
                              className={
                                isLegacyMissing
                                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                                  : 'text-muted-foreground'
                              }
                            >
                              {methodText}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                isCancelled
                                  ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                              }`}
                            >
                              {isCancelled ? 'Bekor qilingan' : 'Tasdiqlangan'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => setDetailTx(tx)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Ko'rish"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setReceiptTx(tx)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Chek chop etish"
                              >
                                <Printer className="h-4 w-4" />
                              </button>
                              {canEditTransaction && !isCancelled && tx.type !== 'transfer' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTx(tx);
                                    setFormType(tx.type);
                                    setFormOpen(true);
                                  }}
                                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                  title="Tahrirlash"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                              )}
                              {canCancelTransaction && !isCancelled && tx.type !== 'transfer' && (
                                <button
                                  type="button"
                                  onClick={() => setCancelTx(tx)}
                                  className="p-1.5 rounded-md text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                  title="Bekor qilish"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <TransactionFormModal
          open={formOpen}
          onOpenChange={(o) => {
            setFormOpen(o);
            if (!o) setEditingTx(null);
          }}
          initialType={formType}
          editingTransaction={editingTx}
          onSaved={(tx, printAfter) => {
            if (printAfter) setReceiptTx(tx);
          }}
        />
        <TransactionDetailModal
          open={Boolean(detailTx)}
          onOpenChange={(o) => !o && setDetailTx(null)}
          transaction={detailTx}
          onPrint={(tx) => setReceiptTx(tx)}
          onEdit={(tx) => {
            setEditingTx(tx);
            setFormType(tx.type);
            setFormOpen(true);
          }}
        />
        <ReceiptPrintModal
          open={Boolean(receiptTx)}
          onOpenChange={(o) => !o && setReceiptTx(null)}
          transaction={receiptTx}
        />
        <TransactionCancelDialog
          open={Boolean(cancelTx)}
          onOpenChange={(o) => !o && setCancelTx(null)}
          transaction={cancelTx}
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Boshqaruv paneli"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Tranzaksiya qidirish..."
      headerActions={
        <div className="flex items-center gap-2">
          {canAddIncome && (
            <Button
              size="sm"
              onClick={() => openQuickModal('income')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white h-9 gap-1.5"
            >
              <ArrowDownLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Kirim</span>
            </Button>
          )}
          {canAddExpense && (
            <Button
              size="sm"
              onClick={() => openQuickModal('expense')}
              className="bg-red-600 hover:bg-red-700 text-white h-9 gap-1.5"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span className="hidden sm:inline">Chiqim</span>
            </Button>
          )}
          {canAddTransfer && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => openQuickModal('transfer')}
              className="h-9 gap-1.5 hidden sm:inline-flex"
            >
              <ArrowLeftRight className="h-4 w-4" />
              O&apos;tkazma
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* Period Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-card border border-border rounded-lg">
            {PERIOD_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreset(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  preset === tab.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 w-36 bg-card text-xs"
              />
              <span className="text-xs text-muted-foreground">—</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 w-36 bg-card text-xs"
              />
            </div>
          )}
        </div>

        {/* 4 Financial Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* 1. JAMI KIRIM */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                JAMI KIRIM
              </span>
              <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 flex items-center justify-center">
                <ArrowDownLeft className="h-5 w-5" />
              </div>
            </div>
            <div>
              {periodCardsLoading ? (
                <>
                  <div className="h-8 w-40 rounded-md bg-muted animate-pulse" />
                  <div className="h-3.5 w-44 mt-2 rounded bg-muted/70 animate-pulse" />
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-600">
                    {formatUzs(periodComparison.currentIncome)}
                  </div>
                  <div className="mt-1">{renderDelta(periodComparison.incomeDeltaPct)}</div>
                </>
              )}
            </div>
          </div>

          {/* 2. JAMI CHIQIM */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                JAMI CHIQIM
              </span>
              <div className="h-9 w-9 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center">
                <ArrowUpRight className="h-5 w-5" />
              </div>
            </div>
            <div>
              {periodCardsLoading ? (
                <>
                  <div className="h-8 w-40 rounded-md bg-muted animate-pulse" />
                  <div className="h-3.5 w-44 mt-2 rounded bg-muted/70 animate-pulse" />
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold font-mono tabular-nums text-red-600">
                    {formatUzs(periodComparison.currentExpense)}
                  </div>
                  <div className="mt-1">{renderDelta(periodComparison.expenseDeltaPct, true)}</div>
                </>
              )}
            </div>
          </div>

          {/* 3. SOF FOYDA */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                SOF FOYDA
              </span>
              <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-primary flex items-center justify-center">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <div>
              {periodCardsLoading ? (
                <>
                  <div className="h-8 w-40 rounded-md bg-muted animate-pulse" />
                  <div className="h-3.5 w-44 mt-2 rounded bg-muted/70 animate-pulse" />
                </>
              ) : (
                <>
                  <div
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      periodComparison.currentProfit < 0 ? 'text-red-600' : 'text-foreground'
                    }`}
                  >
                    {formatUzs(periodComparison.currentProfit)}
                  </div>
                  <div className="mt-1">{renderDelta(periodComparison.profitDeltaPct)}</div>
                </>
              )}
            </div>
          </div>

          {/* 4. KASSA BALANSI (Total = Cash + Bank, kept distinct from Profit) */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground tracking-wide">
                KASSA BALANSI
              </span>
              <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <div>
              {balanceLoading ? (
                <>
                  <div className="h-8 w-40 rounded-md bg-muted animate-pulse" />
                  <div className="h-3.5 w-48 mt-2.5 rounded bg-muted/70 animate-pulse" />
                </>
              ) : (
                <>
                  <div className="text-2xl font-bold font-mono tabular-nums text-foreground">
                    {formatUzs(summary.totalBalance)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Banknote className="h-3 w-3 text-emerald-600" />
                      Naqd: {formatUzs(summary.cashBalance)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Building2 className="h-3 w-3 text-primary" />
                      Karta/Bank: {formatUzs(summary.bankBalance)}
                    </span>
                    {summary.missingPaymentMethodCount > 0 && (
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        ({summary.missingPaymentMethodCount} ta eski yozuvda to&apos;lov turi ko&apos;rsatilmagan)
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Compact Financial Overview Chart */}
        {!periodContentLoading && chartData.length > 0 && (
          <section className="bg-card border border-border rounded-xl shadow-sm p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">Moliyaviy dinamika</h2>
                <p className="text-xs text-muted-foreground">Tanlangan davr bo&apos;yicha kunlik kirim va chiqim</p>
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                  Kirim
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm bg-red-600" />
                  Chiqim
                </span>
              </div>
            </div>
            <OverviewChart data={chartData} />
          </section>
        )}

        {/* Recent Transactions Table */}
        <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">So&apos;nggi tranzaksiyalar</h2>
              <p className="text-xs text-muted-foreground">
                {periodContentLoading ? 'Yuklanmoqda...' : `${filteredTransactions.length} ta yozuv topildi`}
              </p>
            </div>
            <Link
              href="/tranzaksiyalar"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Barchasini ko&apos;rish →
            </Link>
          </div>

          {periodContentLoading ? (
            <div className="py-12 flex items-center justify-center">
              <CatLoader size="md" label="Yuklanmoqda..." />
            </div>
          ) : filteredTransactions.length === 0 ? (
            <div className="py-14 px-5 text-center space-y-3">
              <p className="text-sm text-muted-foreground">
                Tanlangan davr uchun tranzaksiyalar mavjud emas.
              </p>
              {canAddIncome && (
                <div className="flex items-center justify-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => openQuickModal('income')}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    Kirim qo&apos;shish
                  </Button>
                  {canAddExpense && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openQuickModal('expense')}
                    >
                      Chiqim qo&apos;shish
                    </Button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                    <th className="py-3 px-4 whitespace-nowrap">Sana</th>
                    <th className="py-3 px-4">Izoh</th>
                    <th className="py-3 px-4 whitespace-nowrap">Toifa</th>
                    <th className="py-3 px-4 whitespace-nowrap">Tranzaksiya turi</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Summa</th>
                    <th className="py-3 px-4 whitespace-nowrap">To&apos;lov usuli</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredTransactions.slice(0, 20).map((tx) => {
                    const isInc = tx.type === 'income';
                    const isExp = tx.type === 'expense';
                    const isCancelled = tx.status === 'cancelled';
                    const isLegacyMissing = !tx.paymentMethod || tx.paymentMethod === 'bank';
                    const methodText =
                      tx.type === 'transfer' && tx.toPaymentMethod
                        ? `${formatPaymentMethodLabel(tx.paymentMethod)} → ${formatPaymentMethodLabel(tx.toPaymentMethod)}`
                        : formatPaymentMethodLabel(tx.paymentMethod);

                    return (
                      <tr
                        key={tx.id}
                        className={`hover:bg-muted/30 transition-colors ${isCancelled ? 'opacity-55' : ''}`}
                      >
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                          {formatDateTimeUz(tx.date)}
                        </td>
                        <td className="py-3 px-4 max-w-[240px]">
                          <div className="font-medium text-foreground truncate">
                            {tx.description || tx.customerName || tx.category}
                          </div>
                          {tx.customerName && tx.description && (
                            <div className="text-xs text-muted-foreground truncate">
                              {tx.customerName}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                          {tx.category}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              isCancelled
                                ? 'text-muted-foreground line-through'
                                : isInc
                                  ? 'font-semibold text-emerald-600'
                                  : isExp
                                    ? 'font-semibold text-red-600'
                                    : 'font-semibold text-primary'
                            }
                          >
                            {TRANSACTION_TYPE_LABELS[tx.type]}
                            {isCancelled ? ' (bekor)' : ''}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            isCancelled
                              ? 'line-through text-muted-foreground'
                              : isInc
                                ? 'text-emerald-600'
                                : isExp
                                  ? 'text-red-600'
                                  : 'text-foreground'
                          }`}
                        >
                          {isInc ? '+' : isExp ? '-' : ''}
                          {formatUzs(tx.amount)}
                        </td>
                        <td className="py-3 px-4 text-xs whitespace-nowrap">
                          <span
                            className={
                              isLegacyMissing
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-muted-foreground'
                            }
                          >
                            {methodText}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setDetailTx(tx)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Ko'rish"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setReceiptTx(tx)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Chek chop etish"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            {canEditTransaction && !isCancelled && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTx(tx);
                                  setFormType(tx.type);
                                  setFormOpen(true);
                                }}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Tahrirlash"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {canCancelTransaction && !isCancelled && (
                              <button
                                type="button"
                                onClick={() => setCancelTx(tx)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                title="Bekor qilish"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <TransactionFormModal
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditingTx(null);
        }}
        initialType={formType}
        editingTransaction={editingTx}
        onSaved={(tx, printAfter) => {
          if (printAfter) setReceiptTx(tx);
        }}
      />
      <TransactionDetailModal
        open={Boolean(detailTx)}
        onOpenChange={(o) => !o && setDetailTx(null)}
        transaction={detailTx}
        onPrint={(tx) => setReceiptTx(tx)}
        onEdit={(tx) => {
          setEditingTx(tx);
          setFormType(tx.type);
          setFormOpen(true);
        }}
      />
      <ReceiptPrintModal
        open={Boolean(receiptTx)}
        onOpenChange={(o) => !o && setReceiptTx(null)}
        transaction={receiptTx}
      />
      <TransactionCancelDialog
        open={Boolean(cancelTx)}
        onOpenChange={(o) => !o && setCancelTx(null)}
        transaction={cancelTx}
      />
    </AppShell>
  );
}
