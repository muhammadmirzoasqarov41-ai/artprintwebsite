import { format as formatDateFns, parseISO } from "date-fns";
import { uz } from "date-fns/locale";

export const categoryLabels: Record<string, string> = {
  Salary: "Maosh",
  Bonus: "Mukofot",
  Gifts: "Sovg'alar",
  Investments: "Investitsiyalar",
  Freelance: "Frilanserlik",
  "Other Income": "Boshqa kirim",
  "Food & Drinks": "Oziq-ovqat va ichimliklar",
  Housing: "Uy-joy",
  Transportation: "Transport",
  Utilities: "Kommunal xizmatlar",
  Healthcare: "Sog'liqni saqlash",
  Entertainment: "Ko'ngilochar xarajatlar",
  Shopping: "Xaridlar",
  Education: "Ta'lim",
  "Personal Care": "Shaxsiy parvarish",
  "Other Expense": "Boshqa chiqim",
};

export function categoryLabel(category: string) {
  return categoryLabels[category] ?? category;
}

export function formatUzbekDate(value: string | Date, options?: Intl.DateTimeFormatOptions) {
  const date = typeof value === "string" ? parseISO(value) : value;
  return new Intl.DateTimeFormat("uz-UZ", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Tashkent",
    ...options,
  }).format(date);
}

export function formatUzbekMonth(value: string | Date, pattern = "MMMM yyyy") {
  const date = typeof value === "string" ? parseISO(value) : value;
  return formatDateFns(date, pattern, { locale: uz });
}

export function formatTashkentDateInput(value: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Tashkent",
  }).format(value);
}

export function parseTashkentDateInput(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  return new Date(Date.UTC(year, month - 1, day, 7));
}
