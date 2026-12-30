"use client";

import * as React from 'react';
import { UserPlus } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { validateCustomerInput } from '@/lib/customerUtils';
import type { Customer } from '@/types';

interface QuickAddCustomerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingCustomers: ReadonlyArray<Customer>;
  onCreateCustomer: (data: {
    name: string;
    phone: string;
    telegramUsername?: string;
    note?: string;
  }) => Promise<Customer | null>;
  onCreated: (customer: Customer) => void;
}

export function QuickAddCustomerModal({
  open,
  onOpenChange,
  existingCustomers,
  onCreateCustomer,
  onCreated,
}: QuickAddCustomerModalProps) {
  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [telegramUsername, setTelegramUsername] = React.useState('');
  const [note, setNote] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setTelegramUsername('');
    setNote('');
    setError(null);
    setSubmitting(false);
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const validation = validateCustomerInput(
      { name, phone, telegramUsername, note },
      existingCustomers,
      { requirePhone: true }
    );
    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const created = await onCreateCustomer({
        name: validation.data.name,
        phone: validation.data.phone,
        telegramUsername: validation.data.telegramUsername || undefined,
        note: validation.data.note || undefined,
      });
      if (!created) {
        setError("Mijozni saqlab bo'lmadi. Qayta urinib ko'ring.");
        return;
      }
      onCreated(created);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Mijozni saqlab bo'lmadi. Qayta urinib ko'ring."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const canAttemptSave = name.trim().length > 0 && phone.trim().length > 0 && !submitting;

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-[440px] bg-card border-border rounded-xl p-0 overflow-hidden">
        <div className="px-5 py-4 pr-10 border-b border-border bg-card">
          <DialogHeader className="space-y-0.5 text-left">
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-foreground">
              <UserPlus className="h-4 w-4 text-primary" />
              Yangi mijoz qo&apos;shish
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Mijoz saqlangach avtomatik ravishda kirim formasida tanlanadi.
            </DialogDescription>
          </DialogHeader>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="qa-cust-name">
              Mijoz ismi <span className="text-red-500">*</span>
            </Label>
            <Input
              id="qa-cust-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Masalan: Sardor / Mega Stroy MCHJ"
              maxLength={140}
              autoFocus
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qa-cust-phone">
              Telefon raqami <span className="text-red-500">*</span>
            </Label>
            <Input
              id="qa-cust-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (error) setError(null);
              }}
              placeholder="+998 90 123 45 67"
              maxLength={40}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qa-cust-tg">Telegram username (ixtiyoriy)</Label>
            <Input
              id="qa-cust-tg"
              value={telegramUsername}
              onChange={(e) => {
                setTelegramUsername(e.target.value);
                if (error) setError(null);
              }}
              placeholder="@artprint_client yoki artprint_client"
              maxLength={64}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qa-cust-note">Izoh (ixtiyoriy)</Label>
            <Textarea
              id="qa-cust-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Qo'shimcha ma'lumot..."
              rows={2}
              maxLength={500}
            />
          </div>

          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Bekor qilish
            </Button>
            <Button
              type="submit"
              disabled={!canAttemptSave}
              className="bg-primary text-primary-foreground gap-1.5"
            >
              {submitting && <CatLoader size="xs" />}
              {submitting ? 'Saqlanmoqda...' : 'Saqlash'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
