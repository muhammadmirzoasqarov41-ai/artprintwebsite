"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArtprintLoadingScreen } from '@/components/pos/CatLoader';

export default function ProfileRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/sozlamalar');
  }, [router]);

  return (
    <ArtprintLoadingScreen
      label="Yuklanmoqda"
      sublabel="Sozlamalar sahifasiga yo'naltirilmoqda"
    />
  );
}