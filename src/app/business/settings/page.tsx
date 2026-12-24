'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useBusinessPreview } from '@/contexts/BusinessPreviewContext';
import { useTheme } from '@/contexts/ThemeContext';

export default function BusinessSettingsPage() {
  const { business, saveProfile } = useBusinessPreview();
  const { mode, toggleMode, hasMounted } = useTheme();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingCash, setOpeningCash] = useState('0');
  const [openingBank, setOpeningBank] = useState('0');
  const [receiptHeader, setReceiptHeader] = useState('');
  const [receiptFooter, setReceiptFooter] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!business) return;
    setName(business.name);
    setCategory(business.category);
    setCity(business.city);
    setPhone(business.phone);
    setAddress(business.address);
    setOpeningCash(String(business.openingCashBalance));
    setOpeningBank(String(business.openingBankBalance));
    setReceiptHeader(business.receiptHeader);
    setReceiptFooter(business.receiptFooter);
  }, [business]);

  if (!business) {
    return <div className="h-64 animate-pulse rounded-xl bg-muted" />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const msg = await saveProfile({
        name: name.trim() || business.name,
        category: category.trim(),
        city: city.trim(),
        phone: phone.trim(),
        address: address.trim(),
        openingCashBalance: Number(openingCash) || 0,
        openingBankBalance: Number(openingBank) || 0,
        receiptHeader: receiptHeader.trim(),
        receiptFooter: receiptFooter.trim(),
      });
      setFeedback(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
          Biznes sozlamalari
        </h1>
        <p className="text-sm text-muted-foreground">
          Profil ma‘lumotlari, boshlang‘ich qoldiqlar va 80mm chek ko‘rinishi namunasi.
        </p>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {feedback}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-border bg-card p-6 lg:col-span-8"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bs-name">Biznes nomi</Label>
              <Input id="bs-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-cat">Yo‘nalish</Label>
              <Input id="bs-cat" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-city">Shahar</Label>
              <Input id="bs-city" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-phone">Telefon</Label>
              <Input id="bs-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bs-addr">Manzil</Label>
              <Input id="bs-addr" value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-cash">Boshlang‘ich naqd qoldiq (so&apos;m)</Label>
              <Input
                id="bs-cash"
                type="number"
                min={0}
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bs-bank">Boshlang‘ich bank qoldig‘i (so&apos;m)</Label>
              <Input
                id="bs-bank"
                type="number"
                min={0}
                value={openingBank}
                onChange={(e) => setOpeningBank(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bs-rh">Chek sarlavhasi</Label>
              <Input
                id="bs-rh"
                value={receiptHeader}
                onChange={(e) => setReceiptHeader(e.target.value)}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bs-rf">Chek pastki matni</Label>
              <Textarea
                id="bs-rf"
                rows={2}
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Link href="/business/modules" className="text-xs font-medium text-primary hover:underline">
              Modullarni boshqarish ({business.selectedModules.length} ta faol) →
            </Link>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saqlanmoqda...' : 'Saqlash (namuna)'}
            </Button>
          </div>
        </form>

        <aside className="space-y-5 lg:col-span-4">
          <div className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold text-foreground">Interfeys mavzusi</h2>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Qorong‘i rejim (Dark mode)</span>
              <Switch
                checked={hasMounted && mode === 'dark'}
                onCheckedChange={toggleMode}
                aria-label="Qorong‘i rejimni almashtirish"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold text-foreground">80mm chek namunasi</h2>
            <div className="mx-auto max-w-[240px] rounded-md border border-dashed border-border bg-background p-4 text-center font-mono text-[11px] leading-relaxed text-foreground">
              <div className="font-bold">{receiptHeader || business.name}</div>
              <div className="text-muted-foreground">{phone || business.phone}</div>
              <div className="my-2 border-t border-dashed border-border" />
              <div className="flex justify-between">
                <span>Namuna xizmat</span>
                <span>100 000</span>
              </div>
              <div className="my-2 border-t border-dashed border-border" />
              <div className="flex justify-between font-bold">
                <span>Jami:</span>
                <span>100 000 so&apos;m</span>
              </div>
              <div className="mt-2 text-[10px] text-muted-foreground">{receiptFooter}</div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
