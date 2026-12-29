"use client";

import * as React from 'react';
import { Save, Plus, Trash2, Sun, Moon, Camera, Download, KeyRound, ShieldAlert, Eye, EyeOff, RefreshCw, CheckCircle2 } from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { AppShell } from '@/components/pos/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { auth, db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { usePosData } from '@/contexts/PosDataContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useAlert } from '@/contexts/AlertContext';
import { formatUzs, parseStrictIntUzs, toIntUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { ROLE_LABELS, type ReconciliationResult } from '@/types';

import { isValidPassword, mapAuthErrorUz } from '@/lib/authUtils';

const MAX_IMAGE_BYTES = 700_000;

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string') {
    return err.code;
  }
  return undefined;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string' && err.message) {
    return err.message;
  }
  return fallback;
}

export default function SettingsPage() {
  const { user, businessId, userPreferences, setUser, setUserPreferences, role, changeOwnPassword, changeOwnUsername } = useAuth();
  const {
    business,
    isSuperAdmin,
    summary,
    ledgerAggregate,
    ledgerInitialized,
    ledgerReconciling,
    reconcileLedger,
    updateBusinessSettings,
    legacyCount,
    importLegacyTransactions,
  } = usePosData();
  const [reconcileResult, setReconcileResult] = React.useState<ReconciliationResult | null>(null);
  const { mode, toggleMode } = useTheme();
  const { success, error, warning } = useAlert();

  // Personal profile
  const [displayName, setDisplayName] = React.useState('');
  const [avatarLoading, setAvatarLoading] = React.useState(false);
  const [profileSaving, setProfileSaving] = React.useState(false);

  // Security: password & username change
  const [curPw, setCurPw] = React.useState('');
  const [nextPw, setNextPw] = React.useState('');
  const [confirmPw, setConfirmPw] = React.useState('');
  const [showPw, setShowPw] = React.useState(false);
  const [pwSaving, setPwSaving] = React.useState(false);

  const [newUsername, setNewUsername] = React.useState('');
  const [usernamePw, setUsernamePw] = React.useState('');
  const [usernameSaving, setUsernameSaving] = React.useState(false);

  // Business settings (Super Admin only)
  const [bizName, setBizName] = React.useState('ARTPRINT');
  const [bizPhone, setBizPhone] = React.useState('');
  const [bizAddress, setBizAddress] = React.useState('');
  const [openingCashRaw, setOpeningCashRaw] = React.useState('0');
  const [openingBankRaw, setOpeningBankRaw] = React.useState('0');
  const [incomeCats, setIncomeCats] = React.useState<string[]>([]);
  const [expenseCats, setExpenseCats] = React.useState<string[]>([]);
  const [newIncomeCat, setNewIncomeCat] = React.useState('');
  const [newExpenseCat, setNewExpenseCat] = React.useState('');
  const [bizSaving, setBizSaving] = React.useState(false);

  React.useEffect(() => {
    setDisplayName(userPreferences?.displayName || user?.displayName || '');
    setNewUsername(userPreferences?.username || '');
  }, [userPreferences?.displayName, userPreferences?.username, user?.displayName]);

  React.useEffect(() => {
    if (!business) return;
    setBizName(business.name || 'ARTPRINT');
    setBizPhone(business.phone || '');
    setBizAddress(business.address || '');
    setOpeningCashRaw(String(toIntUzs(business.openingCashBalance)));
    setOpeningBankRaw(String(toIntUzs(business.openingBankBalance)));
    setIncomeCats(business.incomeCategories || []);
    setExpenseCats(business.expenseCategories || []);
  }, [business]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = displayName.trim();
    if (!user || !auth.currentUser || !cleanName) return;
    setProfileSaving(true);
    try {
      await updateProfile(auth.currentUser, { displayName: cleanName });
      await setDoc(doc(db, 'users', user.uid), { displayName: cleanName }, { merge: true });
      if (businessId) {
        await setDoc(
          doc(db, 'businesses', businessId, 'members', user.uid),
          { displayName: cleanName },
          { merge: true }
        ).catch(() => {});
      }
      setUser({ ...user, displayName: cleanName });
      setUserPreferences((prev) => (prev ? { ...prev, displayName: cleanName } : prev));
      success("Shaxsiy profil saqlandi.", 'Saqlandi');
    } catch (err: unknown) {
      error(getErrorMessage(err, "Profilni saqlab bo'lmadi."), 'Xatolik');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      warning("Faqat PNG, JPG yoki WEBP rasmlar yuklash mumkin.", "Noto'g'ri fayl");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      warning("Rasm hajmi 700 KB dan oshmasligi kerak.", 'Fayl juda katta');
      return;
    }
    setAvatarLoading(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const uri = reader.result as string;
        await setDoc(doc(db, 'users', user.uid), { profileImageBase64: uri }, { merge: true });
        setUserPreferences((prev) => (prev ? { ...prev, profileImageBase64: uri } : prev));
        success("Profil rasmi yangilandi.", 'Saqlandi');
      } catch (err: unknown) {
        error(getErrorMessage(err, "Rasmni saqlab bo'lmadi."), 'Xatolik');
      } finally {
        setAvatarLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!curPw) {
      error('Joriy parolni kiriting.', 'Xatolik');
      return;
    }
    if (!isValidPassword(nextPw)) {
      error("Yangi parol kamida 8 ta belgidan iborat bo'lsin.", 'Xatolik');
      return;
    }
    if (nextPw !== confirmPw) {
      error("Yangi parol va tasdiqlash paroli mos emas.", 'Xatolik');
      return;
    }
    setPwSaving(true);
    try {
      await changeOwnPassword(curPw, nextPw);
      setCurPw('');
      setNextPw('');
      setConfirmPw('');
      success('Parolingiz muvaffaqiyatli yangilandi.', 'Saqlandi');
    } catch (err: unknown) {
      const code = getErrorCode(err);
      error(code ? mapAuthErrorUz(code) : getErrorMessage(err, "Parolni yangilab bo'lmadi."), 'Xatolik');
    } finally {
      setPwSaving(false);
    }
  };

  const handleChangeUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernamePw) {
      error("Loginni o'zgartirish uchun joriy parolingizni kiriting.", 'Xatolik');
      return;
    }
    setUsernameSaving(true);
    try {
      await changeOwnUsername(usernamePw, newUsername);
      setUsernamePw('');
      success('Foydalanuvchi nomi (Login) muvaffaqiyatli yangilandi.', 'Saqlandi');
    } catch (err: unknown) {
      const code = getErrorCode(err);
      error(code ? mapAuthErrorUz(code) : getErrorMessage(err, "Loginni yangilab bo'lmadi."), 'Xatolik');
    } finally {
      setUsernameSaving(false);
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    const cashParsed = parseStrictIntUzs(openingCashRaw || '0', { nonNegative: true });
    if (!cashParsed.ok) {
      error(`Boshlang'ich naqd balans: ${cashParsed.error}`, 'Xatolik');
      return;
    }
    const bankParsed = parseStrictIntUzs(openingBankRaw || '0', { nonNegative: true });
    if (!bankParsed.ok) {
      error(`Boshlang'ich bank/karta balansi: ${bankParsed.error}`, 'Xatolik');
      return;
    }
    setBizSaving(true);
    try {
      await updateBusinessSettings({
        name: bizName,
        phone: bizPhone,
        address: bizAddress,
        openingCashBalance: cashParsed.value,
        openingBankBalance: bankParsed.value,
        incomeCategories: incomeCats,
        expenseCategories: expenseCats,
      });
    } finally {
      setBizSaving(false);
    }
  };

  const addIncomeCategory = () => {
    const v = newIncomeCat.trim();
    if (!v || incomeCats.includes(v) || incomeCats.length >= 40) return;
    setIncomeCats((prev) => [...prev, v]);
    setNewIncomeCat('');
  };

  const addExpenseCategory = () => {
    const v = newExpenseCat.trim();
    if (!v || expenseCats.includes(v) || expenseCats.length >= 40) return;
    setExpenseCats((prev) => [...prev, v]);
    setNewExpenseCat('');
  };

  const initials = (displayName || user?.email || 'AP').slice(0, 2).toUpperCase();

  return (
    <AppShell title="Sozlamalar">
      <div className="max-w-4xl space-y-5">
        {/* Personal Profile Card */}
        <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
            <div className="flex items-center gap-4">
              <div className="relative group">
                <Avatar className="h-14 w-14 border border-border">
                  <AvatarImage src={userPreferences?.profileImageBase64 || user?.photoURL || undefined} alt={displayName} />
                  <AvatarFallback className="bg-primary/10 text-primary font-bold">{initials}</AvatarFallback>
                </Avatar>
                <label
                  htmlFor="settings-avatar"
                  className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  {avatarLoading ? <CatLoader size="xs" className="text-white" /> : <Camera className="h-4 w-4 text-white" />}
                </label>
                <input id="settings-avatar" type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleAvatarUpload} />
              </div>
              <div>
                <h2 className="text-base font-bold text-foreground">Shaxsiy profil</h2>
                <p className="text-xs text-muted-foreground">
                  {user?.email} · {ROLE_LABELS[role]}
                </p>
                {user?.uid && (
                  <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                    UID: {user.uid}
                  </p>
                )}
              </div>
            </div>

            <Button type="button" variant="outline" size="sm" onClick={toggleMode} className="gap-2">
              {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {mode === 'dark' ? "Yorug' rejim" : "Tungi rejim"}
            </Button>
          </div>

          <form onSubmit={handleSaveProfile} className="flex flex-col sm:flex-row items-end gap-3">
            <div className="space-y-1.5 flex-1 w-full">
              <Label htmlFor="prof-name">Ism-familiya</Label>
              <Input
                id="prof-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={profileSaving} className="gap-2 h-10 bg-primary text-primary-foreground">
              {profileSaving ? <CatLoader size="xs" /> : <Save className="h-4 w-4" />}
              {profileSaving ? 'Saqlanmoqda...' : 'Saqlash'}
            </Button>
          </form>
        </section>

        {/* Password Change Card (All roles) */}
        <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              <div>
                <h2 className="text-base font-bold text-foreground">Parolni o&apos;zgartirish</h2>
                <p className="text-xs text-muted-foreground">Hisobingiz xavfsizligi uchun kuchli paroldan foydalaning.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showPw ? 'Yashirish' : "Ko'rsatish"}
            </button>
          </div>
          <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="st-cur-pw">Joriy parol</Label>
              <Input
                id="st-cur-pw"
                type={showPw ? 'text' : 'password'}
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-new-pw">Yangi parol (min 8)</Label>
              <Input
                id="st-new-pw"
                type={showPw ? 'text' : 'password'}
                value={nextPw}
                onChange={(e) => setNextPw(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-conf-pw">Tasdiqlash</Label>
              <Input
                id="st-conf-pw"
                type={showPw ? 'text' : 'password'}
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <div className="sm:col-span-3 flex justify-end pt-1">
              <Button type="submit" disabled={pwSaving} className="gap-2">
                {pwSaving ? <CatLoader size="xs" /> : <KeyRound className="h-4 w-4" />}
                Parolni yangilash
              </Button>
            </div>
          </form>
        </section>

        {/* Super Admin Username Change Card */}
        {isSuperAdmin && (
          <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-4">
            <div className="border-b border-border pb-3">
              <h2 className="text-base font-bold text-foreground">Super Admin loginini o&apos;zgartirish</h2>
              <p className="text-xs text-muted-foreground">
                Joriy login: <strong className="font-mono text-foreground">{userPreferences?.username || 'admin'}</strong>
              </p>
            </div>
            <form onSubmit={handleChangeUsername} className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="st-new-user">Yangi login (3–32 belgi)</Label>
                <Input
                  id="st-new-user"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  autoCapitalize="none"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="st-user-pw">Joriy parol (tasdiqlash uchun)</Label>
                <Input
                  id="st-user-pw"
                  type="password"
                  value={usernamePw}
                  onChange={(e) => setUsernamePw(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" variant="outline" disabled={usernameSaving}>
                  {usernameSaving ? <CatLoader size="xs" /> : "Loginni o'zgartirish"}
                </Button>
              </div>
            </form>
          </section>
        )}

        {/* Legacy SpendSense Migration Banner */}
        {isSuperAdmin && legacyCount > 0 && (
          <section className="bg-card border border-border rounded-xl shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-foreground">Eski yozuvlarni ko&apos;chirish</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Avvalgi tizimdan {legacyCount} ta yozuv topildi. Ularni ARTPRINT tranzaksiyalariga import qilishingiz mumkin.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => importLegacyTransactions()} className="gap-2">
              <Download className="h-4 w-4" />
              Import qilish
            </Button>
          </section>
        )}

        {/* Super Admin Business & Accounting Settings */}
        {isSuperAdmin && (
          <form onSubmit={handleSaveBusiness} className="space-y-5">
            <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-5">
              <div className="border-b border-border pb-3">
                <h2 className="text-base font-bold text-foreground">Korxona ma&apos;lumotlari va chek rekvizitlari</h2>
                <p className="text-xs text-muted-foreground">
                  Ushbu ma&apos;lumotlar termal va A4 cheklarda aks etadi.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="biz-name">Korxona nomi</Label>
                  <Input id="biz-name" value={bizName} onChange={(e) => setBizName(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="biz-phone">Telefon raqami</Label>
                  <Input id="biz-phone" value={bizPhone} onChange={(e) => setBizPhone(e.target.value)} placeholder="+998 90 000 00 00" />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="biz-addr">Manzil</Label>
                  <Input id="biz-addr" value={bizAddress} onChange={(e) => setBizAddress(e.target.value)} placeholder="Toshkent sh., ..." />
                </div>
              </div>
            </section>

            {/* Opening Balances */}
            <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-4">
              <div className="border-b border-border pb-3">
                <h2 className="text-base font-bold text-foreground">Boshlang&apos;ich kassa balanslari (UZS)</h2>
                <p className="text-xs text-muted-foreground">
                  Naqd kassa = Boshlang&apos;ich naqd + Naqd kirim − Naqd chiqim ± O&apos;tkazmalar.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="open-cash">Boshlang&apos;ich naqd kassa (UZS)</Label>
                  <Input
                    id="open-cash"
                    type="text"
                    inputMode="numeric"
                    value={openingCashRaw}
                    onChange={(e) => setOpeningCashRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="font-mono tabular-nums"
                  />
                  <div className="text-[11px] text-muted-foreground font-mono">
                    Hozirgi naqd kassa: {formatUzs(summary.cashBalance)}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="open-bank">Boshlang&apos;ich bank / karta balansi (UZS)</Label>
                  <Input
                    id="open-bank"
                    type="text"
                    inputMode="numeric"
                    value={openingBankRaw}
                    onChange={(e) => setOpeningBankRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="font-mono tabular-nums"
                  />
                  <div className="text-[11px] text-muted-foreground font-mono">
                    Hozirgi bank/karta: {formatUzs(summary.bankBalance)}
                  </div>
                </div>
              </div>
            </section>

            {/* Categories Management */}
            <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-5">
              <div className="border-b border-border pb-3">
                <h2 className="text-base font-bold text-foreground">Kirim va chiqim toifalari</h2>
                <p className="text-xs text-muted-foreground">
                  Poligrafiya va reklama biznesingizga mos toifalarni boshqaring.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Income Categories */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    Kirim toifalari
                  </h3>
                  <div className="flex gap-2">
                    <Input
                      value={newIncomeCat}
                      onChange={(e) => setNewIncomeCat(e.target.value)}
                      placeholder="Yangi kirim toifasi..."
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addIncomeCategory();
                        }
                      }}
                    />
                    <Button type="button" variant="outline" size="icon" onClick={addIncomeCategory}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="divide-y divide-border border border-border rounded-lg max-h-60 overflow-y-auto">
                    {incomeCats.map((cat) => (
                      <div key={cat} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span>{cat}</span>
                        <button
                          type="button"
                          onClick={() => setIncomeCats((prev) => prev.filter((c) => c !== cat))}
                          className="p-1 text-muted-foreground hover:text-red-600"
                          title="O'chirish"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Expense Categories */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
                    Xarajat toifalari
                  </h3>
                  <div className="flex gap-2">
                    <Input
                      value={newExpenseCat}
                      onChange={(e) => setNewExpenseCat(e.target.value)}
                      placeholder="Yangi xarajat toifasi..."
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addExpenseCategory();
                        }
                      }}
                    />
                    <Button type="button" variant="outline" size="icon" onClick={addExpenseCategory}>
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="divide-y divide-border border border-border rounded-lg max-h-60 overflow-y-auto">
                    {expenseCats.map((cat) => (
                      <div key={cat} className="flex items-center justify-between px-3 py-2 text-sm">
                        <span>{cat}</span>
                        <button
                          type="button"
                          onClick={() => setExpenseCats((prev) => prev.filter((c) => c !== cat))}
                          className="p-1 text-muted-foreground hover:text-red-600"
                          title="O'chirish"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-3 border-t border-border">
                <Button type="submit" disabled={bizSaving} className="gap-2 bg-primary text-primary-foreground">
                  {bizSaving ? <CatLoader size="xs" /> : <Save className="h-4 w-4" />}
                  {bizSaving ? 'Saqlanmoqda...' : 'Korxona sozlamalarini saqlash'}
                </Button>
              </div>
            </section>

            {/* Atomic Ledger Reconciliation Panel (Super Admin only) */}
            <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                <div>
                  <h2 className="text-base font-bold text-foreground">Moliyaviy balans registri va solishtirish</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Minglab tranzaksiyalarda ham tezkor va aniq O(1) balans hisobini ta&apos;minlovchi atomar registr.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border ${
                    ledgerInitialized
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900'
                      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900'
                  }`}
                >
                  {ledgerInitialized && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {ledgerInitialized ? 'Faol (sinxron)' : 'Hali ishga tushirilmagan'}
                </span>
              </div>

              {ledgerInitialized && ledgerAggregate && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg border border-border bg-muted/30 p-3">
                    <div className="text-muted-foreground">Jami yozuvlar</div>
                    <div className="font-mono font-bold text-sm text-foreground mt-0.5 tabular-nums">
                      {ledgerAggregate.totalCount.toLocaleString('ru-RU')} ta
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Tasdiqlangan: {ledgerAggregate.confirmedCount.toLocaleString('ru-RU')} · Bekor: {ledgerAggregate.cancelledCount.toLocaleString('ru-RU')}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 p-3">
                    <div className="text-muted-foreground">Kirim / Chiqim</div>
                    <div className="font-mono font-semibold text-emerald-600 mt-0.5 tabular-nums">
                      +{formatUzs(ledgerAggregate.totalIncome)}
                    </div>
                    <div className="font-mono font-semibold text-red-600 tabular-nums">
                      −{formatUzs(ledgerAggregate.totalExpense)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-muted/30 p-3">
                    <div className="text-muted-foreground">Oxirgi solishtirish</div>
                    <div className="font-mono font-medium text-foreground mt-0.5">
                      {ledgerAggregate.lastReconciledAt ? formatDateTimeUz(ledgerAggregate.lastReconciledAt) : '—'}
                    </div>
                    {(ledgerAggregate.missingPaymentMethodCount ?? 0) > 0 && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 font-medium">
                        Eski to&apos;lov turi yo&apos;q: {(ledgerAggregate.missingPaymentMethodCount ?? 0).toLocaleString('ru-RU')} ta
                      </div>
                    )}
                  </div>
                </div>
              )}

              {reconcileResult && (
                <div
                  className={`rounded-lg border p-3 text-xs ${
                    reconcileResult.matches
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-900 dark:text-emerald-200'
                      : 'bg-red-50/70 border-red-200 text-red-900 dark:bg-red-950/30 dark:border-red-900 dark:text-red-200'
                  }`}
                >
                  <div className="font-semibold">
                    {reconcileResult.matches
                      ? `Tasdiqlandi: ${reconcileResult.transactionCount.toLocaleString('ru-RU')} ta tranzaksiya balans registri bilan 100% mos.`
                      : `Tafovut topildi: ${reconcileResult.diffs.length} ta maydon mos emas (${reconcileResult.transactionCount.toLocaleString('ru-RU')} ta yozuv tekshirildi).`}
                  </div>
                  {!reconcileResult.matches && reconcileResult.diffs.length > 0 && (
                    <ul className="mt-1.5 space-y-0.5 font-mono">
                      {reconcileResult.diffs.slice(0, 6).map((d) => (
                        <li key={d.field}>
                          {d.field}: kutilgan {d.expected.toLocaleString('ru-RU')} / bazada {d.actual.toLocaleString('ru-RU')}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={ledgerReconciling}
                  onClick={async () => {
                    const res = await reconcileLedger(false);
                    if (res) setReconcileResult(res);
                  }}
                  className="gap-2"
                >
                  {ledgerReconciling ? <CatLoader size="xs" /> : <RefreshCw className="h-4 w-4" />}
                  Balansni solishtirish
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={ledgerReconciling}
                  onClick={async () => {
                    const res = await reconcileLedger(true);
                    if (res) setReconcileResult(res);
                  }}
                  className="gap-2"
                >
                  {ledgerInitialized ? 'Qayta hisoblash va tiklash' : 'Tarixdan ishga tushirish'}
                </Button>
              </div>
            </section>

            {/* Starter Tier Security & Migration Notice */}
            <section className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-xl p-5 space-y-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2 font-bold text-sm">
                <ShieldAlert className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                Xavfsizlik arxitekturasi va zaxira nusxa tartibi
              </div>
              <p className="leading-relaxed">
                Ushbu tizim hozirda Google AI Studio boshqaradigan <strong>Starter Tier Firebase</strong> loyihasida
                ishlamoqda. Parollar hech qachon Firestore bazasida saqlanmaydi va barcha ruxsatlar server tomonidagi{' '}
                <strong>Firestore Security Rules</strong> orqali himoyalangan.
              </p>
              <p className="leading-relaxed">
                <strong>Cheklovlar:</strong> Firebase Admin SDK, Custom Claims va server tomonidan token bekor qilish
                (revokeRefreshTokens) Starter Tier loyihasida mavjud emas. Zaxira nusxa va tiklash strategiyasi:{' '}
                <code className="font-mono">docs/BACKUP_AND_RECOVERY.md</code>.
              </p>
            </section>
          </form>
        )}
      </div>
    </AppShell>
  );
}
