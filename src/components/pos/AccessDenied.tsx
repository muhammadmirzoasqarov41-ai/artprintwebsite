"use client";

import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function AccessDenied({
  title = "Ruxsat cheklangan",
  message = "Sizning lavozimingiz ushbu bo'limni ko'rish yoki tahrirlash huquqiga ega emas.",
}: {
  title?: string;
  message?: string;
}) {
  return (
    <div className="max-w-lg mx-auto mt-12 bg-card border border-border rounded-xl p-8 text-center shadow-sm">
      <div className="h-12 w-12 rounded-full bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/60 flex items-center justify-center mx-auto mb-4">
        <ShieldAlert className="h-6 w-6 text-red-600 dark:text-red-400" />
      </div>
      <h2 className="text-lg font-bold text-foreground mb-2">{title}</h2>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed">{message}</p>
      <Button asChild variant="outline">
        <Link href="/">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Boshqaruv paneliga qaytish
        </Link>
      </Button>
    </div>
  );
}
