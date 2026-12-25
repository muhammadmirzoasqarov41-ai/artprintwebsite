'use client';

/**
 * Landing page structure adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License (see src/components/launch-ui/LICENSE.md)
 */

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowRight,
  BarChart3,
  FileSpreadsheet,
  History,
  Lock,
  Menu,
  Moon,
  Printer,
  ShieldCheck,
  Smartphone,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import '@/components/launch-ui/launch-ui.css';
import { Footer, FooterBottom, FooterColumn, FooterContent } from '@/components/launch-ui/footer';
import { Glow } from '@/components/launch-ui/glow';
import { Item, ItemDescription, ItemIcon, ItemTitle } from '@/components/launch-ui/item';
import { LayoutLines } from '@/components/launch-ui/layout-lines';
import { Mockup, MockupFrame } from '@/components/launch-ui/mockup';
import {
  Navbar as LaunchNavbar,
  NavbarCenter,
  NavbarLeft,
  NavbarRight,
} from '@/components/launch-ui/navbar';
import { PricingColumn } from '@/components/launch-ui/pricing-column';
import { Section } from '@/components/launch-ui/section';
import { PosDashboardMockup } from '@/components/landing/PosDashboardMockup';
import { AnjurLogo } from '@/components/saas/AnjurLogo';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useTheme } from '@/contexts/ThemeContext';
import {
  LANDING_FAQ_ITEMS,
  LANDING_HERO,
  LANDING_PRICING,
} from '@/lib/frontend/landingContent';
import { SAAS_MODULE_KEYS, SAAS_MODULE_REGISTRY } from '@/lib/saas/modules';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { href: '#imkoniyatlar', label: 'Imkoniyatlar' },
  { href: '#tariflar', label: 'Tariflar' },
  { href: '#savollar', label: 'Savollar' },
] as const;

const FEATURE_ITEMS = [
  {
    title: 'Kirim va chiqim nazorati',
    description:
      'Naqd, karta va bank o‘tkazmalarini toifalar bo‘yicha aniq qayd eting.',
    icon: <ArrowDownLeft className="h-5 w-5" strokeWidth={1.7} />,
  },
  {
    title: 'Kassa balansi va qoldiq',
    description:
      'Naqd kassa va bank hisob raqamidagi qoldiqni alohida kuzatib boring.',
    icon: <Wallet className="h-5 w-5" strokeWidth={1.7} />,
  },
  {
    title: 'Mijozlar bazasi',
    description:
      'Mijozlar bilan ishlash tarixi va aloqa ma‘lumotlarini bitta joyda saqlang.',
    icon: <Users className="h-5 w-5" strokeWidth={1.7} />,
  },
  {
    title: '80mm chek va A4 chop',
    description:
      'Termal printer uchun 80mm kvitansiya hamda A4 formatdagi hisobotlarni tayyorlang.',
    icon: <Printer className="h-5 w-5" strokeWidth={1.7} />,
  },
  {
    title: 'Moliyaviy hisobotlar',
    description:
      'Davriy kirim, chiqim va sof foyda tahlilini bir necha soniyada ko‘ring.',
    icon: <BarChart3 className="h-5 w-5" strokeWidth={1.7} />,
  },
  {
    title: 'Excel va CSV eksport',
    description:
      'Hisobotlarni buxgalteriya va arxiv uchun qulay jadval shaklida yuklab oling.',
    icon: <FileSpreadsheet className="h-5 w-5" strokeWidth={1.7} />,
  },
  {
    title: 'Audit va xavfsiz rollar',
    description:
      'Har bir amal jurnalda qayd etiladi, xodimlarga kerakli ruxsatlargina beriladi.',
    icon: <History className="h-5 w-5" strokeWidth={1.7} />,
  },
  {
    title: 'Telefon, planshet va kompyuter',
    description:
      'Ilova o‘rnatmasdan turib istalgan qurilmada qulay va tez foydalaning.',
    icon: <Smartphone className="h-5 w-5" strokeWidth={1.7} />,
  },
] as const;

const MANAGEMENT_PILLARS = [
  {
    index: '01',
    title: 'Har bir biznes uchun ajratilgan muhit',
    body: 'Kirim, chiqim, mijozlar, xodimlar va cheklar boshqa tashkilotlardan to‘liq ajratilgan multi-tenant tuzilmaga tayyorlangan.',
    points: [
      'Biznes egasi, admin va xodim rollari aniq farqlanadi',
      'Xodimlar uchun alohida xarajat limiti va kassa ruxsati',
      'Asosiy ma‘lumotlar bitta markazlashgan oynada jamlanadi',
    ],
  },
  {
    index: '02',
    title: 'Kundalik kassa va jamoa intizomi',
    body: 'Ishchilarning kunlik hisobotlari, rahbar tasdig‘i va kassa harakatlari tartibli oqimda boshqariladi.',
    points: [
      'Kirim va chiqim uchun alohida tezkor formalar',
      'Kassadan bankka ichki o‘tkazmalarni to‘g‘ri ajratish',
      'Tarixiy yozuvlarni o‘zgartirishda shaffof audit nazorati',
    ],
  },
] as const;

type ModuleFilter = 'all' | 'core' | 'optional';

export function LaunchLandingPage() {
  const { mode, toggleMode, hasMounted } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moduleFilter, setModuleFilter] = useState<ModuleFilter>('all');

  const visibleModules = SAAS_MODULE_KEYS.filter((key) => {
    const def = SAAS_MODULE_REGISTRY[key];
    if (moduleFilter === 'core') return def.core;
    if (moduleFilter === 'optional') return !def.core;
    return true;
  });

  const isDark = hasMounted && mode === 'dark';

  return (
    <div className="lui-root overflow-x-clip">
      <LayoutLines />

      {/* Top Navigation Bar */}
      <header className="lui-line-b sticky top-0 z-40 w-full bg-background/85 backdrop-blur-md">
        <div className="lui-container px-4 sm:px-6">
          <LaunchNavbar>
            <NavbarLeft>
              <Link
                href="/"
                className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-md"
              >
                <AnjurLogo />
              </Link>
            </NavbarLeft>

            <NavbarCenter className="hidden md:flex">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground whitespace-nowrap shrink-0"
                >
                  {link.label}
                </a>
              ))}
            </NavbarCenter>

            <NavbarRight>
              <button
                type="button"
                onClick={toggleMode}
                aria-label={isDark ? 'Yorug‘ rejimga o‘tish' : 'Qorong‘i rejimga o‘tish'}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <Link
                href="/saas-login"
                className="hidden h-9 items-center px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground md:inline-flex whitespace-nowrap shrink-0"
              >
                Kirish
              </Link>

              <Button asChild size="sm" className="hidden sm:inline-flex whitespace-nowrap shrink-0">
                <Link href="/register">{LANDING_HERO.primaryCta}</Link>
              </Button>

              <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0 md:hidden"
                    aria-label="Navigatsiya menyusini ochish"
                  >
                    <Menu className="h-4 w-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[280px]">
                  <SheetTitle className="mb-6 text-left">
                    <AnjurLogo />
                  </SheetTitle>
                  <nav className="flex flex-col gap-4" aria-label="Mobil navigatsiya">
                    {NAV_LINKS.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="text-base font-medium text-foreground transition-colors hover:text-primary"
                      >
                        {link.label}
                      </a>
                    ))}
                    <a
                      href="#modullar"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-base font-medium text-foreground transition-colors hover:text-primary"
                    >
                      Modullar
                    </a>
                    <div className="my-2 border-t border-border" />
                    <Link
                      href="/saas-login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-base font-medium text-muted-foreground hover:text-foreground"
                    >
                      Kirish
                    </Link>
                    <Button asChild className="mt-2 w-full">
                      <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                        {LANDING_HERO.primaryCta}
                      </Link>
                    </Button>
                  </nav>
                </SheetContent>
              </Sheet>
            </NavbarRight>
          </LaunchNavbar>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero Section adapted from Launch UI Hero */}
        <Section className="lui-fade-bottom overflow-hidden pb-0 pt-14 sm:pb-0 sm:pt-20 md:pb-0 md:pt-24">
          <div className="lui-container mx-auto flex flex-col items-center gap-10 text-center sm:gap-14">
            <div className="flex max-w-4xl flex-col items-center gap-6">
              <p className="lui-animate-appear text-xs font-medium tracking-wide text-muted-foreground sm:text-sm">
                Zamonaviy POS va biznes moliyasi boshqaruvi
              </p>

              <h1 className="lui-animate-appear lui-delay-100 lui-hero-heading font-headline text-4xl font-bold leading-[1.08] tracking-tight text-balance sm:text-5xl md:text-6xl lg:text-7xl">
                {LANDING_HERO.headline}
              </h1>

              <p className="lui-animate-appear lui-delay-200 max-w-2xl text-base leading-relaxed text-muted-foreground text-balance sm:text-lg md:text-xl">
                {LANDING_HERO.description}
              </p>

              <div className="lui-animate-appear lui-delay-350 flex flex-wrap items-center justify-center gap-3 pt-1">
                <Button asChild size="lg">
                  <Link href="/register">
                    {LANDING_HERO.primaryCta}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="lui-glass-4 border-border">
                  <a href="#imkoniyatlar">{LANDING_HERO.secondaryCta}</a>
                </Button>
              </div>
            </div>

            {/* POS Dashboard Mockup inside Launch UI MockupFrame + Glow */}
            <div className="relative w-full pt-4 sm:pt-8">
              <MockupFrame size="small" className="lui-animate-appear lui-delay-500">
                <Mockup type="responsive" className="w-full bg-card">
                  <PosDashboardMockup />
                </Mockup>
              </MockupFrame>
              <Glow variant="top" className="lui-animate-appear-zoom lui-delay-500 -top-6" />
            </div>
          </div>
        </Section>

        {/* Features Section adapted from Launch UI Items */}
        <Section id="imkoniyatlar">
          <div className="lui-container mx-auto flex flex-col items-center gap-10 sm:gap-14">
            <div className="max-w-2xl space-y-3 text-center">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                Asosiy imkoniyatlar
              </p>
              <h2 className="font-headline text-3xl font-bold leading-tight tracking-tight text-foreground text-balance sm:text-4xl md:text-5xl">
                Kerakli barcha vositalar. Ortiqcha murakkabliksiz.
              </h2>
            </div>

            <div className="grid w-full auto-rows-fr grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURE_ITEMS.map((feature) => (
                <Item
                  key={feature.title}
                  className="lui-glass-1 rounded-xl p-5 transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <ItemTitle className="flex items-center gap-2.5">
                    <ItemIcon>{feature.icon}</ItemIcon>
                    <span>{feature.title}</span>
                  </ItemTitle>
                  <ItemDescription className="max-w-none">{feature.description}</ItemDescription>
                </Item>
              ))}
            </div>
          </div>
        </Section>

        {/* Business-Management Showcase */}
        <Section className="bg-muted/20">
          <div className="lui-container mx-auto space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                Biznes boshqaruvi
              </p>
              <h2 className="font-headline text-3xl font-bold leading-tight tracking-tight text-foreground text-balance sm:text-4xl">
                Jamoa, kassa va ruxsatlarni tartibli tizimda yuriting
              </h2>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              {MANAGEMENT_PILLARS.map((pillar) => (
                <article
                  key={pillar.index}
                  className="lui-glass-2 flex flex-col justify-between gap-6 rounded-2xl p-6 sm:p-8"
                >
                  <div className="space-y-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {pillar.index}
                    </span>
                    <h3 className="text-xl font-bold tracking-tight text-foreground">
                      {pillar.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {pillar.body}
                    </p>
                  </div>

                  <ul className="space-y-2 border-t border-border pt-4 text-sm text-foreground">
                    {pillar.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </Section>

        {/* Module Showcase (powered by existing SAAS_MODULE_REGISTRY) */}
        <Section id="modullar">
          <div className="lui-container mx-auto space-y-8">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-medium tracking-wide text-muted-foreground">
                  Modulli arxitektura
                </p>
                <h2 className="font-headline text-3xl font-bold leading-tight tracking-tight text-foreground text-balance sm:text-4xl">
                  Faqat biznesingizga kerakli modullarni yoqing
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Ixtiyoriy modullarni istalgan payt yoqish yoki o‘chirish mumkin. O‘chirilgan
                  modullardagi avvalgi ma‘lumotlar saqlanib qoladi.
                </p>
              </div>

              <div
                className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-border bg-muted/60 p-1"
                role="tablist"
                aria-label="Modullarni filtrlash"
              >
                {(
                  [
                    { id: 'all', label: 'Barchasi' },
                    { id: 'core', label: 'Asosiy' },
                    { id: 'optional', label: 'Ixtiyoriy' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={moduleFilter === tab.id}
                    onClick={() => setModuleFilter(tab.id)}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                      moduleFilter === tab.id
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
              {visibleModules.map((key) => {
                const mod = SAAS_MODULE_REGISTRY[key];
                return (
                  <div
                    key={key}
                    className="flex flex-col justify-between gap-3 bg-card p-5 transition-colors hover:bg-muted/30"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-foreground">{mod.labelUz}</h3>
                        {mod.core ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Asosiy modul" />
                        ) : null}
                      </div>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {mod.descriptionUz}
                      </p>
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {mod.core ? 'Asosiy · doim faol' : 'Ixtiyoriy · yoqish/o‘chirish mumkin'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Section>

        {/* Subscription Pricing Section (Launch UI PricingColumn — strictly 1 honest base plan) */}
        <Section id="tariflar" className="bg-muted/20">
          <div className="lui-container mx-auto flex flex-col items-center gap-10">
            <div className="max-w-2xl space-y-3 text-center">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                Obuna narxi
              </p>
              <h2 className="font-headline text-3xl font-bold leading-tight tracking-tight text-foreground text-balance sm:text-4xl md:text-5xl">
                Shaffof minimal oylik boshlanish narxi
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Hozircha faqat asosiy minimal oylik narx belgilangan. Qo‘shimcha tarif rejalari,
                sinov muddati va onlayn to‘lov usullari keyingi bosqichda e‘lon qilinadi.
              </p>
            </div>

            <div className="w-full max-w-2xl">
              <PricingColumn
                variant="glow-brand"
                name="AnjurXKassa — Asosiy oylik obuna"
                description="Kichik va o‘rta biznes uchun kassa, moliya va jamoa boshqaruvi asosiy konfiguratsiyasi."
                priceDisplay={LANDING_PRICING.priceDisplay}
                currencyUnit={LANDING_PRICING.currencyUnit}
                billingCycleLabel={LANDING_PRICING.billingCycleLabel}
                billingNote={LANDING_PRICING.billingNote}
                priceNote="Eslatma: 100 000 so‘m / oy — minimal boshlang‘ich narx. Yakuniy tarif va to‘lov integratsiyasi hali belgilanmagan."
                cta={{
                  label: LANDING_HERO.primaryCta,
                  href: '/register',
                }}
                features={[
                  'Alohida biznes muhiti (multi-tenant)',
                  'Kirim, chiqim va o‘tkazmalar hisobi',
                  'Naqd va bank balansi nazorati',
                  'Mijozlar bazasi va tarix',
                  '80mm termal chek va A4 chop etish',
                  'Excel / CSV hisobot eksporti',
                  'Modullarni yoqish va o‘chirish',
                  'Xodimlar rollari va audit jurnali',
                ]}
              />
            </div>
          </div>
        </Section>

        {/* FAQ Section adapted from Launch UI FAQ (reusing shadcn Accordion) */}
        <Section id="savollar">
          <div className="lui-container mx-auto flex flex-col items-center gap-10">
            <div className="max-w-xl space-y-3 text-center">
              <p className="text-xs font-medium tracking-wide text-muted-foreground">
                Ko‘p beriladigan savollar
              </p>
              <h2 className="font-headline text-3xl font-bold leading-tight tracking-tight text-foreground text-balance sm:text-4xl">
                Savollar va javoblar
              </h2>
            </div>

            <Accordion type="single" collapsible className="w-full max-w-[780px]">
              {LANDING_FAQ_ITEMS.map((item) => (
                <AccordionItem key={item.value} value={item.value}>
                  <AccordionTrigger className="text-left text-sm font-semibold text-foreground hover:no-underline sm:text-base">
                    {item.question}
                  </AccordionTrigger>
                  <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                    {item.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </Section>

        {/* CTA Section adapted from Launch UI CTA */}
        <Section className="group relative overflow-hidden">
          <div className="lui-container relative z-10 mx-auto flex flex-col items-center gap-6 text-center sm:gap-8">
            <h2 className="max-w-2xl font-headline text-3xl font-bold leading-tight tracking-tight text-foreground text-balance sm:text-4xl md:text-5xl">
              Bugunoq tartibli moliyaviy boshqaruvni boshlang
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Biznesingiz uchun kerakli modullarni tanlang va AnjurXKassa interfeysini sinab
              ko‘ring.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  {LANDING_HERO.primaryCta}
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="lui-glass-4 border-border">
                <Link href="/saas-login">Kirish</Link>
              </Button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-full translate-y-8 opacity-75 transition-transform duration-500 ease-out group-hover:translate-y-0">
            <Glow variant="bottom" />
          </div>
        </Section>
      </main>

      {/* Footer adapted from Launch UI Footer */}
      <footer className="relative z-10 w-full bg-background px-4 sm:px-6">
        <div className="lui-container mx-auto">
          <Footer>
            <FooterContent>
              <FooterColumn className="col-span-2 sm:col-span-3 md:col-span-2">
                <AnjurLogo />
                <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Kirim, chiqim, mijozlar va moliyaviy hisobotlarni yagona tizimda boshqarish
                  platformasi.
                </p>
              </FooterColumn>

              <FooterColumn>
                <h3 className="text-sm font-semibold text-foreground">Bo‘limlar</h3>
                <a href="#imkoniyatlar" className="text-sm text-muted-foreground hover:text-foreground">
                  Imkoniyatlar
                </a>
                <a href="#modullar" className="text-sm text-muted-foreground hover:text-foreground">
                  Modullar
                </a>
                <a href="#tariflar" className="text-sm text-muted-foreground hover:text-foreground">
                  Tariflar
                </a>
                <a href="#savollar" className="text-sm text-muted-foreground hover:text-foreground">
                  Savollar
                </a>
              </FooterColumn>

              <FooterColumn>
                <h3 className="text-sm font-semibold text-foreground">Kirish</h3>
                <Link href="/register" className="text-sm text-muted-foreground hover:text-foreground">
                  Ro‘yxatdan o‘tish
                </Link>
                <Link href="/saas-login" className="text-sm text-muted-foreground hover:text-foreground">
                  Kirish
                </Link>
                <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">
                  ARTPRINT POS kirish
                </Link>
              </FooterColumn>

              <FooterColumn>
                <h3 className="text-sm font-semibold text-foreground">Preview</h3>
                <Link href="/business" className="text-sm text-muted-foreground hover:text-foreground">
                  Biznes kabineti
                </Link>
                <Link href="/platform" className="text-sm text-muted-foreground hover:text-foreground">
                  Super Admin
                </Link>
              </FooterColumn>
            </FooterContent>

            <FooterBottom>
              <div className="text-center sm:text-left">
                © {new Date().getFullYear()} AnjurXKassa. Barcha huquqlar himoyalangan.
                <span className="mx-2 hidden sm:inline" aria-hidden="true">·</span>
                <span className="block sm:inline">
                  UI foundation: Launch UI (MIT License, Copyright © 2024 Mikolaj Dobrucki)
                </span>
              </div>
              <button
                type="button"
                onClick={toggleMode}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted whitespace-nowrap"
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span>{isDark ? 'Yorug‘' : 'Qorong‘i'}</span>
              </button>
            </FooterBottom>
          </Footer>
        </div>
      </footer>
    </div>
  );
}
