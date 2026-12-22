import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { AuthProvider } from '@/contexts/AuthContext';
import { PosDataProvider } from '@/contexts/PosDataContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { AlertProvider } from '@/contexts/AlertContext';
import { FirebaseErrorBoundary } from '@/components/FirebaseErrorBoundary';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ARTPRINT — Moliyaviy boshqaruv tizimi (POS)',
  description:
    'ARTPRINT reklama va poligrafiya biznesi uchun kirim, chiqim, kassa balansi, mijozlar va moliyaviy hisobotlar tizimi.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="uz"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20width='32'%20height='32'%20rx='8'%20fill='%231E3A5F'/%3E%3Cpath%20d='M16%207L24%2024H20.3L18.7%2020.2H13.3L11.7%2024H8L16%207ZM16%2012.7L14.3%2017.2H17.7L16%2012.7Z'%20fill='white'/%3E%3C/svg%3E"
          type="image/svg+xml"
        />
      </head>
      <body className="font-body antialiased min-h-screen bg-background text-foreground">
        <ThemeProvider>
          <AuthProvider>
            <AlertProvider>
              <PosDataProvider>
                <FirebaseErrorBoundary>{children}</FirebaseErrorBoundary>
                <Toaster />
              </PosDataProvider>
            </AlertProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
