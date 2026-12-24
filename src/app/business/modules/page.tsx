'use client';

import { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useBusinessPreview } from '@/contexts/BusinessPreviewContext';
import {
  SAAS_MODULE_KEYS,
  SAAS_MODULE_REGISTRY,
  sanitizeSelectedModules,
  type SaasModuleKey,
} from '@/lib/saas/modules';
import { BUSINESS_ROLE_LABELS } from '@/lib/saas/roles';

export default function BusinessModulesPage() {
  const { business, saveModules } = useBusinessPreview();
  const [selected, setSelected] = useState<SaasModuleKey[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (business) {
      setSelected([...business.selectedModules]);
    }
  }, [business]);

  if (!business) {
    return <div className="h-64 animate-pulse rounded-xl bg-muted" />;
  }

  const toggleModule = (key: SaasModuleKey) => {
    if (SAAS_MODULE_REGISTRY[key].core) return;
    setSelected((prev) =>
      sanitizeSelectedModules(prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key])
    );
    setFeedback(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const msg = await saveModules(selected);
      setFeedback(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
            Biznes modullari
          </h1>
          <p className="text-sm text-muted-foreground">
            {selected.length} / {SAAS_MODULE_KEYS.length} ta modul faol. O‘zgarishlar chap
            menyu ko‘rinishini darhol yangilaydi.
          </p>
        </div>
        <Button type="button" onClick={handleSave} disabled={saving}>
          {saving ? 'Saqlanmoqda...' : 'O‘zgarishlarni saqlash (namuna)'}
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <span>
          Ixtiyoriy modul o‘chirilganda uning mavjud tranzaksiyalari, mijozlari yoki hisobotlari
          o‘chirib yuborilmaydi. Modul qayta yoqilganda barcha yozuvlar joyida ko‘rinadi.
        </span>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {feedback}
        </div>
      ) : null}

      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {SAAS_MODULE_KEYS.map((key) => {
          const mod = SAAS_MODULE_REGISTRY[key];
          const enabled = mod.core || selected.includes(key);
          return (
            <div
              key={key}
              className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{mod.labelUz}</span>
                  {mod.core ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Lock className="h-3 w-3" />
                      Asosiy (o‘chirilmaydi)
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">{mod.descriptionUz}</p>
                <div className="text-[11px] text-muted-foreground">
                  Ruxsat berilgan rollar:{' '}
                  {mod.allowedRoles.map((r) => BUSINESS_ROLE_LABELS[r]).join(' · ')}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="text-xs font-medium text-muted-foreground">
                  {enabled ? 'Faol' : 'O‘chirilgan'}
                </span>
                <Switch
                  checked={enabled}
                  disabled={mod.core || saving}
                  onCheckedChange={() => toggleModule(key)}
                  aria-label={`${mod.labelUz} modulini yoqish yoki o‘chirish`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
