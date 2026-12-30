import type { Customer } from '@/types';

const PHONE_ALLOWED_RE = /^[+\d\s\-()]+$/;
const TELEGRAM_USERNAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/;

/**
 * Strips all non-digit characters and normalizes 9-digit local Uzbekistan numbers
 * (e.g. "90 123 45 67" -> "998901234567") so duplicate checks match both local and +998 formats.
 */
export function normalizePhoneKey(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 9) return `998${digits}`;
  return digits;
}

export function validateCustomerPhone(
  raw: string,
  options: { required?: boolean } = { required: true }
): { ok: true; value: string; key: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    if (options.required) {
      return { ok: false, error: 'Telefon raqamini kiriting.' };
    }
    return { ok: true, value: '', key: '' };
  }
  if (!PHONE_ALLOWED_RE.test(trimmed)) {
    return {
      ok: false,
      error: "Telefon raqami noto'g'ri formatda (masalan: +998 90 123 45 67).",
    };
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) {
    return {
      ok: false,
      error: "Telefon raqami noto'g'ri formatda (kamida 9 ta raqam kiriting).",
    };
  }
  return {
    ok: true,
    value: trimmed.slice(0, 40),
    key: normalizePhoneKey(trimmed),
  };
}

/**
 * Accepts optional Telegram username with or without leading "@".
 * Stores normalized username without leading "@".
 */
export function normalizeTelegramUsername(
  raw?: string | null
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { ok: true, value: '' };
  }
  const withoutAt = trimmed.replace(/^@+/, '').trim();
  if (!TELEGRAM_USERNAME_RE.test(withoutAt)) {
    return {
      ok: false,
      error:
        "Telegram username noto'g'ri (5–32 ta lotin harf, raqam yoki _ belgisi; harf bilan boshlanishi kerak).",
    };
  }
  return { ok: true, value: withoutAt.slice(0, 64) };
}

export function formatTelegramUsername(raw?: string | null): string {
  const clean = (raw ?? '').trim().replace(/^@+/, '');
  return clean ? `@${clean}` : '';
}

export function findDuplicateCustomerByPhone(
  customers: ReadonlyArray<Customer>,
  phoneRaw: string,
  excludeCustomerId?: string
): Customer | undefined {
  const targetKey = normalizePhoneKey(phoneRaw);
  if (!targetKey) return undefined;
  return customers.find((c) => {
    if (excludeCustomerId && c.id === excludeCustomerId) return false;
    const existingKey = normalizePhoneKey(c.phone);
    return Boolean(existingKey && existingKey === targetKey);
  });
}

export interface ValidatedCustomerInput {
  name: string;
  phone: string;
  telegramUsername: string;
  note: string;
}

export function validateCustomerInput(
  input: {
    name: string;
    phone?: string;
    telegramUsername?: string;
    note?: string;
  },
  existingCustomers: ReadonlyArray<Customer>,
  options: { requirePhone?: boolean; excludeCustomerId?: string } = {}
): { ok: true; data: ValidatedCustomerInput } | { ok: false; error: string } {
  const name = input.name.trim().slice(0, 140);
  if (!name) {
    return { ok: false, error: 'Mijoz ismini kiriting.' };
  }

  const phoneRes = validateCustomerPhone(input.phone ?? '', {
    required: options.requirePhone ?? false,
  });
  if (!phoneRes.ok) {
    return phoneRes;
  }

  if (phoneRes.value) {
    const duplicate = findDuplicateCustomerByPhone(
      existingCustomers,
      phoneRes.value,
      options.excludeCustomerId
    );
    if (duplicate) {
      return {
        ok: false,
        error: `Bu telefon raqamli mijoz allaqachon mavjud: ${duplicate.name}.`,
      };
    }
  }

  const tgRes = normalizeTelegramUsername(input.telegramUsername);
  if (!tgRes.ok) {
    return tgRes;
  }

  const note = (input.note ?? '').trim().slice(0, 500);
  return {
    ok: true,
    data: {
      name,
      phone: phoneRes.value,
      telegramUsername: tgRes.value,
      note,
    },
  };
}

/**
 * Filters customers by name, phone (including digit-only matching), or Telegram username.
 */
export function filterCustomersByQuery(
  customers: ReadonlyArray<Customer>,
  rawQuery: string
): Customer[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [...customers];
  const qDigits = rawQuery.replace(/\D/g, '');
  const qNoAt = q.replace(/^@+/, '');

  return customers.filter((c) => {
    const nameMatch = c.name.toLowerCase().includes(q);
    const phoneMatch = (c.phone || '').toLowerCase().includes(q);
    const phoneDigitsMatch = Boolean(qDigits) && (c.phone || '').replace(/\D/g, '').includes(qDigits);
    const tgClean = (c.telegramUsername || '').replace(/^@+/, '').toLowerCase();
    const tgMatch = Boolean(tgClean && qNoAt && tgClean.includes(qNoAt));
    return nameMatch || phoneMatch || phoneDigitsMatch || tgMatch;
  });
}
