
export const DEFAULT_CURRENCY = 'UZS';

export const COMMON_CURRENCIES = [
  { code: 'UZS', name: 'Oʻzbekiston soʻmi' },
  { code: 'USD', name: 'AQSh dollari' },
  { code: 'EUR', name: 'Yevro' },
  { code: 'JPY', name: 'Yaponiya iyenasi' },
  { code: 'GBP', name: 'Britaniya funt sterlingi' },
  { code: 'AUD', name: 'Avstraliya dollari' },
  { code: 'CAD', name: 'Kanada dollari' },
  { code: 'CHF', name: 'Shveytsariya franki' },
  { code: 'CNY', name: 'Xitoy yuani' },
  { code: 'INR', name: 'Hindiston rupiyasi' },
  { code: 'IDR', name: 'Indoneziya rupiyasi' },
  { code: 'BRL', name: 'Braziliya reali' },
  { code: 'RUB', name: 'Rossiya rubli' },
  { code: 'KRW', name: 'Janubiy Koreya voni' },
  { code: 'SGD', name: 'Singapur dollari' },
  { code: 'NZD', name: 'Yangi Zelandiya dollari' },
  { code: 'MXN', name: 'Meksika pesosi' },
] as const;

export type CurrencyCode = typeof COMMON_CURRENCIES[number]['code'];

export function formatCurrency(
  amount: number,
  currencyCode: string = DEFAULT_CURRENCY,
  locale: string = 'uz-UZ',
  compact: boolean = false
): string {
  try {
    // For IDR, it's common to not show decimal places for large amounts,
    // but standard currency formatting usually includes them.
    // Intl.NumberFormat handles this based on locale and currency norms.
    const options: Intl.NumberFormatOptions = {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: currencyCode === 'IDR' || currencyCode === 'UZS' ? 0 : 2,
      maximumFractionDigits: currencyCode === 'IDR' || currencyCode === 'UZS' ? 0 : 2,
    };
    
    if (compact) {
      options.notation = 'compact';
    }
    
    return new Intl.NumberFormat(locale, options).format(amount);
  } catch (error) {
    // Fallback for invalid currency code, though list should prevent this
    console.warn(`Failed to format currency for code ${currencyCode}, falling back to USD. Error: ${error}`);
    const fallbackOptions: Intl.NumberFormatOptions = {
      style: 'currency',
      currency: DEFAULT_CURRENCY,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    };
    
    if (compact) {
      fallbackOptions.notation = 'compact';
    }
    
    return new Intl.NumberFormat(locale, fallbackOptions).format(amount);
  }
}
