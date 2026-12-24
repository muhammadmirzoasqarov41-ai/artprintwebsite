'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Menu,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import heroWorkspace from '@/assets/images/anjurxkassa_hero_workspace_1798118213538.jpg';
import { AnjurLogo } from '@/components/saas/AnjurLogo';
import { DemoNoticeBanner } from '@/components/saas/DemoNoticeBanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTheme } from '@/contexts/ThemeContext';
import { formatUzs } from '@/lib/frontend/format';
import { mockAuthPreviewService } from '@/lib/frontend/mockServices';
import { SAAS_MODULE_KEYS, SAAS_MODULE_REGISTRY } from '@/lib/saas/modules';
import { MIN_MONTHLY_SUBSCRIPTION_UZS } from '@/lib/saas/schemas';

const NAV_LINKS = [
  { href: '#imkoniyatlar', label: 'Imkoniyatlar' },
  { href: '#modullar', label: 'Modullar' },
  { href: '#narx', label: 'Narx' },
  { href: '#aloqa', label: 'Aloqa' },
] as const;

const CAPABILITIES = [
  {
    index: '01',
    title: 'Har bir biznes uchun alohida muhit',
    body: 'Kirim, chiqim, mijozlar, xodimlar, cheklar va audit jurnali boshqa bizneslardan to‘liq ajratilgan ko‘p-ijarachili arxitekturaga moslangan.',
  },
  {
    index: '02',
    title: 'Faqat kerakli modullarni yoqing',
    body: 'Bosmaxona, reklama agentligi, do‘kon yoki xizmat markazi — o‘zingizga mos modullarni tanlang. Modul o‘chirilsa ham avvalgi ma‘lumotlar saqlanadi.',
  },
  {
    index: '03',
    title: '80mm termal chek, A4 va Excel eksport',
    body: 'ARTPRINT POS tajribasi asosida tayyorlangan kassa jarayoni: tezkor kvitansiya chop etish, davriy hisobotlar va Excel/CSV chiqarish.',
  },
  {
    index: '04',
    title: 'Rollar, limitlar va shaffof nazorat',
    body: 'Biznes egasi, admin va xodim ruxsatlari alohida ajratiladi. Parollar hech qachon ochiq ko‘rinishda boshqarilmaydi.',
  },
] as const;

export default function AnjurLandingPage() {
  const { mode, toggleMode, hasMounted } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmittedNotice(null);

    if (fullName.trim().length < 2) {
      setFormError('Iltimos, ism-familiyangizni kiriting.');
      return;
    }
    if (phone.trim().length < 7) {
      setFormError('Iltimos, bog‘lanish uchun telefon raqamingizni kiriting.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await mockAuthPreviewService.submitContactDemoRequest({
        fullName: fullName.trim(),
        businessName: businessName.trim(),
        phone: phone.trim(),
        message: message.trim(),
      });
      setSubmittedNotice(result.messageUz);
      setFullName('');
      setBusinessName('');
      setPhone('');
      setMessage('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <Link href="/landing" className="shrink-0 focus:outline-none">
            <AnjurLogo />
          </Link>

          <nav className="hidden items-center gap-7 md:flex" aria-label="Asosiy navigatsiya">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground whitespace-nowrap shrink-0"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleMode}
              aria-label="Mavzuni almashtirish"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted"
            >
              {hasMounted && mode === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Link
              href="/saas-login"
              className="hidden h-9 items-center rounded-md px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:inline-flex whitespace-nowrap shrink-0"
            >
              Kirish
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
            >
              Boshlash
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Menyu"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div className="border-t border-border bg-card px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-3">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-sm font-medium text-foreground hover:text-primary"
                >
                  {link.label}
                </a>
              ))}
              <div className="my-1 border-t border-border" />
              <Link
                href="/saas-login"
                onClick={() => setMobileMenuOpen(false)}
                className="text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                Kirish (preview)
              </Link>
            </nav>
          </div>
        ) : null}
      </header>

      <main>
        {/* Hero Split */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 lg:pb-24 lg:pt-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="space-y-6 lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Poligrafiya, reklama, savdo va xizmat bizneslari uchun
              </p>
              <h1 className="font-headline text-3xl font-bold leading-[1.12] tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Kassa, moliya va jamoani bitta AnjurXKassa platformasida boshqaring
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                ARTPRINT POS tajribasi asosida yaratilayotgan zamonaviy SaaS platforma.
                Har bir biznes o‘ziga kerakli modullarni tanlaydi, xodim ruxsatlarini boshqaradi
                va moliyaviy intizomni saqlaydi.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register"
                  className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
                >
                  <span>Biznesni ro‘yxatdan o‘tkazish</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/business"
                  className="inline-flex h-11 items-center gap-2 rounded-md border border-border bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <span>Biznes paneli preview</span>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-5 text-xs text-muted-foreground">
                <span>
                  Oylik obuna:{' '}
                  <strong className="font-mono tabular-nums text-foreground">
                    {formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)} dan
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>Birinchi biznes: ARTPRINT</span>
                <span aria-hidden="true">·</span>
                <Link href="/" className="inline-flex items-center gap-1 text-foreground hover:underline">
                  <span>Mavjud POS ga o‘tish</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <Image
                  src={heroWorkspace}
                  alt="AnjurXKassa planshet boshqaruv paneli bilan jihozlangan zamonaviy poligrafiya va savdo kassasi"
                  priority
                  className="aspect-[16/10] w-full object-cover"
                />
                <div className="grid grid-cols-3 divide-x divide-border border-t border-border bg-card px-2 py-3 text-center sm:px-4">
                  <div>
                    <div className="font-mono text-sm font-bold tabular-nums text-foreground sm:text-base">
                      {SAAS_MODULE_KEYS.length} ta
                    </div>
                    <div className="text-[11px] text-muted-foreground">Tayyor modul</div>
                  </div>
                  <div>
                    <div className="font-mono text-sm font-bold tabular-nums text-foreground sm:text-base">
                      80mm / A4
                    </div>
                    <div className="text-[11px] text-muted-foreground">Chek va hisobot</div>
                  </div>
                  <div>
                    <div className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400 sm:text-base">
                      100 000+
                    </div>
                    <div className="text-[11px] text-muted-foreground">so&apos;m / oy dan</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <DemoNoticeBanner
            className="mt-10"
            title="Interfeys preview bosqichi"
            description="Landing sahifadagi demo so‘rovlar, ro‘yxatdan o‘tish va boshqaruv panellari frontend namuna sifatida ishlaydi. Mavjud ARTPRINT POS funksiyalari o‘zgartirilmagan."
          />
        </section>

        {/* Capabilities */}
        <section id="imkoniyatlar" className="border-t border-border bg-card/50 py-16 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Platforma arxitekturasi
              </p>
              <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Kichik va o‘rta biznes kundalik oqimiga moslangan
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2">
              {CAPABILITIES.map((item) => (
                <div key={item.index} className="flex flex-col gap-3 bg-card p-6 sm:p-8">
                  <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {item.index}
                  </span>
                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 rounded-xl border border-border bg-card p-6 sm:grid-cols-3 sm:p-8">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Printer className="h-4 w-4 text-primary" />
                  <span>ARTPRINT amaliy tajribasi</span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Haqiqiy poligrafiya kassasi talablari — kirim/chiqim, bank/naqd qoldig‘i va
                  kunlik hisobotlar asosida ishlab chiqilgan.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Ma‘lumotlar xavfsizligi</span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Backend ulanganida har bir so‘rov businessId va foydalanuvchi roli bo‘yicha
                  server tomonda tekshiriladi.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="text-sm font-semibold text-foreground">Interaktiv ko‘rib chiqish</div>
                <div className="flex flex-wrap gap-3 pt-1 text-xs font-medium">
                  <Link href="/platform" className="text-primary hover:underline">
                    Super Admin paneli →
                  </Link>
                  <Link href="/business" className="text-primary hover:underline">
                    Biznes egasi paneli →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Modules Matrix */}
        <section id="modullar" className="border-t border-border py-16 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Modulli tuzilma
                </p>
                <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  Biznesingizga mos modullarni tanlang
                </h2>
              </div>
              <Link
                href="/business/modules"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline whitespace-nowrap"
              >
                <span>Modul sozlamalari preview</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3">Modul</th>
                    <th className="px-5 py-3">Vazifasi</th>
                    <th className="px-5 py-3 whitespace-nowrap">Turi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {SAAS_MODULE_KEYS.map((key) => {
                    const mod = SAAS_MODULE_REGISTRY[key];
                    return (
                      <tr key={key} className="hover:bg-muted/20 transition-colors">
                        <td className="px-5 py-3.5 font-medium text-foreground whitespace-nowrap">
                          {mod.labelUz}
                        </td>
                        <td className="px-5 py-3.5 text-muted-foreground">{mod.descriptionUz}</td>
                        <td className="px-5 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                          {mod.core ? 'Asosiy (doim faol)' : 'Ixtiyoriy'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Pricing Preview */}
        <section id="narx" className="border-t border-border bg-card/50 py-16 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
              <div className="space-y-3 lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Obuna narxi haqida
                </p>
                <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  Minimal oylik boshlanish narxi
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Hozircha yakuniy tarif paketlari, sinov muddati, imtiyozli davr va onlayn
                  to‘lov shlyuzlari belgilanmagan. Boshlang‘ich oylik minimal qiymat —
                  {' '}
                  <strong className="font-mono tabular-nums text-foreground">
                    {formatUzs(MIN_MONTHLY_SUBSCRIPTION_UZS)}
                  </strong>
                  .
                </p>
              </div>

              <div className="rounded-xl border border-border bg-card p-6 sm:p-8 lg:col-span-7">
                <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end">
                  <div>
                    <div className="text-sm font-medium text-muted-foreground">
                      AnjurXKassa bazaviy oylik obuna (minimal)
                    </div>
                    <div className="mt-2 flex items-baseline gap-2">
                      <span className="font-mono text-3xl font-bold tabular-nums text-foreground sm:text-4xl">
                        100 000
                      </span>
                      <span className="text-sm text-muted-foreground">so&apos;m / oy dan</span>
                    </div>
                  </div>
                  <Link
                    href="/register"
                    className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 whitespace-nowrap"
                  >
                    Ariza qoldirish
                  </Link>
                </div>

                <ul className="mt-6 grid grid-cols-1 gap-3 text-sm text-foreground sm:grid-cols-2">
                  {[
                    'Alohida biznes muhiti (multi-tenant)',
                    'Kerakli modullarni tanlash va o‘chirish',
                    'Xodimlar va rollar boshqaruvi',
                    '80mm termal chek va A4 hisobotlar',
                    'Qo‘lda to‘lovlar tarixi nazorati',
                    'O‘zbek tilidagi sodda interfeys',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <p className="mt-6 border-t border-border pt-4 text-xs text-muted-foreground">
                  Eslatma: To‘lov qabul qilish va yakuniy tarif rejalari backend bosqichida
                  tasdiqlanadi. Qo‘shimcha tariflar oldindan o‘ylab topilmagan.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Contact / Demo Form */}
        <section id="aloqa" className="border-t border-border py-16 lg:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Bog‘lanish va demo so‘rov
                </p>
                <h2 className="font-headline text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  Biznesingiz uchun mos konfiguratsiyani muhokama qiling
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Ushbu forma frontend simulyatsiya rejimida ishlaydi. Yuborilgan ma‘lumotlar
                  serverga jo‘natilmaydi — backend ulanganida haqiqiy qabul qiluvchiga ulanadi.
                </p>
                <div className="space-y-1 pt-2 text-sm text-muted-foreground">
                  <div>
                    Tezkor demo:{' '}
                    <Link href="/saas-login" className="font-medium text-primary hover:underline">
                      AnjurXKassa kirish preview
                    </Link>
                  </div>
                  <div>
                    Mavjud tizim:{' '}
                    <Link href="/login" className="font-medium text-primary hover:underline">
                      ARTPRINT POS kirish
                    </Link>
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleSubmit}
                className="space-y-4 rounded-xl border border-border bg-card p-6 sm:p-8 lg:col-span-7"
                noValidate
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-name">Ism va familiya *</Label>
                    <Input
                      id="contact-name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Masalan: Jasur Karimov"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-phone">Telefon raqam *</Label>
                    <Input
                      id="contact-phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+998 90 123 45 67"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contact-business">Biznes nomi</Label>
                  <Input
                    id="contact-business"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Masalan: Print Studio yoki Savdo do‘koni"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contact-message">Qisqa izoh</Label>
                  <Textarea
                    id="contact-message"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Qaysi modullar sizga kerakligini yozing..."
                  />
                </div>

                {formError ? (
                  <p className="text-xs font-medium text-rose-700 dark:text-rose-400">
                    {formError}
                  </p>
                ) : null}

                {submittedNotice ? (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                    <span>{submittedNotice}</span>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-muted-foreground">
                    Simulyatsiya rejimi — serverga yuborilmaydi
                  </span>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? 'Yuborilmoqda...' : 'Demo so‘rov yuborish'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-6 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
          <div className="space-y-1">
            <AnjurLogo />
            <p className="text-xs text-muted-foreground">
              Ko‘p-ijarachili biznes va kassa boshqaruvi frontend preview.
            </p>
          </div>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <Link href="/register" className="hover:text-foreground">
              Ro‘yxatdan o‘tish
            </Link>
            <Link href="/saas-login" className="hover:text-foreground">
              Kirish preview
            </Link>
            <Link href="/business" className="hover:text-foreground">
              Biznes paneli
            </Link>
            <Link href="/platform" className="hover:text-foreground">
              Super Admin
            </Link>
            <Link href="/" className="hover:text-foreground">
              ARTPRINT POS
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
