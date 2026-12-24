"use client";

import React, { useState } from 'react';
import { Eye, EyeOff, ShieldAlert, LogOut } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { useAuth } from '@/contexts/AuthContext';
import { ArtprintLogo } from '@/components/pos/ArtprintLogo';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { isValidPassword, mapAuthErrorUz } from '@/lib/authUtils';

export function ForcePasswordChangeGate() {
  const { userPreferences, changeOwnPassword, logout } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!currentPassword) {
      setErrorMsg('Joriy (boshlang‘ich) parolni kiriting.');
      return;
    }
    if (!isValidPassword(newPassword)) {
      setErrorMsg("Yangi parol kamida 8 ta belgidan iborat bo'lishi kerak.");
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMsg("Yangi parol eski paroldan farq qilishi kerak.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Yangi parol va tasdiqlash paroli bir xil emas.");
      return;
    }

    setSaving(true);
    try {
      await changeOwnPassword(currentPassword, newPassword);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
          ? err.code
          : undefined;
      const message =
        err instanceof Error && err.message
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string'
            ? err.message
            : undefined;
      setErrorMsg(code ? mapAuthErrorUz(code) : message || "Parolni yangilab bo'lmadi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-sm p-8">
        <div className="flex justify-center mb-6">
          <ArtprintLogo darkText />
        </div>

        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 mb-6">
          <ShieldAlert className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-amber-900">Parolni almashtirish talab qilinadi</h2>
            <p className="text-xs text-amber-800 leading-relaxed">
              Xavfsizlik uchun <span className="font-semibold">{userPreferences?.username || 'hisobingiz'}</span>{' '}
              boshlang&apos;ich parolini yangi parolga almashtiring. Parol yangilanmaguncha tizim bo&apos;limlari yopiq bo&apos;ladi.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="force-current-pw" className="text-sm font-medium text-slate-800">
              Joriy parol
            </Label>
            <Input
              id="force-current-pw"
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              disabled={saving}
              autoComplete="current-password"
              className="h-10 bg-white border-slate-300"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="force-new-pw" className="text-sm font-medium text-slate-800">
              Yangi parol (kamida 8 ta belgi)
            </Label>
            <Input
              id="force-new-pw"
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              disabled={saving}
              autoComplete="new-password"
              className="h-10 bg-white border-slate-300"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="force-confirm-pw" className="text-sm font-medium text-slate-800">
              Yangi parolni tasdiqlang
            </Label>
            <Input
              id="force-confirm-pw"
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={saving}
              autoComplete="new-password"
              className="h-10 bg-white border-slate-300"
              required
            />
          </div>

          <button
            type="button"
            onClick={() => setShowPasswords((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showPasswords ? 'Parollarni yashirish' : "Parollarni ko'rsatish"}
          </button>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2">
            <Button
              type="submit"
              disabled={saving}
              className="w-full h-10 bg-slate-900 hover:bg-slate-800 text-white font-semibold"
            >
              {saving ? <CatLoader size="xs" /> : 'Parolni saqlash va davom etish'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={logout}
              disabled={saving}
              className="w-full h-9 text-slate-600 hover:text-red-700"
            >
              <LogOut className="h-4 w-4 mr-1.5" />
              Chiqish
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
