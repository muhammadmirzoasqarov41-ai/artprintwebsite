"use client";

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ArrowDownLeft,
  ArrowUpRight,
  ListOrdered,
  Users,
  BarChart3,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Bell,
  Search,
  User as UserIcon,
  ClipboardList,
  History,
  Send,
  HelpCircle,
  Clock,
} from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { useAuth } from '@/contexts/AuthContext';
import { usePosData } from '@/contexts/PosDataContext';
import { ArtprintLogo } from '@/components/pos/ArtprintLogo';
import { ForcePasswordChangeGate } from '@/components/pos/ForcePasswordChangeGate';
import { ROLE_LABELS } from '@/types';
import { formatUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz, getTodayHeaderLabel } from '@/lib/dateUtils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

interface AppShellProps {
  title: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const DISMISSED_POPUPS_KEY = 'artprint_dismissed_popups';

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

export function AppShell({
  title,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Qidirish...',
  headerActions,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { user, businessId, userPreferences, mustChangePassword, authReady, loading, logout } = useAuth();
  const {
    isSuperAdmin,
    isBoss,
    isEmployee,
    canAddIncome,
    canAddExpense,
    canViewCustomers,
    canViewFullFinance,
    canManageUsers,
    canViewAuditLogs,
    role,
    transactions,
    notifications,
    members,
    summary,
    sendAnnouncement,
  } = usePosData();

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [todayLabel, setTodayLabel] = React.useState('');
  const [nowMs, setNowMs] = React.useState(0);
  const [dismissedPopupIds, setDismissedPopupIds] = React.useState<string[]>([]);
  const [popupsLoaded, setPopupsLoaded] = React.useState(false);

  // Announcement dialog state (Boss)
  const [announceOpen, setAnnounceOpen] = React.useState(false);
  const [announceTitle, setAnnounceTitle] = React.useState('');
  const [announceMessage, setAnnounceMessage] = React.useState('');
  const [announceTarget, setAnnounceTarget] = React.useState('all');
  const [sendingAnnounce, setSendingAnnounce] = React.useState(false);

  React.useEffect(() => {
    setTodayLabel(getTodayHeaderLabel());
    setNowMs(Date.now());
    try {
      const raw = window.localStorage.getItem(DISMISSED_POPUPS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setDismissedPopupIds(parsed.filter((x): x is string => typeof x === 'string'));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setPopupsLoaded(true);
    }
  }, []);

  React.useEffect(() => {
    if (notifications.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, [notifications.length]);

  const navItems = React.useMemo(() => {
    if (isSuperAdmin) {
      return [
        { href: '/', label: 'Boshqaruv paneli', icon: LayoutDashboard, show: true },
        { href: '/foydalanuvchilar', label: 'Foydalanuvchilar', icon: ShieldCheck, show: true },
        { href: '/audit', label: 'Audit jurnali', icon: History, show: true },
        { href: '/sozlamalar', label: 'Sozlamalar', icon: Settings, show: true },
        { href: '/yordam', label: 'Yordam', icon: HelpCircle, show: true },
      ];
    }

    return [
      { href: '/', label: 'Boshqaruv paneli', icon: LayoutDashboard, show: true },
      { href: '/kirim', label: "Kirim qo'shish", icon: ArrowDownLeft, show: canAddIncome },
      { href: '/chiqim', label: "Chiqim qo'shish", icon: ArrowUpRight, show: canAddExpense },
      { href: '/tranzaksiyalar', label: 'Barcha tranzaksiyalar', icon: ListOrdered, show: canViewFullFinance },
      { href: '/mijozlar', label: 'Mijozlar', icon: Users, show: canViewCustomers },
      { href: '/hisobotlar', label: 'Hisobotlar', icon: BarChart3, show: canViewFullFinance },
      { href: '/ishchilar-hisobotlari', label: 'Ishchilar hisobotlari', icon: ClipboardList, show: true },
      { href: '/foydalanuvchilar', label: 'Foydalanuvchilar', icon: ShieldCheck, show: canManageUsers },
      { href: '/audit', label: 'Audit jurnali', icon: History, show: canViewAuditLogs },
      { href: '/sozlamalar', label: 'Sozlamalar', icon: Settings, show: true },
      { href: '/yordam', label: 'Yordam', icon: HelpCircle, show: true },
    ];
  }, [isSuperAdmin, canAddIncome, canAddExpense, canViewFullFinance, canViewCustomers, canManageUsers, canViewAuditLogs]);

  // Active 4-hour pop-up notification for employees
  const activeEmployeePopup = React.useMemo(() => {
    if (!isEmployee || !popupsLoaded || nowMs === 0 || !user) return null;
    const active = notifications
      .filter((n) => {
        const matchesTarget = n.target === 'all' || n.target === user.uid;
        if (!matchesTarget) return false;
        const expiryMs = getNotificationExpiryMs(n);
        return expiryMs > nowMs && !dismissedPopupIds.includes(n.id);
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return active[0] || null;
  }, [isEmployee, popupsLoaded, nowMs, user, notifications, dismissedPopupIds]);

  const dismissActivePopup = React.useCallback(() => {
    if (!activeEmployeePopup) return;
    setDismissedPopupIds((prev) => {
      const next = prev.includes(activeEmployeePopup.id)
        ? prev
        : [...prev, activeEmployeePopup.id].slice(-100);
      try {
        window.localStorage.setItem(DISMISSED_POPUPS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, [activeEmployeePopup]);

  // Combined real alerts + 4-hour announcements
  const alerts = React.useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      text: string;
      meta: string;
      tone: 'warn' | 'info' | 'announce';
      expired?: boolean;
    }> = [];

    notifications.slice(0, 8).forEach((n) => {
      const expiryMs = getNotificationExpiryMs(n);
      const remainingMs = nowMs > 0 ? expiryMs - nowMs : FOUR_HOURS_MS;
      const isExpired = nowMs > 0 && remainingMs <= 0;

      if (isEmployee && isExpired) return;

      const statusSuffix = nowMs > 0 ? ` • ${formatRemainingUz(remainingMs)}` : '';
      items.push({
        id: `notif-${n.id}`,
        title: n.title,
        text: n.message,
        meta: `${n.senderName || 'Rahbariyat'} • ${formatDateTimeUz(n.createdAt)}${statusSuffix}`,
        tone: isExpired ? 'info' : 'announce',
        expired: isExpired,
      });
    });

    if (isBoss) {
      if (summary.cashBalance < 0) {
        items.push({
          id: 'neg-cash',
          title: 'Naqd kassa ogohlantirishi',
          text: `Naqd kassa balansi manfiy: ${formatUzs(summary.cashBalance)}`,
          meta: "Boshlang'ich balansni tekshiring",
          tone: 'warn',
        });
      }
      if (summary.bankBalance < 0) {
        items.push({
          id: 'neg-bank',
          title: 'Bank/Karta ogohlantirishi',
          text: `Bank/Karta balansi manfiy: ${formatUzs(summary.bankBalance)}`,
          meta: "Hisoblararo o'tkazmalarni tekshiring",
          tone: 'warn',
        });
      }
      transactions
        .filter((t) => t.status === 'cancelled')
        .slice(0, 2)
        .forEach((tx) => {
          items.push({
            id: `cancel-${tx.id}`,
            title: `Bekor qilindi: ${tx.txNumber}`,
            text: formatUzs(tx.amount),
            meta: formatDateTimeUz(tx.cancelledAt || tx.date),
            tone: 'info',
          });
        });
    }
    return items;
  }, [notifications, nowMs, isEmployee, isBoss, summary.cashBalance, summary.bankBalance, transactions]);

  const activeAlertCount = React.useMemo(
    () => alerts.filter((a) => !a.expired).length,
    [alerts]
  );

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingAnnounce(true);
    const ok = await sendAnnouncement({
      title: announceTitle,
      message: announceMessage,
      target: announceTarget,
    });
    setSendingAnnounce(false);
    if (ok) {
      setAnnounceTitle('');
      setAnnounceMessage('');
      setAnnounceTarget('all');
      setAnnounceOpen(false);
    }
  };

  if (!authReady || loading || !user || !businessId) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <CatLoader size="lg" label="Yuklanmoqda..." />
      </div>
    );
  }

  // Block entire application UI until mandatory password change is completed
  if (mustChangePassword) {
    return <ForcePasswordChangeGate />;
  }

  const displayName = userPreferences?.displayName || user?.displayName || userPreferences?.username || 'Foydalanuvchi';
  const initials = displayName.slice(0, 2).toUpperCase();

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-card border-r border-border">
      {/* Brand */}
      <div className={`h-16 flex items-center justify-between px-4 border-b border-border shrink-0 ${collapsed && !isMobile ? 'lg:justify-center lg:px-2' : ''}`}>
        <Link href="/" onClick={() => setMobileOpen(false)} className="min-w-0">
          <ArtprintLogo compact={collapsed && !isMobile} darkText />
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted"
            aria-label="Menyuni yopish"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label={collapsed ? "Menyuni kengaytirish" : "Menyuni yig'ish"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems
          .filter((item) => item.show)
          .map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed && !isMobile ? item.label : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                } ${collapsed && !isMobile ? 'lg:justify-center lg:px-2' : ''}`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active
                      ? 'text-primary-foreground'
                      : item.href === '/kirim'
                        ? 'text-emerald-600'
                        : item.href === '/chiqim'
                          ? 'text-red-600'
                          : ''
                  }`}
                />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
      </nav>

      {/* Bottom User Area */}
      <div className="p-3 border-t border-border shrink-0 space-y-2">
        <div
          className={`flex items-center gap-2.5 px-2 py-2 rounded-lg bg-muted/50 ${
            collapsed && !isMobile ? 'lg:justify-center lg:px-1' : ''
          }`}
        >
          <Avatar className="h-8 w-8 shrink-0 border border-border">
            <AvatarImage src={userPreferences?.profileImageBase64 || user?.photoURL || undefined} alt={displayName} />
            <AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-foreground truncate">{displayName}</div>
              <div className="text-[11px] text-muted-foreground truncate">{ROLE_LABELS[role]}</div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={logout}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors ${
            collapsed && !isMobile ? 'lg:justify-center lg:px-2' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Chiqish</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block sticky top-0 h-screen shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[268px] max-w-[82vw] h-full shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 h-16 bg-card border-b border-border px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-foreground hover:bg-muted"
              aria-label="Menyuni ochish"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-foreground truncate">
                {title}
              </h1>
              {todayLabel && (
                <p className="hidden sm:block text-xs text-muted-foreground truncate">
                  {todayLabel}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {onSearchChange && (
              <div className="relative hidden md:block w-56 lg:w-64">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  type="search"
                  value={searchValue || ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="pl-9 h-9 bg-muted/40 border-border text-sm"
                />
              </div>
            )}

            {headerActions}

            {isBoss && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAnnounceOpen(true)}
                className="h-9 gap-1.5"
                title="Xodimlarga xabar yuborish (4 soat aktiv)"
              >
                <Send className="h-4 w-4 text-primary" />
                <span className="hidden md:inline">Xabar yuborish</span>
              </Button>
            )}

            {/* Notifications */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="relative h-9 w-9 rounded-lg border border-border bg-card hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                  aria-label="Bildirishnomalar"
                >
                  <Bell className="h-4 w-4" />
                  {activeAlertCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold flex items-center justify-center">
                      {activeAlertCount}
                    </span>
                  )}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <div className="flex items-center justify-between px-2 py-1.5">
                  <DropdownMenuLabel className="text-xs font-semibold p-0">Bildirishnomalar</DropdownMenuLabel>
                  {isBoss && (
                    <button
                      type="button"
                      onClick={() => setAnnounceOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                    >
                      <Send className="h-3 w-3" />
                      Xabar yuborish
                    </button>
                  )}
                </div>
                <DropdownMenuSeparator />
                {alerts.length === 0 ? (
                  <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                    Hozircha faol bildirishnomalar yo&apos;q.
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-border">
                    {alerts.map((a) => (
                      <div key={a.id} className={`px-3 py-2.5 text-xs space-y-0.5 ${a.expired ? 'opacity-60' : ''}`}>
                        <div
                          className={
                            a.tone === 'warn'
                              ? 'font-semibold text-red-600'
                              : a.tone === 'announce'
                                ? 'font-semibold text-primary'
                                : 'font-semibold text-foreground'
                          }
                        >
                          {a.title}
                        </div>
                        <div className="text-foreground/90 whitespace-pre-wrap">{a.text}</div>
                        <div className="text-[11px] text-muted-foreground">{a.meta}</div>
                      </div>
                    ))}
                  </div>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* User Profile Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 h-9 px-1.5 sm:px-2 rounded-lg border border-border bg-card hover:bg-muted transition-colors"
                  aria-label="Profil menyusi"
                >
                  <Avatar className="h-6 w-6">
                    <AvatarImage src={userPreferences?.profileImageBase64 || user?.photoURL || undefined} alt={displayName} />
                    <AvatarFallback className="bg-primary/10 text-primary text-[10px] font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden sm:inline text-xs font-medium text-foreground max-w-[110px] truncate">
                    {displayName}
                  </span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel className="space-y-0.5">
                  <div className="text-sm font-semibold truncate">{displayName}</div>
                  <div className="text-xs font-normal text-muted-foreground">{ROLE_LABELS[role]}</div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/sozlamalar" className="flex items-center gap-2 cursor-pointer">
                    <UserIcon className="h-4 w-4" />
                    Sozlamalar
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={logout}
                  className="text-red-600 focus:text-red-600 cursor-pointer flex items-center gap-2"
                >
                  <LogOut className="h-4 w-4" />
                  Chiqish
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 min-w-0 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Send Announcement Modal (Boss) */}
      <Dialog open={announceOpen} onOpenChange={setAnnounceOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Xodimlarga xabar yuborish</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground bg-muted/60 border border-border rounded-lg px-3 py-2 flex items-start gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5 text-primary" />
            <span>
              Xabar xodimlar oynasida pop-up bo&apos;lib chiqadi va 4 soat davomida aktiv turadi.
            </span>
          </p>
          <form onSubmit={handleSendAnnouncement} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ann-target">Kimga</Label>
              <select
                id="ann-target"
                value={announceTarget}
                onChange={(e) => setAnnounceTarget(e.target.value)}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="all">Barcha xodimlarga</option>
                {members
                  .filter((m) => m.active && m.uid !== user.uid && m.role === 'employee')
                  .map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({ROLE_LABELS[m.role]})
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ann-title">Sarlavha</Label>
              <Input
                id="ann-title"
                value={announceTitle}
                onChange={(e) => setAnnounceTitle(e.target.value)}
                placeholder="Masalan: Bugungi topshiriq"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ann-msg">Xabar matni</Label>
              <Textarea
                id="ann-msg"
                value={announceMessage}
                onChange={(e) => setAnnounceMessage(e.target.value)}
                placeholder="Xodimlar uchun qisqa xabar..."
                rows={4}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAnnounceOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={sendingAnnounce}>
                {sendingAnnounce ? <CatLoader size="xs" /> : 'Yuborish'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Active 4-hour Message Pop-up Modal (Employee) */}
      <Dialog
        open={Boolean(activeEmployeePopup)}
        onOpenChange={(open) => {
          if (!open) dismissActivePopup();
        }}
      >
        <DialogContent className="sm:max-w-md">
          {activeEmployeePopup && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Bell className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <DialogTitle className="text-base">Rahbariyatdan xabar</DialogTitle>
                    <p className="text-[11px] text-muted-foreground">
                      {activeEmployeePopup.senderName || 'Boss'} • {formatDateTimeUz(activeEmployeePopup.createdAt)}
                    </p>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-3 py-1">
                <div className="text-sm font-semibold text-foreground">
                  {activeEmployeePopup.title}
                </div>
                <div className="rounded-lg bg-muted/50 border border-border p-3.5 text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                  {activeEmployeePopup.message}
                </div>
                {nowMs > 0 && (
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300 rounded-md px-2.5 py-1">
                    <Clock className="h-3.5 w-3.5" />
                    <span>
                      Aktiv: {formatRemainingUz(getNotificationExpiryMs(activeEmployeePopup) - nowMs)}
                    </span>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" onClick={dismissActivePopup} className="w-full sm:w-auto">
                  Tushunarli
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
