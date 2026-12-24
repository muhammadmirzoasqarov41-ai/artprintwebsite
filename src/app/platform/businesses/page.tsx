'use client';

import { useEffect, useMemo, useState } from 'react';
import { Lock, Search, SlidersHorizontal } from 'lucide-react';
import { StatusText, statusToTone } from '@/components/saas/StatusText';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  BUSINESS_STATUS_LABELS,
  formatDateUz,
  formatUzs,
  SUBSCRIPTION_STATUS_LABELS,
} from '@/lib/frontend/format';
import { mockPlatformService } from '@/lib/frontend/mockServices';
import type { PreviewBusiness } from '@/lib/frontend/types';
import {
  SAAS_MODULE_KEYS,
  SAAS_MODULE_REGISTRY,
  sanitizeSelectedModules,
  type SaasModuleKey,
} from '@/lib/saas/modules';
import type { BusinessStatus } from '@/lib/saas/roles';
import { cn } from '@/lib/utils';

const FILTER_OPTIONS: { value: 'all' | BusinessStatus; label: string }[] = [
  { value: 'all', label: 'Barchasi' },
  { value: 'active', label: 'Faol' },
  { value: 'pending_setup', label: 'Kutilmoqda' },
  { value: 'suspended', label: 'To‘xtatilgan' },
  { value: 'blocked', label: 'Bloklangan' },
];

export default function PlatformBusinessesPage() {
  const [businesses, setBusinesses] = useState<PreviewBusiness[]>([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BusinessStatus>('all');
  const [selected, setSelected] = useState<PreviewBusiness | null>(null);
  const [draftModules, setDraftModules] = useState<SaasModuleKey[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void mockPlatformService.listBusinesses().then(setBusinesses);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return businesses.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.ownerName.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q)
      );
    });
  }, [businesses, query, statusFilter]);

  const openManage = (biz: PreviewBusiness) => {
    setSelected(biz);
    setDraftModules([...biz.selectedModules]);
  };

  const toggleDraftModule = (key: SaasModuleKey) => {
    if (SAAS_MODULE_REGISTRY[key].core) return;
    setDraftModules((prev) =>
      sanitizeSelectedModules(prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key])
    );
  };

  const handleStatusChange = async (biz: PreviewBusiness, nextStatus: BusinessStatus) => {
    setSaving(true);
    try {
      const res = await mockPlatformService.updateBusinessStatus(biz.id, nextStatus);
      setBusinesses((prev) => prev.map((item) => (item.id === biz.id ? res.data : item)));
      setSelected((prev) => (prev && prev.id === biz.id ? res.data : prev));
      setFeedback(res.messageUz);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveModules = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await mockPlatformService.updateBusinessModules(selected.id, draftModules);
      setBusinesses((prev) => prev.map((item) => (item.id === selected.id ? res.data : item)));
      setSelected(res.data);
      setFeedback(res.messageUz);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
          Bizneslarni boshqarish
        </h1>
        <p className="text-sm text-muted-foreground">
          Ro‘yxatdan o‘tgan ijarachi bizneslar holati va ruxsat etilgan modullar preview.
        </p>
      </div>

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-300/70 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {feedback}
        </div>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Biznes, egasi yoki shahar..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Holat bo‘yicha filtr">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStatusFilter(opt.value)}
              className={cn(
                'h-8 rounded-md px-3 text-xs font-medium transition-colors',
                statusFilter === opt.value
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
            <tr>
              <th className="px-5 py-3">Biznes</th>
              <th className="px-5 py-3">Egasi / Aloqa</th>
              <th className="px-5 py-3">Holat</th>
              <th className="px-5 py-3">Obuna</th>
              <th className="px-5 py-3 text-right">Xodimlar</th>
              <th className="px-5 py-3 text-right">Amal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((biz) => (
              <tr key={biz.id} className="hover:bg-muted/20 transition-colors">
                <td className="px-5 py-3.5">
                  <div className="font-medium text-foreground">{biz.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {biz.category} · {biz.city}
                  </div>
                </td>
                <td className="px-5 py-3.5">
                  <div className="text-foreground">{biz.ownerName}</div>
                  <div className="font-mono text-xs text-muted-foreground">{biz.phone}</div>
                </td>
                <td className="px-5 py-3.5">
                  <StatusText
                    label={BUSINESS_STATUS_LABELS[biz.status]}
                    tone={statusToTone(biz.status)}
                  />
                </td>
                <td className="px-5 py-3.5">
                  <div className="text-xs text-foreground">
                    {SUBSCRIPTION_STATUS_LABELS[biz.subscriptionStatus]}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {formatUzs(biz.monthlyPriceUzs)} · {formatDateUz(biz.periodEnd)}
                  </div>
                </td>
                <td className="px-5 py-3.5 text-right font-mono tabular-nums text-foreground">
                  {biz.memberCount}
                </td>
                <td className="px-5 py-3.5 text-right">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openManage(biz)}
                  >
                    <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
                    Boshqarish
                  </Button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-sm text-muted-foreground">
                  Hech qanday biznes topilmadi.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[88vh] max-w-xl overflow-y-auto">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>
                  {selected.ownerName} · {selected.city} · Simulyatsiya rejimi (bazaga yozilmaydi)
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-5">
                <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Joriy holat</span>
                    <StatusText
                      label={BUSINESS_STATUS_LABELS[selected.status]}
                      tone={statusToTone(selected.status)}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={selected.status === 'active' ? 'default' : 'outline'}
                      disabled={saving}
                      onClick={() => handleStatusChange(selected, 'active')}
                    >
                      Faollashtirish
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={saving}
                      onClick={() => handleStatusChange(selected, 'suspended')}
                    >
                      To‘xtatish
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={saving}
                      onClick={() => handleStatusChange(selected, 'blocked')}
                    >
                      Bloklash
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-sm font-semibold text-foreground">
                    Ruxsat etilgan modullar ({draftModules.length} ta)
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Modul o‘chirilsa ham biznesning avvalgi moliyaviy ma‘lumotlari saqlanib qoladi.
                  </p>
                  <div className="divide-y divide-border rounded-lg border border-border">
                    {SAAS_MODULE_KEYS.map((key) => {
                      const def = SAAS_MODULE_REGISTRY[key];
                      const enabled = def.core || draftModules.includes(key);
                      return (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                              <span>{def.labelUz}</span>
                              {def.core ? (
                                <Lock className="h-3 w-3 text-muted-foreground" />
                              ) : null}
                            </div>
                          </div>
                          <Switch
                            checked={enabled}
                            disabled={def.core || saving}
                            onCheckedChange={() => toggleDraftModule(key)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSelected(null)}>
                  Yopish
                </Button>
                <Button type="button" onClick={handleSaveModules} disabled={saving}>
                  Modullarni saqlash (namuna)
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
