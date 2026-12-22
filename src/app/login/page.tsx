"use client";

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { Eye, EyeOff } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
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

export default function LoginPage() {
  const router = useRouter();
  const { user, businessId, loading, authReady, deactivatedNotice, clearDeactivatedNotice } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (authReady && !loading && user && businessId) {
      router.replace('/');
    }
  }, [authReady, loading, user, businessId, router]);

  useEffect(() => {
    if (deactivatedNotice) {
      setErrorMessage(deactivatedNotice);
      clearDeactivatedNotice();
    }
  }, [deactivatedNotice, clearDeactivatedNotice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

    setSubmitting(true);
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
        setSubmitting(false);
        return;
      }

      const authEmail = usernameToAuthEmail(cleanUsername);
      await signInWithEmailAndPassword(auth, authEmail, password);

      await fetch('/api/auth/login-guard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', username: cleanUsername }),
      }).catch(() => {});
    } catch (err: any) {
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
        setErrorMessage(mapAuthErrorUz(err?.code));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <CatLoader size="lg" label="Yuklanmoqda..." />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-[380px] bg-white border border-slate-200 rounded-xl shadow-sm p-8">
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
              disabled={submitting}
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
                disabled={submitting}
                className="h-11 pr-11 bg-white border-slate-300 text-slate-900 focus-visible:ring-slate-900"
                placeholder="Parol"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors"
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
            disabled={submitting}
            className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white font-semibold mt-2"
          >
            {submitting ? <CatLoader size="xs" /> : 'Kirish'}
          </Button>
        </form>
      </div>
    </div>
  );
}
