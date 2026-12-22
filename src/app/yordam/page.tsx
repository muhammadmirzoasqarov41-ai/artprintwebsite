"use client";

import * as React from 'react';
import { HelpCircle, Send, ShieldCheck, Users, ClipboardList, ArrowDownLeft, MessageSquare } from 'lucide-react';
import { AppShell } from '@/components/pos/AppShell';
import { usePosData } from '@/contexts/PosDataContext';
import { ROLE_LABELS } from '@/types';

export default function HelpPage() {
  const { role, isSuperAdmin, isBoss } = usePosData();

  return (
    <AppShell title="Yordam">
      <div className="max-w-3xl space-y-5">
        {/* Support / Telegram Contact Card */}
        <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <HelpCircle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-foreground">Texnik yordam va aloqa</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Tizimdan foydalanishda savollar, takliflar yoki texnik muammolar yuzaga kelsa, biz bilan
                Telegram orqali tezkor bog&apos;lanishingiz mumkin.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <a
              href="https://t.me/usafes"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 h-11 px-5 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <Send className="h-4 w-4" />
              Telegram: @usafes
            </a>
            <span className="text-xs text-muted-foreground">
              Sizning joriy lavozimingiz: <strong className="text-foreground">{ROLE_LABELS[role]}</strong>
            </span>
          </div>
        </section>

        {/* Quick Role Guide */}
        <section className="bg-card border border-border rounded-xl shadow-sm p-6 space-y-4">
          <h3 className="text-base font-bold text-foreground">Qisqa yo&apos;riqnoma</h3>

          <div className="divide-y divide-border text-sm">
            {isSuperAdmin && (
              <>
                <div className="py-3 flex items-start gap-3">
                  <Users className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-foreground">Foydalanuvchilarni boshqarish</div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Boss va xodim hisoblarini yarating, holatini (Faol / Faol emas) boshqaring va oxirgi kirish vaqtlarini kuzating.
                    </p>
                  </div>
                </div>
                <div className="py-3 flex items-start gap-3">
                  <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-foreground">Audit jurnali va nazorat</div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Barcha foydalanuvchilarning tizimdagi harakatlarini &quot;Audit jurnali&quot; bo&apos;limida real vaqtda kuzatishingiz mumkin.
                    </p>
                  </div>
                </div>
              </>
            )}

            {isBoss && (
              <>
                <div className="py-3 flex items-start gap-3">
                  <ArrowDownLeft className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-foreground">Kirim va chiqim kiritish</div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Kirim oynasida summani kiritib &quot;Saqlash va chek&quot; (yashil) yoki oddiy &quot;Saqlash&quot; tugmasidan foydalaning.
                      Chiqim oynasida summani va ixtiyoriy izohni kiritish yetarli.
                    </p>
                  </div>
                </div>
                <div className="py-3 flex items-start gap-3">
                  <MessageSquare className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-foreground">Xodimlarga pop-up xabar yuborish</div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Yuqori paneldagi &quot;Xabar yuborish&quot; tugmasi orqali barcha yoki tanlangan xodimga xabar yuboring.
                      Yuborilgan xabar xodimlar ekranida pop-up bo&apos;lib chiqadi va 4 soat davomida aktiv turadi.
                    </p>
                  </div>
                </div>
              </>
            )}

            {!isSuperAdmin && (
              <div className="py-3 flex items-start gap-3">
                <ClipboardList className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-foreground">Kunlik hisobotlar va parol</div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Xodimlar kunlik bajarilgan ishlarini &quot;Ishchilar hisobotlari&quot; bo&apos;limida topshiradilar.
                    Parolingizni istalgan vaqtda &quot;Sozlamalar&quot; sahifasida yangilashingiz mumkin.
                  </p>
                </div>
              </div>
            )}
            {isSuperAdmin && (
              <div className="py-3 flex items-start gap-3">
                <ClipboardList className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-foreground">Profil va xavfsizlik</div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Login va parolingizni istalgan vaqtda &quot;Sozlamalar&quot; bo&apos;limida yangilashingiz mumkin.
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
