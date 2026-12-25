'use client';

import dynamic from 'next/dynamic';
import { LaunchLandingPage } from '@/components/landing/LaunchLandingPage';
import { useAuth } from '@/contexts/AuthContext';

const PosDashboardView = dynamic(() => import('@/components/pos/PosDashboardView'), {
  ssr: false,
});

export function HomeRouteEntry() {
  const { user, authReady } = useAuth();

  if (authReady && user) {
    return <PosDashboardView />;
  }

  return <LaunchLandingPage />;
}
