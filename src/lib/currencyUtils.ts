export const DEFAULT_CURRENCY = 'UZS' as const;

export type CurrencyCode = 'UZS';

export const MAX_SAFE_UZS = Number.MAX_SAFE_INTEGER;

/**
 * Safely converts display/legacy inputs to an integer UZS value.
 * Never returns floating-point numbers or NaN.
 * NOTE: For financial writes/mutations, prefer `assertSafeIntUzs` or `parseStrictIntUzs`
 * so invalid or fractional amounts are rejected instead of silently rounded.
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
 * Strictly validates that an amount is a safe integer UZS value (no silent rounding).
 */
export function assertSafeIntUzs(
  value: unknown,
  options: { positive?: boolean; nonNegative?: boolean; label?: string } = {}
): number {
  const label = options.label ?? 'Summa';
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} haqiqiy son bo'lishi kerak.`);
  }
  if (!Number.isInteger(value)) {
    throw new Error(`${label} butun so'm bo'lishi kerak (kasr qiymat qabul qilinmaydi).`);
  }
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} ruxsat etilgan xavfsiz chegaradan oshib ketdi.`);
  }
  if (options.positive && value <= 0) {
    throw new Error(`${label} musbat butun son bo'lishi kerak.`);
  }
  if (options.nonNegative && value < 0) {
    throw new Error(`${label} manfiy bo'lishi mumkin emas.`);
  }
  return value;
}

/**
 * Strictly parses a raw user input string as an integer UZS amount.
 * Rejects decimals, letters, or empty strings without silently rounding.
 */
export function parseStrictIntUzs(
  raw: string,
  options: { positive?: boolean; nonNegative?: boolean } = { positive: true }
): { ok: true; value: number } | { ok: false; error: string } {
  const trimmed = raw.trim().replace(/[\s\u00A0]/g, '');
  if (!trimmed) {
    return { ok: false, error: "Summani kiriting (butun so'm)." };
  }
  if (/[.,]/.test(trimmed)) {
    return { ok: false, error: "Kasr son qabul qilinmaydi. Faqat butun so'm kiriting." };
  }
  if (!/^-?\d+$/.test(trimmed)) {
    return { ok: false, error: "Faqat raqam kiriting." };
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) {
    return { ok: false, error: "Summa ruxsat etilgan xavfsiz chegaradan katta." };
  }
  if (options.positive && parsed <= 0) {
    return { ok: false, error: "Summa musbat butun son bo'lishi kerak." };
  }
  if (options.nonNegative && parsed < 0) {
    return { ok: false, error: "Summa manfiy bo'lishi mumkin emas." };
  }
  return { ok: true, value: parsed };
}

/**
 * Adds two safe integers and throws on overflow rather than silently losing precision.
 */
export function safeAddIntUzs(a: number, b: number): number {
  const result = a + b;
  if (!Number.isSafeInteger(result)) {
    throw new Error("Hisob-kitobda xavfsiz butun son chegarasi oshib ketdi.");
  }
  return result;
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
