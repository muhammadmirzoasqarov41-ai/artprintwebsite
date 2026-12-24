'use client';

import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { formatDateTimeUz, formatUzs } from '@/lib/frontend/format';
import { mockPlatformService } from '@/lib/frontend/mockServices';
import type {
  PreviewAnnouncement,
  PreviewAuditEvent,
  PreviewPlatformSettings,
} from '@/lib/frontend/types';

export default function PlatformSettingsPage() {
  const [settings, setSettings] = useState<PreviewPlatformSettings | null>(null);
  const [audits, setAudits] = useState<PreviewAuditEvent[]>([]);
  const [announcements, setAnnouncements] = useState<PreviewAnnouncement[]>([]);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void Promise.all([
      mockPlatformService.getSettings(),
      mockPlatformService.listAuditEvents(),
      mockPlatformService.listAnnouncements(),
    ]).then(([s, a, n]) => {
      setSettings(s);
      setAudits(a);
      setAnnouncements(n);
    });
  }, []);

  if (!settings) {
    return <div className="h-64 animate-pulse rounded-xl bg-muted" />;
  }

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await mockPlatformService.updateSettings(settings);
      setSettings(res.data);
      const updatedAudits = await mockPlatformService.listAuditEvents();
      setAudits(updatedAudits);
      setFeedback(res.messageUz);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (annTitle.trim().length < 3 || annBody.trim().length < 5) return;
    setSaving(true);
    try {
      const res = await mockPlatformService.createAnnouncement(annTitle, annBody, 'all');
      setAnnouncements((prev) => [res.data, ...prev]);
      const updatedAudits = await mockPlatformService.listAuditEvents();
      setAudits(updatedAudits);
      setAnnTitle('');
      setAnnBody('');
      setFeedback(res.messageUz);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-headline text-2xl font-bold tracking-tight text-foreground">
          Platforma sozlamalari va audit
        </h1>
        <p className="text-sm text-muted-foreground">
          Asosiy parametrlar, bizneslarga e‘lon yuborish namunasi va platforma audit jurnali.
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

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveSettings}
          className="space-y-4 rounded-xl border border-border bg-card p-5 lg:col-span-7"
        >
          <h2 className="text-sm font-semibold text-foreground">Umumiy parametrlar</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pf-name">Platforma nomi</Label>
              <Input
                id="pf-name"
                value={settings.platformName}
                onChange={(e) => setSettings({ ...settings, platformName: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-min">Minimal oylik narx (so&apos;m)</Label>
              <Input
                id="pf-min"
                disabled
                value={formatUzs(settings.minMonthlyPriceUzs)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-phone">Yordam telefoni</Label>
              <Input
                id="pf-phone"
                value={settings.supportPhone}
                onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-email">Yordam email</Label>
              <Input
                id="pf-email"
                value={settings.supportEmail}
                onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
              />
            </div>
          </div>

          <div className="divide-y divide-border rounded-lg border border-border">
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <div>
                <div className="text-sm font-medium text-foreground">
                  Yangi biznes ro‘yxatdan o‘tishi
                </div>
                <div className="text-xs text-muted-foreground">
                  Preview rejimida ro‘yxatdan o‘tish formasini boshqarish
                </div>
              </div>
              <Switch
                checked={settings.allowNewRegistrations}
                onCheckedChange={(checked) =>
                  setSettings({ ...settings, allowNewRegistrations: checked })
                }
              />
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-3">
              <div>
                <div className="text-sm font-medium text-foreground">Texnik xizmat rejimi</div>
                <div className="text-xs text-muted-foreground">
                  Faqat simulyatsiya — ishlayotgan POS ga ta‘sir qilmaydi
                </div>
              </div>
              <Switch
                checked={settings.maintenanceMode}
                onCheckedChange={(checked) => setSettings({ ...settings, maintenanceMode: checked })}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              Saqlash (namuna)
            </Button>
          </div>
        </form>

        <form
          onSubmit={handleCreateAnnouncement}
          className="space-y-4 rounded-xl border border-border bg-card p-5 lg:col-span-5"
        >
          <h2 className="text-sm font-semibold text-foreground">E‘lon qo‘shish (namuna)</h2>
          <div className="space-y-1.5">
            <Label htmlFor="ann-title">Sarlavha</Label>
            <Input
              id="ann-title"
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Masalan: Tizim yangilanishi"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ann-body">Matn</Label>
            <Textarea
              id="ann-body"
              rows={3}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder="Barcha bizneslarga ko‘rinadigan xabar..."
            />
          </div>
          <Button type="submit" variant="outline" disabled={saving}>
            E‘lon yaratish (namuna)
          </Button>

          <div className="divide-y divide-border border-t border-border pt-2">
            {announcements.map((ann) => (
              <div key={ann.id} className="space-y-1 py-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-foreground">{ann.title}</span>
                  <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                    {formatDateTimeUz(ann.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{ann.body}</p>
              </div>
            ))}
          </div>
        </form>
      </div>

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-semibold text-foreground">Platforma audit jurnali (namuna)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3">Sana</th>
                <th className="px-5 py-3">Bajaruvchi</th>
                <th className="px-5 py-3">Obyekt</th>
                <th className="px-5 py-3">Tavsif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {audits.map((event) => (
                <tr key={event.id} className="hover:bg-muted/20 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateTimeUz(event.createdAt)}
                  </td>
                  <td className="px-5 py-3 text-foreground whitespace-nowrap">{event.actorName}</td>
                  <td className="px-5 py-3 font-medium text-foreground whitespace-nowrap">
                    {event.target}
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">{event.summaryUz}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
