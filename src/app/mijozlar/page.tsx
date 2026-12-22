"use client";

import * as React from 'react';
import { Plus, Pencil, Trash2, Printer, Phone, FileText } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { AppShell } from '@/components/pos/AppShell';
import { AccessDenied } from '@/components/pos/AccessDenied';
import { ReceiptPrintModal } from '@/components/pos/ReceiptPrintModal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { usePosData } from '@/contexts/PosDataContext';
import { PAYMENT_METHOD_LABELS, type Customer, type PosTransaction } from '@/types';
import { formatUzs, toIntUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz } from '@/lib/dateUtils';

export default function CustomersPage() {
  const {
    customers,
    transactions,
    addCustomer,
    updateCustomer,
    deleteCustomer,
    canManageCustomers,
    canViewCustomers,
    isSuperAdmin,
  } = usePosData();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Customer | null>(null);
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [note, setNote] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const [selectedCustomer, setSelectedCustomer] = React.useState<Customer | null>(null);
  const [receiptTx, setReceiptTx] = React.useState<PosTransaction | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Customer | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const statsMap = React.useMemo(() => {
    const map = new Map<string, { total: number; count: number; items: PosTransaction[] }>();
    for (const tx of transactions) {
      if (tx.status === 'cancelled' || tx.type !== 'income' || !tx.customerId) continue;
      const cur = map.get(tx.customerId) || { total: 0, count: 0, items: [] };
      cur.total += toIntUzs(tx.amount);
      cur.count += 1;
      cur.items.push(tx);
      map.set(tx.customerId, cur);
    }
    return map;
  }, [transactions]);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      `${c.name} ${c.phone || ''} ${c.note || ''}`.toLowerCase().includes(q)
    );
  }, [customers, searchQuery]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone || '');
    setNote(c.note || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      if (editing) {
        const ok = await updateCustomer(editing.id, { name, phone, note });
        if (ok) setModalOpen(false);
      } else {
        const created = await addCustomer({ name, phone, note });
        if (created) setModalOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeCustomerHistory = selectedCustomer
    ? transactions.filter((t) => t.customerId === selectedCustomer.id)
    : [];

  if (!canViewCustomers) {
    return (
      <AppShell title="Mijozlar">
        <AccessDenied message="Mijozlar bazasini faqat Boss va Super Admin ko'rishi mumkin." />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Mijozlar"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Mijoz nomi yoki telefon..."
      headerActions={
        canManageCustomers ? (
          <Button size="sm" onClick={openAdd} className="h-9 gap-1.5 bg-primary text-primary-foreground">
            <Plus className="h-4 w-4" />
            Mijoz qo&apos;shish
          </Button>
        ) : undefined
      }
    >
      <div className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">Mijozlar bazasi</h2>
            <p className="text-xs text-muted-foreground">Jami {filtered.length} ta mijoz</p>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="py-14 px-5 text-center space-y-3">
            <p className="text-sm text-muted-foreground">Hozircha mijozlar qo&apos;shilmagan.</p>
            {canManageCustomers && (
              <Button size="sm" onClick={openAdd} className="gap-1.5">
                <Plus className="h-4 w-4" />
                Birinchi mijozni qo&apos;shish
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Ism yoki kompaniya nomi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Telefon raqami</th>
                  <th className="py-3 px-4">Izoh</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">To&apos;lovlar soni</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Jami to&apos;lovlar</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((c) => {
                  const st = statsMap.get(c.id) || { total: 0, count: 0, items: [] };
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCustomer(c)}
                      className="hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-foreground">{c.name}</td>
                      <td className="py-3 px-4 text-xs font-mono text-muted-foreground whitespace-nowrap">
                        {c.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground max-w-[220px] truncate">
                        {c.note || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-muted-foreground">
                        {st.count}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-600 whitespace-nowrap">
                        {formatUzs(st.total)}
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-0.5">
                          {canManageCustomers && (
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Tahrirlash"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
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
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Customer Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[440px] bg-card border-border rounded-xl">
          <DialogHeader>
            <DialogTitle>{editing ? 'Mijozni tahrirlash' : "Yangi mijoz qo'shish"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="cust-name">Ism yoki kompaniya nomi</Label>
              <Input
                id="cust-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Masalan: Sardor / Mega Stroy MCHJ"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-phone">Telefon raqami</Label>
              <Input
                id="cust-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+998 90 123 45 67"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cust-note">Izoh</Label>
              <Textarea
                id="cust-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Qo'shimcha ma'lumot..."
                rows={2}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={submitting} className="bg-primary text-primary-foreground gap-1.5">
                {submitting && <CatLoader size="xs" />}
                {submitting ? 'Saqlanmoqda...' : 'Saqlash'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Transaction History Modal */}
      <Dialog open={Boolean(selectedCustomer)} onOpenChange={(o) => !o && setSelectedCustomer(null)}>
        <DialogContent className="sm:max-w-[640px] p-0 overflow-hidden bg-card border-border rounded-xl">
          <div className="px-6 py-4 pr-10 border-b border-border">
            <div>
              <DialogTitle className="text-base font-bold text-foreground">
                {selectedCustomer?.name}
              </DialogTitle>
              <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
                {selectedCustomer?.phone && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="h-3 w-3" />
                    {selectedCustomer.phone}
                  </span>
                )}
                {selectedCustomer?.note && (
                  <span className="inline-flex items-center gap-1">
                    <FileText className="h-3 w-3" />
                    {selectedCustomer.note}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="p-5 max-h-[65vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between px-4 py-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
              <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                Jami tasdiqlangan to&apos;lovlar
              </span>
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                {formatUzs(selectedCustomer ? statsMap.get(selectedCustomer.id)?.total ?? 0 : 0)}
              </span>
            </div>

            {activeCustomerHistory.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Bu mijoz bo&apos;yicha tranzaksiyalar hali mavjud emas.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg overflow-hidden">
                {activeCustomerHistory.map((tx) => (
                  <div
                    key={tx.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 text-sm ${
                      tx.status === 'cancelled' ? 'opacity-55' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate">
                        {tx.description || tx.category}
                      </div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {tx.txNumber} · {formatDateTimeUz(tx.date)} · {PAYMENT_METHOD_LABELS[tx.paymentMethod]}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          tx.status === 'cancelled' ? 'line-through text-muted-foreground' : 'text-emerald-600'
                        }`}
                      >
                        {formatUzs(tx.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReceiptTx(tx)}
                        className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        title="Chek"
                      >
                        <Printer className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ReceiptPrintModal
        open={Boolean(receiptTx)}
        onOpenChange={(o) => !o && setReceiptTx(null)}
        transaction={receiptTx}
      />

      {/* Delete confirmation dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && !deleting && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-[400px] bg-card border-border rounded-xl">
          <DialogHeader>
            <DialogTitle>Mijozni o&apos;chirish</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            <strong className="text-foreground">{deleteTarget?.name}</strong> mijozlar bazasidan o&apos;chirilsinmi?
            Bu amalni ortga qaytarib bo&apos;lmaydi.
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
                  const ok = await deleteCustomer(deleteTarget.id);
                  if (ok) {
                    if (selectedCustomer?.id === deleteTarget.id) setSelectedCustomer(null);
                    setDeleteTarget(null);
                  }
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
