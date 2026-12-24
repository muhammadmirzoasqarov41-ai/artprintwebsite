'use client';

import type { FormEvent } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, ShieldCheck } from 'lucide-react';
import { StatusText, statusToTone } from '@/components/saas/StatusText';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ACCOUNT_STATUS_LABELS, formatUzs } from '@/lib/frontend/format';
import { mockBusinessService } from '@/lib/frontend/mockServices';
import type { PreviewUser } from '@/lib/frontend/types';
import { BUSINESS_ROLE_LABELS, type BusinessRole } from '@/lib/saas/roles';

export default function BusinessUsersPage() {
  const [members, setMembers] = useState<PreviewUser[]>([]);
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<BusinessRole>('business_employee');
  const [canAddTx, setCanAddTx] = useState(true);
  const [maxExpense, setMaxExpense] = useState('500000');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void mockBusinessService.listMembers().then(setMembers);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
    );
  }, [members, query]);

  const handleToggleStatus = async (member: PreviewUser) => {
    const next = member.status === 'active' ? 'suspended' : 'active';
    const res = await mockBusinessService.updateMember(member.id, { status: next });
    setMembers((prev) => prev.map((m) => (m.id === member.id ? res.data : m)));
    setFeedback(res.messageUz);
  };

  const handleToggleTx = async (member: PreviewUser) => {
    const res = await mockBusinessService.updateMember(member.id, {
      canAddTransactions: !member.canAddTransactions,
    });
    setMembers((prev) => prev.map((m) => (m.id === member.id ? res.data : m)));
    setFeedback(res.messageUz);
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (displayName.trim().length < 2 || username.trim().length < 3) {
      setFormError('Ism-familiya (kamida 2 belgi) va login (kamida 3 belgi) kiriting.');
      return;
    }

    setSaving(true);
    try {
      const res = await mockBusinessService.addMember({
        displayName,
        username,
        email: email.trim() || `${username.trim()}@artprint.example`,
        phone: phone.trim() || '+998 90 000 00 00',
        businessRole: role,
        canAddTransactions: canAddTx,
        maxExpenseAmount: Number(maxExpense) || 0,
      });
      setMembers((prev) => [res.data, ...prev]);
      setFeedback(res.messageUz);
      setDisplayName('');
      setUsername('');
      setEmail('');
      setPhone('');
      setDialogOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Xodimlar va ruxsatlar
          </h1>
          <p className="text-sm text-muted-foreground">
            Biznes jamoasi rollari, tranzaksiya ruxsati va xarajat limiti preview.
          </p>
        </div>
        <Button type="button" onClick={() => setDialogOpen(true)}>
          <Plus className="mr-1.5 h-4 w-4" />
          Xodim qo‘shish (namuna)
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <span>
          Yangi xodim uchun parol bu yerda kiritilmaydi va ko‘rsatilmaydi. Backend ulanganida
          xavfsiz taklif / parol o‘rnatish havolasi ishlaydi.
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

      <div className="relative w-full sm:max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Xodim ismi yoki login..."
          className="pl-9"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Xodim</th>
              <th className="px-5 py-3">Rol</th>
              <th className="px-5 py-3">Kassa ruxsati / Limit</th>
              <th className="px-5 py-3">Holat</th>
              <th className="px-5 py-3 text-right">Amal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((m) => (
              <tr key={m.id} className="hover:bg-muted/20 transition-colors">
                <td className="px-5 py-3.5">
                  <div className="font-medium text-foreground">{m.displayName}</div>
                  <div className="font-mono text-xs text-muted-foreground">
                    @{m.username} · {m.phone}
                  </div>
                </td>
                <td className="px-5 py-3.5 text-foreground">
                  {m.businessRole ? BUSINESS_ROLE_LABELS[m.businessRole] : '—'}
                </td>
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2 text-xs">
                    <Switch
                      checked={m.canAddTransactions}
                      disabled={m.businessRole === 'business_owner'}
                      onCheckedChange={() => void handleToggleTx(m)}
                      aria-label={`${m.displayName} tranzaksiya ruxsati`}
                    />
                    <span className="text-muted-foreground">
                      {m.canAddTransactions ? 'Kiritish mumkin' : 'Faqat ko‘rish'}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">
                    Limit: {m.maxExpenseAmount > 0 ? formatUzs(m.maxExpenseAmount) : 'Cheklangan (0)'}
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <StatusText
                    label={ACCOUNT_STATUS_LABELS[m.status]}
                    tone={statusToTone(m.status)}
                  />
                </td>
                <td className="px-5 py-3.5 text-right">
                  {m.businessRole !== 'business_owner' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={m.status === 'active' ? 'outline' : 'default'}
                      onClick={() => void handleToggleStatus(m)}
                    >
                      {m.status === 'active' ? 'To‘xtatish' : 'Faollashtirish'}
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">Asosiy egasi</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Yangi xodim qo‘shish (namuna)</DialogTitle>
            <DialogDescription>
              Haqiqiy akkaunt yaratilmaydi — faqat ro‘yxat ko‘rinishiga qo‘shiladi.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddMember} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="m-name">Ism va familiya *</Label>
              <Input
                id="m-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Masalan: Akmal Qosimov"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-user">Login *</Label>
                <Input
                  id="m-user"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="akmal_op"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-role">Rol</Label>
                <select
                  id="m-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as BusinessRole)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                >
                  <option value="business_employee">Xodim</option>
                  <option value="business_admin">Biznes admin</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-phone">Telefon</Label>
                <Input
                  id="m-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+998 90 ..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-limit">Xarajat limiti (so&apos;m)</Label>
                <Input
                  id="m-limit"
                  type="number"
                  min={0}
                  step={10000}
                  value={maxExpense}
                  onChange={(e) => setMaxExpense(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-email">Email</Label>
              <Input
                id="m-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="xodim@biznes.uz"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3.5 py-2.5">
              <span className="text-xs font-medium text-foreground">
                Kirim / chiqim kiritish ruxsati
              </span>
              <Switch checked={canAddTx} onCheckedChange={setCanAddTx} />
            </div>
            {formError ? (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{formError}</p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={saving}>
                Qo‘shish (namuna)
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
