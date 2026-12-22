"use client";

import * as React from 'react';
import { AppShell } from '@/components/pos/AppShell';
import { AccessDenied } from '@/components/pos/AccessDenied';
import { usePosData } from '@/contexts/PosDataContext';
import { ROLE_LABELS, type UserRole } from '@/types';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { getAuditActionLabel } from '@/lib/auditLabels';

export default function AuditLogsPage() {
  const { auditLogs, canViewAuditLogs } = usePosData();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [actionFilter, setActionFilter] = React.useState('all');
  const [roleFilter, setRoleFilter] = React.useState<'all' | UserRole>('all');

  const uniqueActions = React.useMemo(
    () => Array.from(new Set(auditLogs.map((l) => l.action))).sort(),
    [auditLogs]
  );

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (actionFilter !== 'all' && l.action !== actionFilter) return false;
      if (roleFilter !== 'all' && l.actorRole !== roleFilter) return false;
      if (q) {
        const label = getAuditActionLabel(l.action);
        const hay = `${l.actorName || ''} ${label} ${l.targetType || ''} ${l.targetId || ''} ${JSON.stringify(l.metadata || {})}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, searchQuery, actionFilter, roleFilter]);

  if (!canViewAuditLogs) {
    return (
      <AppShell title="Audit jurnali">
        <AccessDenied message="Audit jurnalini faqat Super Admin ko'rishi mumkin." />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Audit jurnali"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Xodim, amal yoki ID..."
    >
      <div className="space-y-4">
        <section className="bg-card border border-border rounded-xl shadow-sm p-4 flex flex-wrap items-center gap-3">
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="all">Barcha amallar</option>
            {uniqueActions.map((a) => (
              <option key={a} value={a}>
                {getAuditActionLabel(a)}
              </option>
            ))}
          </select>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="all">Barcha lavozimlar</option>
            <option value="super_admin">Super Admin</option>
            <option value="boss">Boss</option>
            <option value="employee">Xodim</option>
          </select>
          <div className="text-xs text-muted-foreground ml-auto">
            Jami: <strong className="text-foreground">{filtered.length}</strong> ta yozuv (o&apos;zgarmas tarix)
          </div>
        </section>

        <section className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4 whitespace-nowrap">Vaqt</th>
                  <th className="py-3 px-4 whitespace-nowrap">Foydalanuvchi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Lavozim</th>
                  <th className="py-3 px-4 whitespace-nowrap">Amal</th>
                  <th className="py-3 px-4">Obyekt / Tafsilot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-muted-foreground text-sm">
                      Audit yozuvlari topilmadi.
                    </td>
                  </tr>
                ) : (
                  filtered.map((l) => (
                    <tr key={l.id} className="hover:bg-muted/30">
                      <td className="py-2.5 px-4 font-mono text-xs text-muted-foreground whitespace-nowrap">
                        {formatDateTimeUz(l.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-foreground whitespace-nowrap">
                        {l.actorName || l.actorUid.slice(0, 8)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {ROLE_LABELS[l.actorRole]}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-xs text-foreground whitespace-nowrap">
                        {getAuditActionLabel(l.action)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-muted-foreground max-w-[320px] truncate">
                        {l.targetType ? `${l.targetType}: ${l.targetId}` : '—'}
                        {l.metadata && Object.keys(l.metadata).length > 0
                          ? ` • ${JSON.stringify(l.metadata)}`
                          : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
