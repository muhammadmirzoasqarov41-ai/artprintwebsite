export const DEFAULT_CURRENCY = 'UZS' as const;

export type CurrencyCode = 'UZS';

/**
 * Safely converts any input to an integer UZS value.
 * Never returns floating-point numbers or NaN.
 */
export function toIntUzs(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value) : 0;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim().replace(/\s+/g, '');
    if (/^-?\d+\.\d+$/.test(trimmed)) {
      const num = parseFloat(trimmed);
      return Number.isFinite(num) ? Math.round(num) : 0;
    }
    const cleaned = trimmed.replace(/[^\d\-]/g, '');
    const parsed = parseInt(cleaned, 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

/**
 * Formats an integer UZS number with spaces as thousand separators.
 * Example: 1500000 -> "1 500 000"
 */
export function formatUzsNumber(amount: number): string {
  const intVal = toIntUzs(amount);
  const sign = intVal < 0 ? '-' : '';
  const digits = Math.abs(intVal).toString();
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Formats an integer UZS amount with "so'm" suffix.
 * Example: 1500000 -> "1 500 000 so'm"
 */
export function formatUzs(amount: number, compact: boolean = false): string {
  const intVal = toIntUzs(amount);
  if (compact) {
    const abs = Math.abs(intVal);
    const sign = intVal < 0 ? '-' : '';
    if (abs >= 1_000_000_000) {
      return `${sign}${(abs / 1_000_000_000).toFixed(abs >= 10_000_000_000 ? 0 : 1)} mlrd so'm`;
    }
    if (abs >= 1_000_000) {
      return `${sign}${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)} mln so'm`;
    }
    if (abs >= 1_000) {
      return `${sign}${Math.round(abs / 1_000)} ming so'm`;
    }
  }
  return `${formatUzsNumber(intVal)} so'm`;
}

export function formatCurrency(amount: number, _currencyCode?: string, _locale?: string, compact?: boolean): string {
  return formatUzs(amount, Boolean(compact));
}

export function formatSignedUzs(amount: number): string {
  const intVal = toIntUzs(amount);
  if (intVal > 0) return `+${formatUzs(intVal)}`;
  if (intVal < 0) return formatUzs(intVal);
  return formatUzs(0);
}
