export const TASHKENT_TZ = 'Asia/Tashkent';

export type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'custom' | 'all';

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TASHKENT_TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: TASHKENT_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const isoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TASHKENT_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const UZ_MONTHS_LONG = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
];

const UZ_MONTHS_SHORT = [
  'Yan',
  'Fev',
  'Mar',
  'Apr',
  'May',
  'Iyn',
  'Iyl',
  'Avg',
  'Sen',
  'Okt',
  'Noy',
  'Dek',
];

const UZ_WEEKDAYS = [
  'Yakshanba',
  'Dushanba',
  'Seshanba',
  'Chorshanba',
  'Payshanba',
  'Juma',
  'Shanba',
];

export function toDate(value: string | Date | number): Date {
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/** Format: DD.MM.YYYY (Asia/Tashkent) */
export function formatDateUz(value: string | Date | number): string {
  const parts = dateFormatter.formatToParts(toDate(value));
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${day}.${month}.${year}`;
}

/** Format: HH:mm (24-hour, Asia/Tashkent) */
export function formatTimeUz(value: string | Date | number): string {
  return timeFormatter.format(toDate(value));
}

/** Format: DD.MM.YYYY HH:mm (Asia/Tashkent) */
export function formatDateTimeUz(value: string | Date | number): string {
  return `${formatDateUz(value)} ${formatTimeUz(value)}`;
}

/** Format: YYYY-MM-DD in Asia/Tashkent for date inputs & range keys */
export function toTashkentDateKey(value: string | Date | number = new Date()): string {
  return isoDateFormatter.format(toDate(value));
}

/** Converts YYYY-MM-DD (Tashkent) to start-of-day UTC Date (+05:00) */
export function tashkentStartOfDay(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00+05:00`);
}

/** Converts YYYY-MM-DD (Tashkent) to end-of-day UTC Date (+05:00) */
export function tashkentEndOfDay(dateKey: string): Date {
  return new Date(`${dateKey}T23:59:59.999+05:00`);
}

/** Shifts a YYYY-MM-DD date key by deltaDays */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const d = new Date(`${dateKey}T12:00:00+05:00`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return toTashkentDateKey(d);
}

/** Returns current date label in Uzbek: "21-Dekabr, 2026 · Dushanba" */
export function getTodayHeaderLabel(): string {
  const now = new Date();
  const key = toTashkentDateKey(now);
  const [y, m, d] = key.split('-').map(Number);
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: TASHKENT_TZ,
    weekday: 'short',
  }).format(now);
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const wdName = UZ_WEEKDAYS[wdMap[weekday] ?? 0];
  return `${d}-${UZ_MONTHS_LONG[(m || 1) - 1]}, ${y} · ${wdName}`;
}

export function getMonthLabelUz(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  return `${UZ_MONTHS_SHORT[(m || 1) - 1]} ${y}`;
}

export function getPresetDateRange(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): { start: Date | null; end: Date | null; prevStart: Date | null; prevEnd: Date | null; startKey: string; endKey: string } {
  const todayKey = toTashkentDateKey(new Date());

  if (preset === 'all') {
    return { start: null, end: null, prevStart: null, prevEnd: null, startKey: '', endKey: '' };
  }

  if (preset === 'today') {
    const yesterdayKey = shiftDateKey(todayKey, -1);
    return {
      start: tashkentStartOfDay(todayKey),
      end: tashkentEndOfDay(todayKey),
      prevStart: tashkentStartOfDay(yesterdayKey),
      prevEnd: tashkentEndOfDay(yesterdayKey),
      startKey: todayKey,
      endKey: todayKey,
    };
  }

  if (preset === 'yesterday') {
    const yKey = shiftDateKey(todayKey, -1);
    const prevKey = shiftDateKey(todayKey, -2);
    return {
      start: tashkentStartOfDay(yKey),
      end: tashkentEndOfDay(yKey),
      prevStart: tashkentStartOfDay(prevKey),
      prevEnd: tashkentEndOfDay(prevKey),
      startKey: yKey,
      endKey: yKey,
    };
  }

  if (preset === 'week') {
    // Monday-based week in Asia/Tashkent
    const nowMid = new Date(`${todayKey}T12:00:00+05:00`);
    const wdShort = new Intl.DateTimeFormat('en-US', {
      timeZone: TASHKENT_TZ,
      weekday: 'short',
    }).format(nowMid);
    const offsetMap: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };
    const daysSinceMon = offsetMap[wdShort] ?? 0;
    const startKey = shiftDateKey(todayKey, -daysSinceMon);
    const endKey = shiftDateKey(startKey, 6);
    const prevStartKey = shiftDateKey(startKey, -7);
    const prevEndKey = shiftDateKey(startKey, -1);
    return {
      start: tashkentStartOfDay(startKey),
      end: tashkentEndOfDay(endKey),
      prevStart: tashkentStartOfDay(prevStartKey),
      prevEnd: tashkentEndOfDay(prevEndKey),
      startKey,
      endKey,
    };
  }

  if (preset === 'month') {
    const [y, m] = todayKey.split('-').map(Number);
    const startKey = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const endKey = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const prevMonth = m === 1 ? 12 : m - 1;
    const prevYear = m === 1 ? y - 1 : y;
    const prevStartKey = `${prevYear}-${String(prevMonth).padStart(2, '0')}-01`;
    const prevLastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    const prevEndKey = `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(prevLastDay).padStart(2, '0')}`;

    return {
      start: tashkentStartOfDay(startKey),
      end: tashkentEndOfDay(endKey),
      prevStart: tashkentStartOfDay(prevStartKey),
      prevEnd: tashkentEndOfDay(prevEndKey),
      startKey,
      endKey,
    };
  }

  if (preset === 'year') {
    const [y] = todayKey.split('-').map(Number);
    const startKey = `${y}-01-01`;
    const endKey = `${y}-12-31`;
    const prevStartKey = `${y - 1}-01-01`;
    const prevEndKey = `${y - 1}-12-31`;
    return {
      start: tashkentStartOfDay(startKey),
      end: tashkentEndOfDay(endKey),
      prevStart: tashkentStartOfDay(prevStartKey),
      prevEnd: tashkentEndOfDay(prevEndKey),
      startKey,
      endKey,
    };
  }

  // custom
  const rawStart = customStart || todayKey;
  const rawEnd = customEnd || rawStart;
  const sKey = rawStart <= rawEnd ? rawStart : rawEnd;
  const eKey = rawStart <= rawEnd ? rawEnd : rawStart;
  const start = tashkentStartOfDay(sKey);
  const end = tashkentEndOfDay(eKey);
  const spanDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000));
  const prevEndKey = shiftDateKey(sKey, -1);
  const prevStartKey = shiftDateKey(prevEndKey, -(spanDays - 1));
  return {
    start,
    end,
    prevStart: tashkentStartOfDay(prevStartKey),
    prevEnd: tashkentEndOfDay(prevEndKey),
    startKey: sKey,
    endKey: eKey,
  };
}

export function isValidDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00+05:00`);
  return !Number.isNaN(d.getTime()) && toTashkentDateKey(d) === value;
}

export function buildIsoFromTashkentInput(dateKey: string, timeStr?: string): string {
  const safeDate = isValidDateKey(dateKey) ? dateKey : toTashkentDateKey(new Date());
  const safeTime = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : formatTimeUz(new Date());
  return new Date(`${safeDate}T${safeTime}:00+05:00`).toISOString();
}
