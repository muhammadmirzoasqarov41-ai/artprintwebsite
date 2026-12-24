import type { AccountStatus, BusinessStatus } from '@/lib/saas/roles';
import type { ManualPaymentMethod, SubscriptionStatus } from '@/lib/saas/schemas';

export function formatUzs(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
}

export function formatUzsCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (Math.abs(safe) >= 1_000_000) {
    return `${(safe / 1_000_000).toFixed(1).replace('.', ',')} mln`;
  }
  if (Math.abs(safe) >= 1_000) {
    return `${Math.round(safe / 1_000)} ming`;
  }
  return `${safe}`;
}

export function formatDateUz(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function formatDateTimeUz(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${formatDateUz(iso)} ${hh}:${min}`;
}

export const BUSINESS_STATUS_LABELS: Record<BusinessStatus, string> = {
  active: 'Faol',
  suspended: 'Vaqtincha to‘xtatilgan',
  blocked: 'Bloklangan',
  pending_setup: 'Sozlash kutilmoqda',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'Faol',
  suspended: 'To‘xtatilgan',
  blocked: 'Bloklangan',
};

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  pending_activation: 'Faollashtirish kutilmoqda',
  active: 'Faol',
  past_due: 'Muddati o‘tgan',
  suspended: 'To‘xtatilgan',
  cancelled: 'Bekor qilingan',
};

export const PAYMENT_METHOD_LABELS: Record<ManualPaymentMethod, string> = {
  manual_cash: 'Qo‘lda (Naqd)',
  manual_bank: 'Bank o‘tkazmasi',
  manual_card: 'Karta orqali (qo‘lda)',
};

export function createSlugPreview(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 48) || 'yangi-biznes'
  );
}
