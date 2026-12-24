'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { AnjurLogo } from '@/components/saas/AnjurLogo';
import { DemoNoticeBanner } from '@/components/saas/DemoNoticeBanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { createSlugPreview, formatUzs } from '@/lib/frontend/format';
import { mockAuthPreviewService } from '@/lib/frontend/mockServices';
import {
  SAAS_MODULE_KEYS,
  SAAS_MODULE_REGISTRY,
  sanitizeSelectedModules,
  type SaasModuleKey,
} from '@/lib/saas/modules';
import { MIN_MONTHLY_SUBSCRIPTION_UZS } from '@/lib/saas/schemas';
import { cn } from '@/lib/utils';

const CATEGORIES = [
  'Poligrafiya va bosma xizmatlari',
  'Reklama agentligi',
  'Chakana savdo do‘koni',
  'Xizmat ko‘rsatish markazi',
  'Boshqa kichik/o‘rta biznes',
] as const;

const STEPS = [
  { id: 1, title: 'Egasi ma‘lumotlari' },
  { id: 2, title: 'Biznes profili' },
  { id: 3, title: 'Modullar' },
  { id: 4, title: 'Tasdiqlash' },
] as const;

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [ownerFullName, setOwnerFullName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessCategory, setBusinessCategory] = useState<string>(CATEGORIES[0]);
  const [city, setCity] = useState('Toshkent');
  const [selectedModules, setSelectedModules] = useState<SaasModuleKey[]>([
    'dashboard',
    'income',
    'expenses',
    'transactions',
    'customers',
    'reports',
    'settings',
  ]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState<{
    referenceId: string;
    businessSlug: string;
    messageUz: string;
  } | null>(null);

  const toggleModule = (key: SaasModuleKey) => {
    if (SAAS_MODULE_REGISTRY[key].core) return;
    setSelectedModules((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      return sanitizeSelectedModules(next);
    });
  };

  const validateCurrentStep = (): boolean => {
    setError(null);
    if (step === 1) {
      if (ownerFullName.trim().length < 2) {
        setError('Iltimos, biznes egasining ism-familiyasini kiriting.');
        return false;
      }
      if (ownerPhone.trim().length < 7) {
        setError('Iltimos, telefon raqamini kiriting.');
        return false;
      }
      if (!ownerEmail.includes('@')) {
        setError('Iltimos, to‘g‘ri elektron pochta manzilini kiriting.');
        return false;
      }
    }
    if (step === 2) {
      if (businessName.trim().length < 2) {
        setError('Iltimos, biznes nomini kiriting.');
        return false;
      }
      if (city.trim().length < 2) {
        setError('Iltimos, shahar yoki hududni kiriting.');
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (!validateCurrentStep()) return;
    setStep((prev) => Math.min(4, prev + 1));
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await mockAuthPreviewService.submitRegistrationPreview({
        ownerFullName: ownerFullName.trim(),
        ownerPhone: ownerPhone.trim(),
        ownerEmail: ownerEmail.trim(),
        businessName: businessName.trim(),
        businessCategory,
        city: city.trim(),
        selectedModules,
      });
      setCompleted({
        referenceId: result.data.referenceId,
        businessSlug: result.data.businessSlug,
        messageUz: result.messageUz,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/landing">
            <AnjurLogo subtitle="Ro‘yxatdan o‘tish preview" />
          </Link>
          <div className="flex items-center gap-3 text-xs font-medium">
            <Link href="/saas-login" className="text-muted-foreground hover:text-foreground">
              Kirish
            </Link>
            <Link href="/landing" className="text-primary hover:underline">
              Bosh sahifa
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <DemoNoticeBanner
          title="Ro‘yxatdan o‘tish simulyatsiyasi"
          description="Bu sahifa faqat interfeys ko‘rinishi uchun tayyorlangan. Parol yaratilmaydi va Firebase ga yangi foydalanuvchi yozilmaydi."
        />

        {completed ? (
          <div className="space-y-5 rounded-xl border border-border bg-card p-6 sm:p-8">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <div className="space-y-1">
                <h1 className="text-xl font-bold text-foreground">
                  Biznes preview arizasi tayyor
                </h1>
                <p className="text-sm text-muted-foreground">{completed.messageUz}</p>
              </div>
            </div>

            <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4 text-sm sm:grid-cols-2">
              <div>
                <span className="text-xs text-muted-foreground">Ariza raqami (demo)</span>
                <div className="font-mono font-semibold text-foreground">
                  {completed.referenceId}
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Biznes slug</span>
                <div className="font-mono font-semibold text-foreground">
                  /{completed.businessSlug}
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Tanlangan modullar</span>
                <div className="font-mono font-semibold text-foreground">
                  {selectedModules.length} ta modul
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Minimal oylik narx</span>
                <div className="font-mono font-semibold text-foreground">
                  {formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)} / oy
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/business"
                className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
              >
                Biznes panelini ko‘rish
              </Link>
              <Link
                href="/platform/businesses"
                className="inline-flex h-10 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                Super Admin ko‘rinishi
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6 rounded-xl border border-border bg-card p-6 sm:p-8">
            <div className="space-y-1">
              <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
                Yangi biznesni AnjurXKassa ga ulash
              </h1>
              <p className="text-sm text-muted-foreground">
                4 bosqichda kerakli ma‘lumotlar va modullarni belgilang.
              </p>
            </div>

            {/* Stepper */}
            <ol className="grid grid-cols-2 gap-2 border-y border-border py-4 sm:grid-cols-4">
              {STEPS.map((item) => {
                const active = item.id === step;
                const done = item.id < step;
                return (
                  <li
                    key={item.id}
                    className={cn(
                      'flex items-center gap-2 text-xs font-medium',
                      active && 'text-foreground',
                      done && 'text-emerald-700 dark:text-emerald-400',
                      !active && !done && 'text-muted-foreground'
                    )}
                  >
                    <span
                      className={cn(
                        'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px]',
                        active && 'bg-primary text-primary-foreground',
                        done && 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400',
                        !active && !done && 'bg-muted text-muted-foreground'
                      )}
                    >
                      {item.id}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </li>
                );
              })}
            </ol>

            {/* Step Bodies */}
            {step === 1 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="reg-owner">Biznes egasi ism-familiyasi *</Label>
                  <Input
                    id="reg-owner"
                    value={ownerFullName}
                    onChange={(e) => setOwnerFullName(e.target.value)}
                    placeholder="Masalan: Dilshod Rahimov"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-phone">Telefon raqam *</Label>
                  <Input
                    id="reg-phone"
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">Elektron pochta *</Label>
                  <Input
                    id="reg-email"
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="egasi@biznes.uz"
                  />
                </div>
                <p className="sm:col-span-2 text-xs text-muted-foreground">
                  Xavfsizlik eslatmasi: parol o‘rnatish faqat backend autentifikatsiyasi ulanganda
                  xavfsiz havola orqali bajariladi.
                </p>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="reg-biz-name">Biznes nomi *</Label>
                  <Input
                    id="reg-biz-name"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Masalan: Samarqand Print Studio"
                  />
                  {businessName.trim() ? (
                    <p className="text-xs text-muted-foreground">
                      Manzil namunasi:{' '}
                      <span className="font-mono text-foreground">
                        /{createSlugPreview(businessName)}
                      </span>
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-category">Faoliyat turi</Label>
                  <select
                    id="reg-category"
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-city">Shahar / Hudud *</Label>
                  <Input
                    id="reg-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Toshkent"
                  />
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  Keyinchalik istalgan ixtiyoriy modulni yoqish yoki o‘chirish mumkin. Modul
                  o‘chirilganda uning mavjud ma‘lumotlari o‘chib ketmaydi.
                </p>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {SAAS_MODULE_KEYS.map((key) => {
                    const mod = SAAS_MODULE_REGISTRY[key];
                    const enabled = mod.core || selectedModules.includes(key);
                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-4 px-4 py-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <span>{mod.labelUz}</span>
                            {mod.core ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-muted-foreground">
                                <Lock className="h-3 w-3" />
                                Asosiy
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-muted-foreground">{mod.descriptionUz}</p>
                        </div>
                        <Switch
                          checked={enabled}
                          disabled={mod.core}
                          onCheckedChange={() => toggleModule(key)}
                          aria-label={`${mod.labelUz} modulini tanlash`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="space-y-4">
                <div className="divide-y divide-border rounded-lg border border-border text-sm">
                  <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
                    <span className="text-muted-foreground">Biznes egasi</span>
                    <span className="font-medium text-foreground">
                      {ownerFullName} · {ownerPhone}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
                    <span className="text-muted-foreground">Email</span>
                    <span className="font-mono text-xs text-foreground">{ownerEmail}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
                    <span className="text-muted-foreground">Biznes</span>
                    <span className="font-medium text-foreground">
                      {businessName} ({city})
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
                    <span className="text-muted-foreground">Yo‘nalish</span>
                    <span className="text-foreground">{businessCategory}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
                    <span className="text-muted-foreground">Tanlangan modullar</span>
                    <span className="font-mono text-foreground">{selectedModules.length} ta</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 px-4 py-3">
                    <span className="text-muted-foreground">Minimal oylik obuna</span>
                    <span className="font-mono font-semibold tabular-nums text-foreground">
                      {formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)} / oy dan
                    </span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Yakuniy tarif paketlari va to‘lov usullari backend bosqichida tasdiqlanadi.
                  &ldquo;Tasdiqlash (preview)&rdquo; tugmasi faqat simulyatsiya natijasini ko‘rsatadi.
                </p>
              </div>
            ) : null}

            {error ? (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{error}</p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError(null);
                  setStep((prev) => Math.max(1, prev - 1));
                }}
                disabled={step === 1 || submitting}
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Orqaga
              </Button>

              {step < 4 ? (
                <Button type="button" onClick={handleNext}>
                  Keyingisi
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Button>
              ) : (
                <Button type="button" onClick={handleSubmit} disabled={submitting}>
                  {submitting ? 'Tayyorlanmoqda...' : 'Tasdiqlash (preview)'}
                </Button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
