"use client";

import * as React from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  UserPlus,
  Pencil,
  Power,
  KeyRound,
  Activity,
  Trash2,
  Eye,
  EyeOff,
  ShieldCheck,
  Copy,
  Check,
  RefreshCw,
  Mail,
  Users,
  UserCheck,
  UserX,
  Lock,
} from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { AppShell } from '@/components/pos/AppShell';
import { AccessDenied } from '@/components/pos/AccessDenied';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { auth } from '@/lib/firebase';
import { usePosData } from '@/contexts/PosDataContext';
import { useAlert } from '@/contexts/AlertContext';
import { normalizeUsername, usernameToAuthEmail } from '@/lib/authUtils';
import { ROLE_LABELS, REPORT_STATUS_LABELS, type BusinessMember, type UserRole } from '@/types';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { formatUzs, parseStrictIntUzs } from '@/lib/currencyUtils';
import { getAuditActionLabel } from '@/lib/auditLabels';

type StatusFilter = 'all' | 'active' | 'inactive' | 'password_pending';

interface OneTimeCredentials {
  displayName: string;
  username: string;
  email: string;
  initialPassword: string;
  role: UserRole;
}

function generateStrongPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*';
  const all = upper + lower + digits + symbols;
  const pick = (pool: string): string => {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return pool[arr[0] % pool.length];
  };
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) {
    chars.push(pick(all));
  }
  const shuffleBuf = new Uint32Array(chars.length);
  crypto.getRandomValues(shuffleBuf);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = shuffleBuf[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function isRealEmail(email?: string): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return clean.includes('@') && !clean.endsWith('@artprint.local');
}

export default function UsersPage() {
  const {
    business,
    members,
    transactions,
    auditLogs,
    reports,
    canManageUsers,
    canCreateBossOrAdmin,
    isSuperAdmin,
    writeAuditLog,
    createStaffUser,
    updateStaffMember,
    removeMember,
  } = usePosData();
  const { success, error } = useAlert();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>('all');
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newUsername, setNewUsername] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [newPhone, setNewPhone] = React.useState('');
  const [newRole, setNewRole] = React.useState<UserRole>('employee');
  const [newCanAddTx, setNewCanAddTx] = React.useState(false);
  const [newMaxExpense, setNewMaxExpense] = React.useState('');
  const [newActive, setNewActive] = React.useState(true);
  const [creating, setCreating] = React.useState(false);

  // Transient in-memory one-time receipt shown ONLY right after creating a user
  const [createdCreds, setCreatedCreds] = React.useState<OneTimeCredentials | null>(null);
  const [showCreatedPass, setShowCreatedPass] = React.useState(false);

  // Edit modal state
  const [editing, setEditing] = React.useState<BusinessMember | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editPhone, setEditPhone] = React.useState('');
  const [editRole, setEditRole] = React.useState<UserRole>('employee');
  const [editCanAddTx, setEditCanAddTx] = React.useState(false);
  const [editMaxExpense, setEditMaxExpense] = React.useState('');
  const [editActive, setEditActive] = React.useState(true);
  const [editMustChangePass, setEditMustChangePass] = React.useState(false);
  const [savingEdit, setSavingEdit] = React.useState(false);

  // Full User Detail & Activity modal state
  const [detailTarget, setDetailTarget] = React.useState<BusinessMember | null>(null);
  const [detailTab, setDetailTab] = React.useState<'info' | 'activity'>('info');
  const [sendingResetUid, setSendingResetUid] = React.useState<string | null>(null);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = React.useState<BusinessMember | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const handleCopy = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      success(`${label} nusxa olindi.`, 'Nusxalandi');
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      error("Nusxa olib bo'lmadi. Qo'lda belgilab ko'chiring.", 'Xatolik');
    }
  };

  const stats = React.useMemo(() => {
    let active = 0;
    let inactive = 0;
    let pendingPass = 0;
    for (const m of members) {
      if (m.active) active += 1;
      else inactive += 1;
      if (m.mustChangePassword) pendingPass += 1;
    }
    return {
      total: members.length,
      active,
      inactive,
      pendingPass,
    };
  }, [members]);

  const txStatsByUid = React.useMemo(() => {
    const map = new Map<string, { count: number; income: number; expense: number }>();
    for (const tx of transactions) {
      if (tx.status !== 'confirmed') continue;
      const cur = map.get(tx.createdByUid) ?? { count: 0, income: 0, expense: 0 };
      cur.count += 1;
      if (tx.type === 'income') cur.income += tx.amount;
      else if (tx.type === 'expense') cur.expense += tx.amount;
      map.set(tx.createdByUid, cur);
    }
    return map;
  }, [transactions]);

  const filteredMembers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (statusFilter === 'active' && !m.active) return false;
      if (statusFilter === 'inactive' && m.active) return false;
      if (statusFilter === 'password_pending' && !m.mustChangePassword) return false;
      if (q) {
        const hay = `${m.displayName} ${m.username || ''} ${m.email || ''} ${m.phone || ''} ${m.uid} ${ROLE_LABELS[m.role]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, searchQuery, roleFilter, statusFilter]);

  const closeCreateModal = () => {
    setCreateOpen(false);
    setCreatedCreds(null);
    setShowCreatedPass(false);
    setNewPassword('');
    setShowNewPassword(false);
  };

  const openCreateModal = () => {
    setNewName('');
    setNewUsername('');
    setNewPassword('');
    setShowNewPassword(false);
    setNewPhone('');
    setNewRole('employee');
    setNewCanAddTx(false);
    setNewMaxExpense('');
    setNewActive(true);
    setCreatedCreds(null);
    setShowCreatedPass(false);
    setCreateOpen(true);
  };

  const handleGeneratePassword = () => {
    const generated = generateStrongPassword(12);
    setNewPassword(generated);
    setShowNewPassword(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const roleToAssign: UserRole = canCreateBossOrAdmin ? newRole : 'employee';
    const cleanUser = normalizeUsername(newUsername);
    const initialPass = newPassword;
    const cleanDisplayName = newName.trim();

    const parsedLimit = newMaxExpense.trim()
      ? parseStrictIntUzs(newMaxExpense, { nonNegative: true })
      : ({ ok: true, value: 0 } as const);
    if (!parsedLimit.ok) {
      error(`Chiqim limiti: ${parsedLimit.error}`, 'Xatolik');
      return;
    }

    setCreating(true);
    const ok = await createStaffUser({
      displayName: cleanDisplayName,
      username: cleanUser,
      initialPassword: initialPass,
      phone: newPhone,
      role: roleToAssign,
      canAddTransactions: newCanAddTx,
      maxExpenseAmount: parsedLimit.value,
      active: newActive,
    });
    setCreating(false);
    if (ok) {
      setCreatedCreds({
        displayName: cleanDisplayName,
        username: cleanUser,
        email: usernameToAuthEmail(cleanUser),
        initialPassword: initialPass,
        role: roleToAssign,
      });
      setShowCreatedPass(false);
      setNewPassword('');
    }
  };

  const openEditModal = (m: BusinessMember) => {
    setEditing(m);
    setEditName(m.displayName);
    setEditPhone(m.phone || '');
    setEditRole(m.role);
    setEditCanAddTx(Boolean(m.canAddTransactions));
    setEditMaxExpense(m.maxExpenseAmount > 0 ? String(m.maxExpenseAmount) : '');
    setEditActive(m.active);
    setEditMustChangePass(Boolean(m.mustChangePassword));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const parsedEditLimit = editMaxExpense.trim()
      ? parseStrictIntUzs(editMaxExpense, { nonNegative: true })
      : ({ ok: true, value: 0 } as const);
    if (!parsedEditLimit.ok) {
      error(`Chiqim limiti: ${parsedEditLimit.error}`, 'Xatolik');
      return;
    }
    const isPrimaryOwner = editing.uid === business?.ownerId;
    setSavingEdit(true);
    const ok = await updateStaffMember(editing.id, {
      displayName: editName,
      phone: editPhone,
      role: isSuperAdmin ? editRole : editing.role,
      canAddTransactions: editCanAddTx,
      maxExpenseAmount: parsedEditLimit.value,
      active: isPrimaryOwner ? true : editActive,
      mustChangePassword: isPrimaryOwner ? Boolean(editing.mustChangePassword) : editMustChangePass,
    });
    setSavingEdit(false);
    if (ok) setEditing(null);
  };

  const handleToggleActive = async (m: BusinessMember) => {
    await updateStaffMember(m.id, { active: !m.active });
  };

  const handleRequirePasswordChange = async (m: BusinessMember) => {
    await updateStaffMember(m.id, { mustChangePassword: true });
  };

  const handleSendPasswordReset = async (m: BusinessMember) => {
    if (!isRealEmail(m.email)) {
      error("Ichki (@artprint.local) login hisoblariga email orqali tiklash havolasi yuborilmaydi.", 'Imkonsiz');
      return;
    }
    setSendingResetUid(m.uid);
    try {
      await sendPasswordResetEmail(auth, m.email.trim());
      await writeAuditLog('password_reset_sent', 'user', m.uid, {
        username: m.username || null,
      });
      success(`Parol tiklash havolasi ${m.email} manziliga yuborildi.`, 'Yuborildi');
    } catch (err) {
      const message = err instanceof Error ? err.message : "Parol tiklash havolasini yuborib bo'lmadi.";
      error(message, 'Xatolik');
    } finally {
      setSendingResetUid(null);
    }
  };

  const openDetailModal = (m: BusinessMember, tab: 'info' | 'activity' = 'info') => {
    setDetailTarget(m);
    setDetailTab(tab);
  };

  const detailLogs = React.useMemo(() => {
    if (!detailTarget) return [];
    return auditLogs.filter(
      (l) => l.actorUid === detailTarget.uid || l.targetId === detailTarget.uid
    );
  }, [detailTarget, auditLogs]);

  const detailReports = React.useMemo(() => {
    if (!detailTarget) return [];
    return reports.filter((r) => r.employeeUid === detailTarget.uid);
  }, [detailTarget, reports]);

  const detailTxStats = detailTarget
    ? txStatsByUid.get(detailTarget.uid) ?? { count: 0, income: 0, expense: 0 }
    : { count: 0, income: 0, expense: 0 };

  const liveDetailTarget = React.useMemo(() => {
    if (!detailTarget) return null;
    return members.find((m) => m.id === detailTarget.id) || detailTarget;
  }, [detailTarget, members]);

  if (!canManageUsers) {
    return (
      <AppShell title="Foydalanuvchilar">
        <AccessDenied message="Foydalanuvchilarni boshqarish bo'limi faqat Boss va Super Admin uchun mavjud." />
      </AppShell>
    );
  }

  const normalizedNewEmail = newUsername.trim() ? usernameToAuthEmail(newUsername) : '';

  return (
    <AppShell
      title="Foydalanuvchilar"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Ism, login, email, telefon yoki UID..."
      headerActions={
        <Button size="sm" onClick={openCreateModal} className="h-9 gap-1.5">
          <UserPlus className="h-4 w-4" />
          <span className="hidden sm:inline">Foydalanuvchi qo&apos;shish</span>
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Security Policy Banner */}
        <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-blue-950 dark:text-blue-100">
          <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
          <div className="space-y-1">
            <div>
              <strong>Parol xavfsizligi:</strong> Mavjud parollar Firebase Authentication tomonidan
              shifrlanib (hash) saqlanadi — ularni hech kim, jumladan administrator ham ko&apos;ra olmaydi va
              bazada ochiq holda saqlanmaydi.
            </div>
            <div className="text-blue-900/80 dark:text-blue-200/80">
              Admin panelda har bir foydalanuvchining <strong>logini, emaili, lavozimi, ruxsatlari,
              holati va faoliyati</strong> to&apos;liq ko&apos;rinadi. Yangi xodim yaratilganda bir martalik
              login va parol nusxalash oynasi chiqadi; mavjud xodimlar uchun esa{' '}
              <strong>&quot;Parol almashtirishni talab qilish&quot;</strong> yoki haqiqiy email bo&apos;lsa{' '}
              <strong>tiklash havolasi</strong> yuborish mumkin.
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-card border border-border rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-muted-foreground">Jami foydalanuvchi</div>
              <div className="text-xl font-bold tabular-nums text-foreground mt-0.5">{stats.total}</div>
            </div>
            <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-muted-foreground">Faol hisoblar</div>
              <div className="text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                {stats.active}
              </div>
            </div>
            <div className="h-9 w-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-muted-foreground">Faol emas / Bloklangan</div>
              <div className="text-xl font-bold tabular-nums text-red-600 dark:text-red-400 mt-0.5">
                {stats.inactive}
              </div>
            </div>
            <div className="h-9 w-9 rounded-lg bg-red-50 dark:bg-red-950/40 flex items-center justify-center text-red-600 dark:text-red-400">
              <UserX className="h-4 w-4" />
            </div>
          </div>
          <div className="bg-card border border-border rounded-xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-muted-foreground">Parol kutilmoqda</div>
              <div className="text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
                {stats.pendingPass}
              </div>
            </div>
            <div className="h-9 w-9 rounded-lg bg-amber-50 dark:bg-amber-950/40 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <KeyRound className="h-4 w-4" />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
              {(['all', 'super_admin', 'boss', 'employee'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    roleFilter === r
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {r === 'all' ? 'Barchasi' : ROLE_LABELS[r]}
                </button>
              ))}
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Holat bo'yicha filtr"
              className="h-9 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground"
            >
              <option value="all">Barcha holatlar</option>
              <option value="active">Faol</option>
              <option value="inactive">Faol emas</option>
              <option value="password_pending">Parol almashtirish kutilmoqda</option>
            </select>
          </div>
          <div className="text-xs text-muted-foreground">
            Ko&apos;rsatilmoqda: <strong className="text-foreground">{filteredMembers.length}</strong> / {members.length}
          </div>
        </div>

        {/* Users Table */}
        <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4 whitespace-nowrap">Foydalanuvchi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Login / Email</th>
                  <th className="py-3 px-4 whitespace-nowrap">Lavozim &amp; Ruxsat</th>
                  <th className="py-3 px-4 whitespace-nowrap">Telefon</th>
                  <th className="py-3 px-4 whitespace-nowrap">Holat &amp; Parol</th>
                  <th className="py-3 px-4 whitespace-nowrap">Oxirgi kirish</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-muted-foreground text-sm">
                      Foydalanuvchilar topilmadi.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => {
                    const isPrimaryOwner = m.uid === business?.ownerId;
                    const canManageTarget = isSuperAdmin || m.role === 'employee';
                    const loginText = m.username || m.email || '';
                    const txCount = txStatsByUid.get(m.uid)?.count ?? 0;

                    return (
                      <tr key={m.id} className="hover:bg-muted/30 transition-colors align-top">
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => openDetailModal(m, 'info')}
                            className="text-left group"
                          >
                            <div className="font-semibold text-foreground group-hover:text-primary transition-colors">
                              {m.displayName}
                            </div>
                          </button>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground mt-0.5">
                            {isPrimaryOwner && (
                              <span className="font-medium text-foreground">Asosiy egasi</span>
                            )}
                            <span className="tabular-nums">{txCount} ta amal</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-medium text-foreground">
                              {m.username ? `@${m.username}` : '—'}
                            </span>
                            {loginText && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(m.username || m.email, `login-${m.id}`, 'Login')
                                }
                                className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Loginni nusxalash"
                              >
                                {copiedKey === `login-${m.id}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground truncate max-w-[210px]">
                            {m.email || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md text-xs font-semibold ${
                              m.role === 'super_admin'
                                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                                : m.role === 'boss'
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {ROLE_LABELS[m.role]}
                          </span>
                          <div className="text-[11px] text-muted-foreground mt-1">
                            {m.role === 'super_admin'
                              ? "To'liq boshqaruv"
                              : m.role === 'boss'
                                ? m.maxExpenseAmount > 0
                                  ? `Limit: ${formatUzs(m.maxExpenseAmount)}`
                                  : 'Chiqim limiti: cheksiz'
                                : m.canAddTransactions
                                  ? 'Kirim/Chiqim: ruxsatli'
                                  : 'Faqat hisobot'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                          {m.phone || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium ${
                              m.active
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
                                : 'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                m.active ? 'bg-emerald-600' : 'bg-red-600'
                              }`}
                            />
                            {m.active ? 'Faol' : 'Faol emas'}
                          </span>
                          <div className="text-[11px] mt-1 flex items-center gap-1 text-muted-foreground">
                            <Lock className="h-3 w-3 shrink-0" />
                            {m.mustChangePassword ? (
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                Almashtirish kutilmoqda
                              </span>
                            ) : (
                              <span>Himoyalangan (hash)</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono text-xs text-foreground">
                            {m.lastLoginAt ? formatDateTimeUz(m.lastLoginAt) : 'Hali kirmagan'}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground mt-0.5">
                            Yaratilgan: {m.createdAt ? formatDateTimeUz(m.createdAt) : '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => openDetailModal(m, 'info')}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Batafsil ma'lumotlar"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openDetailModal(m, 'activity')}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Faoliyat tarixi"
                            >
                              <Activity className="h-4 w-4" />
                            </button>
                            {canManageTarget && (
                              <button
                                type="button"
                                onClick={() => openEditModal(m)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                                title="Tahrirlash"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            )}
                            {canManageTarget && !isPrimaryOwner && (
                              <button
                                type="button"
                                onClick={() => handleToggleActive(m)}
                                className={`p-1.5 rounded-md hover:bg-muted ${
                                  m.active ? 'text-amber-600' : 'text-emerald-600'
                                }`}
                                title={m.active ? 'Faolsizlantirish' : 'Faollashtirish'}
                              >
                                <Power className="h-4 w-4" />
                              </button>
                            )}
                            {canManageTarget && !isPrimaryOwner && (
                              <button
                                type="button"
                                onClick={() => handleRequirePasswordChange(m)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-muted"
                                title="Keyingi kirishda parol almashtirishni talab qilish"
                              >
                                <KeyRound className="h-4 w-4" />
                              </button>
                            )}
                            {isSuperAdmin && !isPrimaryOwner && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(m)}
                                className="p-1.5 rounded-md text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40"
                                title="O'chirish"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Create User Modal + One-Time Credentials Receipt */}
      <Dialog open={createOpen} onOpenChange={(o) => !o && closeCreateModal()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {createdCreds
                ? "Foydalanuvchi yaratildi — kirish ma'lumotlari"
                : 'Yangi foydalanuvchi yaratish'}
            </DialogTitle>
          </DialogHeader>

          {createdCreds ? (
            <div className="space-y-4">
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                <strong>Muhim:</strong> Bu parol faqat bir marta ko&apos;rsatiladi va bazada
                saqlanmaydi. Oyna yopilmasdan xodimga nusxalab bering. Birinchi kirishda xodim uni
                majburiy almashtiradi.
              </div>

              <div className="space-y-2.5 border border-border rounded-lg p-3.5 bg-muted/30 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Foydalanuvchi</span>
                  <span className="font-semibold text-foreground">{createdCreds.displayName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Lavozim</span>
                  <span className="font-medium text-foreground">{ROLE_LABELS[createdCreds.role]}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                  <span className="text-xs text-muted-foreground">Login</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-semibold text-foreground">
                      {createdCreds.username}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(createdCreds.username, 'new-login', 'Login')}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                    >
                      {copiedKey === 'new-login' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Auth Email</span>
                  <span className="font-mono text-xs text-muted-foreground">{createdCreds.email}</span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                  <span className="text-xs text-muted-foreground">Boshlang&apos;ich parol</span>
                  <div className="flex items-center gap-1">
                    <span className="font-mono font-semibold text-foreground">
                      {showCreatedPass ? createdCreds.initialPassword : '••••••••••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCreatedPass((v) => !v)}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                      title={showCreatedPass ? 'Yashirish' : "Ko'rsatish"}
                    >
                      {showCreatedPass ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(createdCreds.initialPassword, 'new-pass', 'Parol')}
                      className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                      title="Parolni nusxalash"
                    >
                      {copiedKey === 'new-pass' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() =>
                    handleCopy(
                      `ARTPRINT kirish ma'lumotlari\nIsm: ${createdCreds.displayName}\nLogin: ${createdCreds.username}\nBoshlang'ich parol: ${createdCreds.initialPassword}\n(Birinchi kirishda parolni almashtirasiz)`,
                      'new-all',
                      "Kirish ma'lumotlari"
                    )
                  }
                >
                  {copiedKey === 'new-all' ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  Hammasini nusxalash
                </Button>
                <Button type="button" onClick={closeCreateModal}>
                  Tushunarli, yopish
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="nu-name">Ism familiya</Label>
                <Input
                  id="nu-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Masalan: Jasur Karimov"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="nu-user">Foydalanuvchi nomi (Login)</Label>
                <Input
                  id="nu-user"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="jasur_01"
                  autoCapitalize="none"
                  required
                />
                {normalizedNewEmail && (
                  <p className="text-[11px] font-mono text-muted-foreground">
                    Ichki auth email: {normalizedNewEmail}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="nu-pass">Boshlang&apos;ich parol (kamida 8 belgi)</Label>
                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Parol yaratish
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="nu-pass"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pr-10 font-mono"
                    placeholder="Kamida 8 ta belgi"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-0 top-0 h-10 w-10 flex items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Yaratilgandan so&apos;ng bir martalik nusxalash oynasi ko&apos;rsatiladi. Xodim
                  birinchi kirishda parolini majburiy almashtiradi.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="nu-phone">Telefon</Label>
                  <Input
                    id="nu-phone"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="nu-role">Lavozim</Label>
                  <select
                    id="nu-role"
                    value={canCreateBossOrAdmin ? newRole : 'employee'}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    disabled={!canCreateBossOrAdmin}
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="employee">Xodim</option>
                    {canCreateBossOrAdmin && <option value="boss">Boss</option>}
                    {canCreateBossOrAdmin && <option value="super_admin">Super Admin</option>}
                  </select>
                </div>
              </div>

              {(canCreateBossOrAdmin ? newRole : 'employee') === 'employee' && (
                <label className="flex items-center gap-2 text-xs text-foreground pt-1">
                  <input
                    type="checkbox"
                    checked={newCanAddTx}
                    onChange={(e) => setNewCanAddTx(e.target.checked)}
                    className="rounded border-input"
                  />
                  Kirim va chiqim kiritish ruxsati (faqat o&apos;z kiritganini ko&apos;radi)
                </label>
              )}

              {canCreateBossOrAdmin && newRole === 'boss' && (
                <div className="space-y-1.5">
                  <Label htmlFor="nu-limit">Bir martalik chiqim limiti (UZS, 0 = cheksiz)</Label>
                  <Input
                    id="nu-limit"
                    inputMode="numeric"
                    value={newMaxExpense}
                    onChange={(e) => setNewMaxExpense(e.target.value)}
                    placeholder="0"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={newActive}
                  onChange={(e) => setNewActive(e.target.checked)}
                  className="rounded border-input"
                />
                Hisob darhol faol bo&apos;lsin
              </label>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={closeCreateModal}>
                  Bekor qilish
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? <CatLoader size="xs" /> : 'Yaratish'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Foydalanuvchini tahrirlash</DialogTitle>
          </DialogHeader>
          {editing && (
            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              {/* Read-only Auth Credentials Reference */}
              <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Login:</span>
                  <div className="flex items-center gap-1">
                    <span className="font-mono font-semibold text-foreground">
                      {editing.username ? `@${editing.username}` : '—'}
                    </span>
                    {editing.username && (
                      <button
                        type="button"
                        onClick={() => handleCopy(editing.username || '', 'ed-login', 'Login')}
                        className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                      >
                        {copiedKey === 'ed-login' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Email:</span>
                  <span className="font-mono text-foreground truncate max-w-[230px]">
                    {editing.email || '—'}
                  </span>
                </div>
                <div className="text-[11px] text-muted-foreground pt-1 border-t border-border">
                  Login va auth email Firebase Authentication bilan bog&apos;langanligi uchun alohida
                  o&apos;zgartirilmaydi.
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ed-name">Ism familiya</Label>
                <Input
                  id="ed-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ed-phone">Telefon</Label>
                  <Input
                    id="ed-phone"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ed-role">Lavozim</Label>
                  <select
                    id="ed-role"
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    disabled={!isSuperAdmin || editing.uid === business?.ownerId}
                    className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="employee">Xodim</option>
                    <option value="boss">Boss</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>
              </div>

              {editRole === 'employee' && (
                <label className="flex items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={editCanAddTx}
                    onChange={(e) => setEditCanAddTx(e.target.checked)}
                  />
                  Kirim va chiqim kiritish ruxsati
                </label>
              )}

              {isSuperAdmin && editRole === 'boss' && (
                <div className="space-y-1.5">
                  <Label htmlFor="ed-limit">Bir martalik chiqim limiti (UZS, 0 = cheksiz)</Label>
                  <Input
                    id="ed-limit"
                    inputMode="numeric"
                    value={editMaxExpense}
                    onChange={(e) => setEditMaxExpense(e.target.value)}
                    placeholder="0"
                  />
                  {editMaxExpense && Number(editMaxExpense.replace(/\D/g, '')) > 0 && (
                    <div className="text-[11px] text-muted-foreground font-mono">
                      {formatUzs(Number(editMaxExpense.replace(/\D/g, '')))}
                    </div>
                  )}
                </div>
              )}

              {editing.uid !== business?.ownerId && (
                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={editActive}
                      onChange={(e) => setEditActive(e.target.checked)}
                    />
                    Hisob faol
                  </label>
                  <label className="flex items-center gap-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={editMustChangePass}
                      onChange={(e) => setEditMustChangePass(e.target.checked)}
                    />
                    Keyingi kirishda parol almashtirishni talab qilish
                  </label>
                </div>
              )}

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                  Bekor qilish
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  {savingEdit ? <CatLoader size="xs" /> : 'Saqlash'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Full User Detail & Activity Modal */}
      <Dialog open={Boolean(liveDetailTarget)} onOpenChange={(o) => !o && setDetailTarget(null)}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{liveDetailTarget?.displayName}</DialogTitle>
          </DialogHeader>

          {liveDetailTarget && (() => {
            const isPrimaryOwner = liveDetailTarget.uid === business?.ownerId;
            const canManageTarget = isSuperAdmin || liveDetailTarget.role === 'employee';
            const realEmail = isRealEmail(liveDetailTarget.email);

            return (
              <div className="space-y-4 text-sm">
                {/* Tabs */}
                <div className="flex items-center gap-1 p-1 bg-muted rounded-lg">
                  <button
                    type="button"
                    onClick={() => setDetailTab('info')}
                    className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-colors ${
                      detailTab === 'info'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    To&apos;liq ma&apos;lumotlar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('activity')}
                    className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-colors ${
                      detailTab === 'activity'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Faoliyat tarixi ({detailReports.length + (isSuperAdmin ? detailLogs.length : 0)})
                  </button>
                </div>

                {detailTab === 'info' ? (
                  <div className="space-y-4">
                    {/* Quick Stats */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-center">
                        <div className="text-[11px] text-muted-foreground">Tranzaksiyalar</div>
                        <div className="text-base font-bold tabular-nums text-foreground">
                          {detailTxStats.count}
                        </div>
                      </div>
                      <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-center">
                        <div className="text-[11px] text-muted-foreground">Kiritgan kirim</div>
                        <div className="text-xs font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
                          {formatUzs(detailTxStats.income)}
                        </div>
                      </div>
                      <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-center">
                        <div className="text-[11px] text-muted-foreground">Kiritgan chiqim</div>
                        <div className="text-xs font-bold tabular-nums text-red-600 dark:text-red-400 mt-1">
                          {formatUzs(detailTxStats.expense)}
                        </div>
                      </div>
                    </div>

                    {/* Account Fields */}
                    <div className="border border-border rounded-lg divide-y divide-border text-xs">
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Login (username)</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-foreground">
                            {liveDetailTarget.username ? `@${liveDetailTarget.username}` : '—'}
                          </span>
                          {liveDetailTarget.username && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(liveDetailTarget.username || '', 'det-login', 'Login')
                              }
                              className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
                            >
                              {copiedKey === 'det-login' ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Auth Email</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-foreground truncate">
                            {liveDetailTarget.email || '—'}
                          </span>
                          {liveDetailTarget.email && (
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(liveDetailTarget.email, 'det-email', 'Email')
                              }
                              className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground shrink-0"
                            >
                              {copiedKey === 'det-email' ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Foydalanuvchi UID</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[11px] text-muted-foreground truncate max-w-[200px]">
                            {liveDetailTarget.uid}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(liveDetailTarget.uid, 'det-uid', 'UID')}
                            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground shrink-0"
                          >
                            {copiedKey === 'det-uid' ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Parol holati</span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                          <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                          {liveDetailTarget.mustChangePassword
                            ? 'Keyingi kirishda almashtiriladi'
                            : 'Shifrlangan (hash, ko‘rsatilmaydi)'}
                        </span>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Lavozim</span>
                        <span className="font-semibold text-foreground">
                          {ROLE_LABELS[liveDetailTarget.role]}
                          {isPrimaryOwner ? ' (Asosiy egasi)' : ''}
                        </span>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Telefon</span>
                        <span className="font-mono text-foreground">{liveDetailTarget.phone || '—'}</span>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Holat</span>
                        <span
                          className={`font-semibold ${
                            liveDetailTarget.active
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {liveDetailTarget.active ? 'Faol' : 'Faol emas (bloklangan)'}
                        </span>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Kirim/chiqim kiritish</span>
                        <span className="text-foreground font-medium">
                          {liveDetailTarget.role === 'employee'
                            ? liveDetailTarget.canAddTransactions
                              ? 'Ruxsat berilgan'
                              : "Ruxsat yo'q"
                            : 'Ruxsat berilgan'}
                        </span>
                      </div>
                      {liveDetailTarget.role === 'boss' && (
                        <div className="p-3 flex items-center justify-between gap-2">
                          <span className="text-muted-foreground">Bir martalik chiqim limiti</span>
                          <span className="font-mono text-foreground font-medium">
                            {liveDetailTarget.maxExpenseAmount > 0
                              ? formatUzs(liveDetailTarget.maxExpenseAmount)
                              : 'Cheksiz'}
                          </span>
                        </div>
                      )}
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Yaratilgan sana</span>
                        <span className="font-mono text-foreground">
                          {liveDetailTarget.createdAt
                            ? formatDateTimeUz(liveDetailTarget.createdAt)
                            : '—'}
                        </span>
                      </div>
                      <div className="p-3 flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Oxirgi kirish</span>
                        <span className="font-mono text-foreground">
                          {liveDetailTarget.lastLoginAt
                            ? formatDateTimeUz(liveDetailTarget.lastLoginAt)
                            : 'Hali kirmagan'}
                        </span>
                      </div>
                    </div>

                    {/* Password & Account Actions */}
                    {canManageTarget && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          Parol va hisob boshqaruvi
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={() => {
                              setDetailTarget(null);
                              openEditModal(liveDetailTarget);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Tahrirlash
                          </Button>
                          {!isPrimaryOwner && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              onClick={() => handleRequirePasswordChange(liveDetailTarget)}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              Parol almashtirishni talab qilish
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            disabled={!realEmail || sendingResetUid === liveDetailTarget.uid}
                            onClick={() => handleSendPasswordReset(liveDetailTarget)}
                            title={
                              realEmail
                                ? `Parol tiklash havolasini ${liveDetailTarget.email} ga yuborish`
                                : "Ichki (@artprint.local) login hisoblariga email yuborib bo'lmaydi"
                            }
                          >
                            {sendingResetUid === liveDetailTarget.uid ? (
                              <CatLoader size="xs" />
                            ) : (
                              <Mail className="h-3.5 w-3.5" />
                            )}
                            Tiklash emaili yuborish
                          </Button>
                        </div>
                        {!realEmail && (
                          <p className="text-[11px] text-muted-foreground">
                            Bu hisob ichki login (<code className="font-mono">@artprint.local</code>)
                            orqali yaratilganligi uchun emailga parol tiklash havolasi yuborilmaydi.
                            Xodim parolini o&apos;zgartirishi uchun &quot;Parol almashtirishni talab
                            qilish&quot; tugmasidan foydalaning.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                        Kunlik hisobotlar ({detailReports.length})
                      </h3>
                      {detailReports.length === 0 ? (
                        <div className="text-xs text-muted-foreground py-3 border border-border rounded-lg text-center">
                          Hisobotlar mavjud emas.
                        </div>
                      ) : (
                        <div className="divide-y divide-border border border-border rounded-lg">
                          {detailReports.slice(0, 10).map((r) => (
                            <div key={r.id} className="p-3 flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-medium text-xs text-foreground">{r.date}</div>
                                <div className="text-xs text-muted-foreground truncate">
                                  {r.completedWork}
                                </div>
                              </div>
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-muted shrink-0">
                                {REPORT_STATUS_LABELS[r.status]}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {isSuperAdmin && (
                      <div>
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                          Audit yozuvlari ({detailLogs.length})
                        </h3>
                        {detailLogs.length === 0 ? (
                          <div className="text-xs text-muted-foreground py-3 border border-border rounded-lg text-center">
                            Audit yozuvlari yo&apos;q.
                          </div>
                        ) : (
                          <div className="divide-y divide-border border border-border rounded-lg">
                            {detailLogs.slice(0, 20).map((l) => (
                              <div
                                key={l.id}
                                className="p-2.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-medium text-foreground">
                                  {getAuditActionLabel(l.action)}
                                </span>
                                <span className="text-muted-foreground font-mono">
                                  {formatDateTimeUz(l.createdAt)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Delete Member Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Foydalanuvchini o&apos;chirish</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">{deleteTarget?.displayName}</strong>{' '}
            ({deleteTarget?.username ? `@${deleteTarget.username}` : ROLE_LABELS[deleteTarget?.role || 'employee']})
            tizimdan o&apos;chirilsinmi? Uning hisobi faolsizlantiriladi va logini bo&apos;shatiladi.
          </p>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" disabled={deleting} onClick={() => setDeleteTarget(null)}>
              Bekor qilish
            </Button>
            <Button
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
              onClick={async () => {
                if (!deleteTarget) return;
                setDeleting(true);
                try {
                  const ok = await removeMember(deleteTarget.id);
                  if (ok) setDeleteTarget(null);
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting && <CatLoader size="xs" />}
              O&apos;chirish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
