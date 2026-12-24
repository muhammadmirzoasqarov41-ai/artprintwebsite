'use client';

import type { FormEvent } from 'react';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, Shield, Store } from 'lucide-react';
import { AnjurLogo } from '@/components/saas/AnjurLogo';
import { DemoNoticeBanner } from '@/components/saas/DemoNoticeBanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SaasLoginPreviewPage() {
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const handlePreviewSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(
      'Xavfsizlik eslatmasi: bu frontend preview sahifasi. Haqiqiy parol bilan kirish tekshirilmaydi. Mavjud ARTPRINT tizimiga kirish uchun pastdagi haqiqiy POS havolasidan foydalaning.'
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/landing">
            <AnjurLogo subtitle="Kirish interfeysi preview" />
          </Link>
          <div className="flex items-center gap-3 text-xs font-medium">
            <Link href="/register" className="text-muted-foreground hover:text-foreground">
              Ro‘yxatdan o‘tish
            </Link>
            <Link href="/landing" className="text-primary hover:underline">
              Landing sahifa
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <DemoNoticeBanner
          title="Bu ishlab chiqarish login sahifasi emas"
          description="AnjurXKassa SaaS backend autentifikatsiyasi keyinroq ulanadi. Ushbu sahifa faqat dizayn ko‘rinishi va preview panellarga tez o‘tish uchun yaratilgan."
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handlePreviewSubmit}
            className="space-y-5 rounded-xl border border-border bg-card p-6 sm:p-8 lg:col-span-6"
          >
            <div className="space-y-1">
              <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
                AnjurXKassa ga kirish
              </h1>
              <p className="text-sm text-muted-foreground">
                SaaS kabinet interfeysi namunasi (autentifikatsiya ulanmagan).
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="saas-email">Elektron pochta yoki login</Label>
              <Input
                id="saas-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="egasi@biznes.uz"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="saas-password">Parol</Label>
              <Input
                id="saas-password"
                type="password"
                disabled
                placeholder="Backend ulanganida faollashadi"
              />
              <p className="text-[11px] text-muted-foreground">
                Parol kiritish xavfsizlik sababli preview rejimida o‘chirib qo‘yilgan.
              </p>
            </div>

            {notice ? (
              <p className="rounded-lg border border-border bg-muted/40 p-3 text-xs leading-relaxed text-foreground">
                {notice}
              </p>
            ) : null}

            <Button type="submit" className="w-full">
              Kirish (faqat preview xabari)
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <span>Yangi biznesmisiz?</span>
              <Link href="/register" className="font-medium text-primary hover:underline">
                Ro‘yxatdan o‘tish →
              </Link>
            </div>
          </form>

          <div className="space-y-3 lg:col-span-6">
            <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Preview panellarga o‘tish
            </h2>

            <Link
              href="/business"
              className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted/40"
            >
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-foreground">
                    Biznes egasi kabineti
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    ARTPRINT namunasi: moliyaviy ko‘rinish, modullarni yoqish/o‘chirish,
                    xodimlar va obuna tarixi.
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>

            <Link
              href="/platform"
              className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted/40"
            >
              <div className="flex items-start gap-3">
                <Shield className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-foreground">
                    Platforma Super Admin
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Bizneslar, foydalanuvchilar, obunalar, qo‘lda to‘lovlar va platforma
                    sozlamalari preview.
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>

            <Link
              href="/login"
              className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:bg-muted/40"
            >
              <div className="flex items-start gap-3">
                <Store className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-foreground">
                    Mavjud ARTPRINT POS ga kirish
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Asosiy ishlayotgan Firebase Authentication login sahifasi (o‘zgartirilmagan).
                  </p>
                </div>
              </div>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
