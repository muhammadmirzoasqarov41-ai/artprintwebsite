"use client";

import * as React from 'react';
import {
  UserPlus,
  Pencil,
  Power,
  KeyRound,
  Activity,
  Trash2,
  Eye,
  EyeOff,
  ShieldAlert,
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
import { usePosData } from '@/contexts/PosDataContext';
import { ROLE_LABELS, REPORT_STATUS_LABELS, type BusinessMember, type UserRole } from '@/types';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { formatUzs } from '@/lib/currencyUtils';
import { getAuditActionLabel } from '@/lib/auditLabels';

export default function UsersPage() {
  const {
    business,
    members,
    auditLogs,
    reports,
    canManageUsers,
    canCreateBossOrAdmin,
    isSuperAdmin,
    createStaffUser,
    updateStaffMember,
    removeMember,
  } = usePosData();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<'all' | UserRole>('all');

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

  // Edit modal state
  const [editing, setEditing] = React.useState<BusinessMember | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editPhone, setEditPhone] = React.useState('');
  const [editRole, setEditRole] = React.useState<UserRole>('employee');
  const [editCanAddTx, setEditCanAddTx] = React.useState(false);
  const [editMaxExpense, setEditMaxExpense] = React.useState('');
  const [editActive, setEditActive] = React.useState(true);
  const [savingEdit, setSavingEdit] = React.useState(false);

  // Activity modal state
  const [activityTarget, setActivityTarget] = React.useState<BusinessMember | null>(null);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = React.useState<BusinessMember | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const filteredMembers = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (q) {
        const hay = `${m.displayName} ${m.username || ''} ${m.phone || ''} ${ROLE_LABELS[m.role]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, searchQuery, roleFilter]);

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
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    const ok = await createStaffUser({
      displayName: newName,
      username: newUsername,
      initialPassword: newPassword,
      phone: newPhone,
      role: canCreateBossOrAdmin ? newRole : 'employee',
      canAddTransactions: newCanAddTx,
      maxExpenseAmount: Number(newMaxExpense.replace(/\D/g, '')) || 0,
      active: newActive,
    });
    setCreating(false);
    if (ok) {
      setCreateOpen(false);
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
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    const ok = await updateStaffMember(editing.id, {
      displayName: editName,
      phone: editPhone,
      role: isSuperAdmin ? editRole : editing.role,
      canAddTransactions: editCanAddTx,
      maxExpenseAmount: Number(editMaxExpense.replace(/\D/g, '')) || 0,
      active: editActive,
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

  const activityLogs = React.useMemo(() => {
    if (!activityTarget) return [];
    return auditLogs.filter(
      (l) => l.actorUid === activityTarget.uid || l.targetId === activityTarget.uid
    );
  }, [activityTarget, auditLogs]);

  const activityReports = React.useMemo(() => {
    if (!activityTarget) return [];
    return reports.filter((r) => r.employeeUid === activityTarget.uid);
  }, [activityTarget, reports]);

  if (!canManageUsers) {
    return (
      <AppShell title="Foydalanuvchilar">
        <AccessDenied message="Foydalanuvchilarni boshqarish bo'limi faqat Boss va Super Admin uchun mavjud." />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Foydalanuvchilar"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Ism, login yoki telefon..."
      headerActions={
        <Button size="sm" onClick={openCreateModal} className="h-9 gap-1.5">
          <UserPlus className="h-4 w-4" />
          <span className="hidden sm:inline">Foydalanuvchi qo&apos;shish</span>
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Starter Tier Notice */}
        <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
          <div>
            <strong>Xavfsizlik eslatmasi:</strong> Parollar hech qachon ma&apos;lumotlar bazasida saqlanmaydi va
            ko&apos;rsatilmaydi. Yangi yaratilgan xodim birinchi kirishda boshlang&apos;ich parolini majburiy
            almashtiradi. Google-hosted Starter Tier loyihasida boshqa xodim parolini majburan tiklash uchun
            Standart Firebase migratsiyasi talab qilinadi (hozircha &quot;Parol almashtirishni talab qilish&quot;
            belgisi qo&apos;yiladi).
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2">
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
          <div className="text-xs text-muted-foreground">
            Jami: <strong className="text-foreground">{filteredMembers.length}</strong> ta foydalanuvchi
          </div>
        </div>

        {/* Users Table */}
        <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4 whitespace-nowrap">Ism familiya</th>
                  <th className="py-3 px-4 whitespace-nowrap">Foydalanuvchi nomi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Lavozim</th>
                  <th className="py-3 px-4 whitespace-nowrap">Telefon</th>
                  <th className="py-3 px-4 whitespace-nowrap">Holat</th>
                  <th className="py-3 px-4 whitespace-nowrap">Yaratilgan sana</th>
                  <th className="py-3 px-4 whitespace-nowrap">Oxirgi kirish</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-muted-foreground text-sm">
                      Foydalanuvchilar topilmadi.
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((m) => {
                    const isPrimaryOwner = m.uid === business?.ownerId;
                    const canManageTarget = isSuperAdmin || m.role === 'employee';
                    return (
                      <tr key={m.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground">{m.displayName}</div>
                          {m.mustChangePassword && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                              Parol almashtirish kutilmoqda
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                          {m.username || '—'}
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
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                          {m.createdAt ? formatDateTimeUz(m.createdAt) : '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                          {m.lastLoginAt ? formatDateTimeUz(m.lastLoginAt) : 'Hali kirmagan'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => setActivityTarget(m)}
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

      {/* Create User Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Yangi foydalanuvchi yaratish</DialogTitle>
          </DialogHeader>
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nu-pass">Boshlang&apos;ich parol (kamida 8 belgi)</Label>
              <div className="relative">
                <Input
                  id="nu-pass"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-10"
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
                Xodim birinchi kirishda ushbu parolni majburiy almashtiradi.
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
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? <CatLoader size="xs" /> : 'Yaratish'}
              </Button>
            </DialogFooter>
          </form>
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
                <label className="flex items-center gap-2 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={editActive}
                    onChange={(e) => setEditActive(e.target.checked)}
                  />
                  Hisob faol
                </label>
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

      {/* Activity History Modal */}
      <Dialog open={Boolean(activityTarget)} onOpenChange={(o) => !o && setActivityTarget(null)}>
        <DialogContent className="sm:max-w-lg max-h-[82vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{activityTarget?.displayName} — Faoliyat tarixi</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                Kunlik hisobotlar ({activityReports.length})
              </h3>
              {activityReports.length === 0 ? (
                <div className="text-xs text-muted-foreground py-3 border border-border rounded-lg text-center">
                  Hisobotlar mavjud emas.
                </div>
              ) : (
                <div className="divide-y divide-border border border-border rounded-lg">
                  {activityReports.slice(0, 10).map((r) => (
                    <div key={r.id} className="p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium text-xs text-foreground">{r.date}</div>
                        <div className="text-xs text-muted-foreground truncate">{r.completedWork}</div>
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
                  Audit yozuvlari ({activityLogs.length})
                </h3>
                {activityLogs.length === 0 ? (
                  <div className="text-xs text-muted-foreground py-3 border border-border rounded-lg text-center">
                    Audit yozuvlari yo&apos;q.
                  </div>
                ) : (
                  <div className="divide-y divide-border border border-border rounded-lg">
                    {activityLogs.slice(0, 20).map((l) => (
                      <div key={l.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-foreground">{getAuditActionLabel(l.action)}</span>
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
