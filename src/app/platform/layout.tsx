import type { ReactNode } from 'react';
import { PlatformShell } from '@/components/saas/PlatformShell';

export default function PlatformLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return <PlatformShell>{children}</PlatformShell>;
}
