"use client";

import * as React from 'react';
import {
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  Pencil,
  MessageSquare,
} from 'lucide-react';
import { CatLoader } from '@/components/pos/CatLoader';
import { AppShell } from '@/components/pos/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { usePosData } from '@/contexts/PosDataContext';
import { REPORT_STATUS_LABELS, type EmployeeReport, type ReportStatus } from '@/types';
import { formatDateTimeUz, toTashkentDateKey } from '@/lib/dateUtils';

const STATUS_BADGE: Record<ReportStatus, string> = {
  yangi: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900',
  korib_chiqilmoqda: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900',
  tasdiqlandi: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900',
  rad_etildi: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900',
};

export default function EmployeeReportsPage() {
  const { user } = useAuth();
  const {
    reports,
    members,
    canReviewReports,
    submitEmployeeReport,
    updateEmployeeReport,
    reviewEmployeeReport,
  } = usePosData();

  const [filterEmployee, setFilterEmployee] = React.useState('all');
  const [filterStatus, setFilterStatus] = React.useState<'all' | ReportStatus>('all');
  const [filterDate, setFilterDate] = React.useState('');

  // Submit / Edit report modal
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingReport, setEditingReport] = React.useState<EmployeeReport | null>(null);
  const [repDate, setRepDate] = React.useState(toTashkentDateKey());
  const [completedWork, setCompletedWork] = React.useState('');
  const [dailyTasks, setDailyTasks] = React.useState('');
  const [note, setNote] = React.useState('');
  const [extraInfo, setExtraInfo] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  // Review modal (Boss & Super Admin)
  const [reviewing, setReviewing] = React.useState<EmployeeReport | null>(null);
  const [reviewStatus, setReviewStatus] = React.useState<ReportStatus>('tasdiqlandi');
  const [reviewComment, setReviewComment] = React.useState('');
  const [rejectionReason, setRejectionReason] = React.useState('');
  const [savingReview, setSavingReview] = React.useState(false);

  const filteredReports = React.useMemo(() => {
    return reports.filter((r) => {
      if (filterEmployee !== 'all' && r.employeeUid !== filterEmployee) return false;
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (filterDate && r.date !== filterDate) return false;
      return true;
    });
  }, [reports, filterEmployee, filterStatus, filterDate]);

  const openSubmit = () => {
    setEditingReport(null);
    setRepDate(toTashkentDateKey());
    setCompletedWork('');
    setDailyTasks('');
    setNote('');
    setExtraInfo('');
    setFormOpen(true);
  };

  const openEdit = (r: EmployeeReport) => {
    setEditingReport(r);
    setRepDate(r.date);
    setCompletedWork(r.completedWork);
    setDailyTasks(r.dailyTasks || '');
    setNote(r.note || '');
    setExtraInfo(r.extraInfo || '');
    setFormOpen(true);
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = editingReport
      ? await updateEmployeeReport(editingReport.id, { completedWork, dailyTasks, note, extraInfo })
      : await submitEmployeeReport({ date: repDate, completedWork, dailyTasks, note, extraInfo });
    setSaving(false);
    if (ok) setFormOpen(false);
  };

  const openReview = (r: EmployeeReport, defaultStatus: ReportStatus) => {
    setReviewing(r);
    setReviewStatus(defaultStatus);
    setReviewComment(r.reviewComment || '');
    setRejectionReason(r.rejectionReason || '');
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewing) return;
    setSavingReview(true);
    const ok = await reviewEmployeeReport(reviewing.id, reviewStatus, reviewComment, rejectionReason);
    setSavingReview(false);
    if (ok) setReviewing(null);
  };

  return (
    <AppShell
      title="Ishchilar hisobotlari"
      headerActions={
        <Button size="sm" onClick={openSubmit} className="h-9 gap-1.5">
          <Plus className="h-4 w-4" />
          Kunlik hisobot topshirish
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Filters */}
        <section className="bg-card border border-border rounded-xl shadow-sm p-4 flex flex-wrap items-center gap-3">
          {canReviewReports && (
            <select
              value={filterEmployee}
              onChange={(e) => setFilterEmployee(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="all">Barcha xodimlar</option>
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName}
                </option>
              ))}
            </select>
          )}
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | ReportStatus)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="all">Barcha holatlar</option>
            <option value="yangi">Yangi</option>
            <option value="korib_chiqilmoqda">Ko&apos;rib chiqilmoqda</option>
            <option value="tasdiqlandi">Tasdiqlandi</option>
            <option value="rad_etildi">Rad etildi</option>
          </select>
          <Input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="h-9 w-40 text-xs"
          />
          {filterDate && (
            <Button variant="ghost" size="sm" onClick={() => setFilterDate('')} className="h-9 text-xs">
              Sanani tozalash
            </Button>
          )}
        </section>

        {/* Reports List */}
        <div className="space-y-3">
          {filteredReports.length === 0 ? (
            <div className="bg-card border border-border rounded-xl py-14 text-center text-sm text-muted-foreground">
              Hozircha kunlik hisobotlar mavjud emas.
            </div>
          ) : (
            filteredReports.map((r) => {
              const isOwn = r.employeeUid === user?.uid;
              const canEditOwn = isOwn && r.status !== 'tasdiqlandi';
              return (
                <article
                  key={r.id}
                  className="bg-card border border-border rounded-xl shadow-sm p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-foreground">{r.employeeName}</h3>
                        <span className="font-mono text-xs text-muted-foreground">{r.date}</span>
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${STATUS_BADGE[r.status]}`}
                        >
                          {REPORT_STATUS_LABELS[r.status]}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Yuborilgan: {formatDateTimeUz(r.createdAt)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {canEditOwn && (
                        <Button size="sm" variant="outline" onClick={() => openEdit(r)} className="h-8 text-xs gap-1">
                          <Pencil className="h-3.5 w-3.5" />
                          Tahrirlash
                        </Button>
                      )}
                      {canReviewReports && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openReview(r, 'korib_chiqilmoqda')}
                            className="h-8 text-xs gap-1"
                          >
                            <Clock className="h-3.5 w-3.5 text-amber-600" />
                            Ko&apos;rish
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => openReview(r, 'tasdiqlandi')}
                            className="h-8 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Tasdiqlash
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openReview(r, 'rad_etildi')}
                            className="h-8 text-xs gap-1 text-red-600 border-red-200 hover:bg-red-50 dark:text-red-400 dark:border-red-900 dark:hover:bg-red-950/40"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Rad etish
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm pt-1">
                    <div className="p-3 rounded-lg bg-muted/40 border border-border/60">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                        Bajarilgan ishlar
                      </div>
                      <div className="whitespace-pre-wrap text-foreground text-xs leading-relaxed">
                        {r.completedWork}
                      </div>
                    </div>
                    {r.dailyTasks && (
                      <div className="p-3 rounded-lg bg-muted/40 border border-border/60">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                          Kun davomida bajarilgan vazifalar
                        </div>
                        <div className="whitespace-pre-wrap text-foreground text-xs leading-relaxed">
                          {r.dailyTasks}
                        </div>
                      </div>
                    )}
                    {r.note && (
                      <div className="p-3 rounded-lg bg-muted/40 border border-border/60">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                          Izoh
                        </div>
                        <div className="whitespace-pre-wrap text-foreground text-xs leading-relaxed">
                          {r.note}
                        </div>
                      </div>
                    )}
                    {r.extraInfo && (
                      <div className="p-3 rounded-lg bg-muted/40 border border-border/60">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                          Qo&apos;shimcha ma&apos;lumot
                        </div>
                        <div className="whitespace-pre-wrap text-foreground text-xs leading-relaxed">
                          {r.extraInfo}
                        </div>
                      </div>
                    )}
                  </div>

                  {(r.reviewComment || r.rejectionReason) && (
                    <div
                      className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                        r.status === 'rad_etildi'
                          ? 'bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-900 dark:text-red-200'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-900 dark:text-emerald-200'
                      }`}
                    >
                      <MessageSquare className="h-4 w-4 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="font-semibold">
                          {r.reviewedByName || 'Rahbariyat'} izohi
                          {r.reviewedAt ? ` • ${formatDateTimeUz(r.reviewedAt)}` : ''}
                        </div>
                        {r.rejectionReason && (
                          <div>
                            <strong>Rad etish sababi:</strong> {r.rejectionReason}
                          </div>
                        )}
                        {r.reviewComment && <div>{r.reviewComment}</div>}
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* Submit/Edit Report Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingReport ? 'Hisobotni tahrirlash' : 'Kunlik hisobot topshirish'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveReport} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="rep-date">Sana</Label>
              <Input
                id="rep-date"
                type="date"
                value={repDate}
                onChange={(e) => setRepDate(e.target.value)}
                disabled={Boolean(editingReport)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-work">Bajarilgan ishlar</Label>
              <Textarea
                id="rep-work"
                value={completedWork}
                onChange={(e) => setCompletedWork(e.target.value)}
                placeholder="Bugun bajarilgan asosiy ishlar..."
                rows={3}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-tasks">Kun davomida bajarilgan vazifalar</Label>
              <Textarea
                id="rep-tasks"
                value={dailyTasks}
                onChange={(e) => setDailyTasks(e.target.value)}
                placeholder="Topshiriqlar ro'yxati..."
                rows={2}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-note">Izoh</Label>
              <Textarea
                id="rep-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Qo'shimcha izoh..."
                rows={2}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-extra">Qo&apos;shimcha ma&apos;lumot</Label>
              <Input
                id="rep-extra"
                value={extraInfo}
                onChange={(e) => setExtraInfo(e.target.value)}
                placeholder="Ixtiyoriy..."
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <CatLoader size="xs" /> : 'Saqlash'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Review Report Modal (Boss / Super Admin) */}
      <Dialog open={Boolean(reviewing)} onOpenChange={(o) => !o && setReviewing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hisobotni baholash — {reviewing?.employeeName}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveReview} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="rev-status">Holat</Label>
              <select
                id="rev-status"
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as ReportStatus)}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="korib_chiqilmoqda">Ko&apos;rib chiqilmoqda</option>
                <option value="tasdiqlandi">Tasdiqlandi</option>
                <option value="rad_etildi">Rad etildi</option>
              </select>
            </div>
            {reviewStatus === 'rad_etildi' && (
              <div className="space-y-1.5">
                <Label htmlFor="rev-reject">Rad etish sababi</Label>
                <Textarea
                  id="rev-reject"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Nimaga rad etilganini qisqa yozing..."
                  rows={2}
                  required
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="rev-comment">Izoh (ixtiyoriy)</Label>
              <Textarea
                id="rev-comment"
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Rahbariyat izohi..."
                rows={3}
              />
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setReviewing(null)}>
                Bekor qilish
              </Button>
              <Button type="submit" disabled={savingReview}>
                {savingReview ? <CatLoader size="xs" /> : 'Saqlash'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
