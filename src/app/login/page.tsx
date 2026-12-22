"use client";

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Eye, EyeOff } from 'lucide-react';
import { ArtprintLoadingScreen, CatLoader } from '@/components/pos/CatLoader';
import { auth, isFirebaseConfigured } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { ArtprintLogo } from '@/components/pos/ArtprintLogo';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  isValidUsername,
  mapAuthErrorUz,
  normalizeUsername,
  usernameToAuthEmail,
} from '@/lib/authUtils';

type LoginStage = 'idle' | 'checking' | 'signing_in' | 'redirecting';

const LOGIN_STAGE_LABELS: Record<Exclude<LoginStage, 'idle'>, { label: string; sublabel: string }> = {
  checking: {
    label: 'Tekshirilmoqda',
    sublabel: "Login ma'lumotlari xavfsizlik nazoratidan o'tkazilmoqda",
  },
  signing_in: {
    label: 'Tizimga kirilmoqda',
    sublabel: 'Hisobingiz tasdiqlanmoqda, iltimos kuting',
  },
  redirecting: {
    label: 'Kirish tasdiqlandi',
    sublabel: 'ARTPRINT boshqaruv paneli ochilmoqda',
  },
};

export default function LoginPage() {
  const router = useRouter();
  const { user, businessId, loading, authReady, deactivatedNotice, clearDeactivatedNotice } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginStage, setLoginStage] = useState<LoginStage>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const busy = loginStage !== 'idle';

  useEffect(() => {
    if (authReady && !loading && user && businessId) {
      setLoginStage('redirecting');
      router.replace('/');
    }
  }, [authReady, loading, user, businessId, router]);

  useEffect(() => {
    if (deactivatedNotice) {
      setLoginStage('idle');
      setErrorMessage(deactivatedNotice);
      clearDeactivatedNotice();
    }
  }, [deactivatedNotice, clearDeactivatedNotice]);

  // Safety reset if auth resolved without an active user after a redirecting state
  useEffect(() => {
    if (authReady && !loading && !user && loginStage === 'redirecting') {
      setLoginStage('idle');
    }
  }, [authReady, loading, user, loginStage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMessage(null);

    const cleanUsername = normalizeUsername(username);
    if (!isValidUsername(cleanUsername)) {
      setErrorMessage("Loginni to'g'ri kiriting (kamida 3 ta lotin harf yoki raqam).");
      return;
    }
    if (!password) {
      setErrorMessage('Parolni kiriting.');
      return;
    }
    if (!isFirebaseConfigured || !auth) {
      setErrorMessage("Autentifikatsiya tizimi sozlanmagan.");
      return;
    }

    setLoginStage('checking');
    try {
      // Server-side brute-force rate limit check
      const guardRes = await fetch('/api/auth/login-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'check', username: cleanUsername }),
      }).catch(() => null);

      if (guardRes && guardRes.status === 429) {
        const guardData = await guardRes.json().catch(() => null);
        setErrorMessage(
          guardData?.message || "Juda ko'p noto'g'ri urinish. Birozdan so'ng qayta urinib ko'ring."
        );
        setLoginStage('idle');
        return;
      }

      setLoginStage('signing_in');
      const authEmail = usernameToAuthEmail(cleanUsername);
      await signInWithEmailAndPassword(auth, authEmail, password);

      // Keep loading overlay active until AuthContext hydrates and redirects to '/'
      setLoginStage('redirecting');

      await fetch('/api/auth/login-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', username: cleanUsername }),
      }).catch(() => {});
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
          ? err.code
          : undefined;

      const failRes = await fetch('/api/auth/login-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'fail', username: cleanUsername }),
      }).catch(() => null);

      if (failRes && failRes.status === 429) {
        const failData = await failRes.json().catch(() => null);
        setErrorMessage(
          failData?.message || "Juda ko'p noto'g'ri urinish. Hisob 15 daqiqaga vaqtincha bloklandi."
        );
      } else {
        setErrorMessage(mapAuthErrorUz(code));
      }
      setLoginStage('idle');
    }
  };

  if (loading && !authReady) {
    return (
      <ArtprintLoadingScreen
        label="Yuklanmoqda"
        sublabel="Sessiya holati tekshirilmoqda"
      />
    );
  }

  const stageCopy = loginStage !== 'idle' ? LOGIN_STAGE_LABELS[loginStage] : null;

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 flex items-center justify-center px-4 py-10">
      {/* Subtle creative CMYK ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-28 -left-28 h-80 w-80 rounded-full bg-cyan-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-28 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="relative w-full max-w-[380px] bg-white border border-slate-200 rounded-2xl shadow-lg p-8 overflow-hidden">
        <div className="flex justify-center mb-8">
          <ArtprintLogo darkText />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="login-username" className="text-sm font-medium text-slate-800">
              Login
            </Label>
            <Input
              id="login-username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={busy}
              className="h-11 bg-white border-slate-300 text-slate-900 focus-visible:ring-slate-900"
              placeholder="Foydalanuvchi nomi"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password" className="text-sm font-medium text-slate-800">
              Parol
            </Label>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
                className="h-11 pr-11 bg-white border-slate-300 text-slate-900 focus-visible:ring-slate-900"
                placeholder="Parol"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={busy}
                className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors disabled:opacity-50"
                aria-label={showPassword ? 'Parolni yashirish' : "Parolni ko'rsatish"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {errorMessage}
            </div>
          )}

          <Button
            type="submit"
            disabled={busy}
            className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-semibold mt-2 gap-2"
          >
            {busy ? (
              <>
                <CatLoader size="xs" />
                <span>{stageCopy?.label || 'Kirilmoqda'}...</span>
              </>
            ) : (
              'Kirish'
            )}
          </Button>
        </form>

        {/* Smooth creative loading overlay so login never feels frozen */}
        {busy && stageCopy && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-white/95 backdrop-blur-sm p-6"
            style={{ animation: 'ap-fade-in 180ms ease-out both' }}
          >
            <CatLoader
              size="lg"
              label={stageCopy.label}
              sublabel={stageCopy.sublabel}
            />
          </div>
        )}
      </div>
    </div>
  );
}
