"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { CatLoader } from '@/components/pos/CatLoader';

export default function ProfileRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/sozlamalar');
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <CatLoader size="lg" label="Yuklanmoqda..." />
    </div>
  );
}