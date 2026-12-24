import type { ReactNode } from 'react';
import { BusinessPreviewProvider } from '@/contexts/BusinessPreviewContext';
import { BusinessShell } from '@/components/saas/BusinessShell';

export default function BusinessLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <BusinessPreviewProvider>
      <BusinessShell>{children}</BusinessShell>
    </BusinessPreviewProvider>
  );
}
