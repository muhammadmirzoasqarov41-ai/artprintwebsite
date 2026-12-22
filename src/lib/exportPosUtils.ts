import { PAYMENT_METHOD_LABELS, TRANSACTION_TYPE_LABELS, type PosTransaction } from '@/types';
import { toIntUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz, toTashkentDateKey } from '@/lib/dateUtils';

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsToCsv(transactions: PosTransaction[], filenamePrefix = 'artprint-tranzaksiyalar'): void {
  const headers = [
    'ID',
    'Sana',
    'Tur',
    'Holat',
    'Toifa',
    'Mijoz',
    'Izoh',
    'Kirim (UZS)',
    'Chiqim (UZS)',
    "O'tkazma (UZS)",
    "To'lov usuli",
    'Kiritgan xodim',
  ];

  const rows = transactions.map((tx) => {
    const amt = toIntUzs(tx.amount);
    const methodLabel =
      tx.type === 'transfer' && tx.toPaymentMethod
        ? `${PAYMENT_METHOD_LABELS[tx.paymentMethod]} → ${PAYMENT_METHOD_LABELS[tx.toPaymentMethod]}`
        : PAYMENT_METHOD_LABELS[tx.paymentMethod];

    return [
      csvEscape(tx.txNumber),
      csvEscape(formatDateTimeUz(tx.date)),
      csvEscape(TRANSACTION_TYPE_LABELS[tx.type]),
      csvEscape(tx.status === 'confirmed' ? 'Tasdiqlangan' : 'Bekor qilingan'),
      csvEscape(tx.category),
      csvEscape(tx.customerName || ''),
      csvEscape(tx.description || ''),
      csvEscape(tx.type === 'income' ? amt : 0),
      csvEscape(tx.type === 'expense' ? amt : 0),
      csvEscape(tx.type === 'transfer' ? amt : 0),
      csvEscape(methodLabel),
      csvEscape(tx.createdByName),
    ].join(',');
  });

  // Add UTF-8 BOM so Excel opens Uzbek characters cleanly
  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenamePrefix}-${toTashkentDateKey(new Date())}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function exportTransactionsToExcel(
  transactions: PosTransaction[],
  filenamePrefix = 'artprint-tranzaksiyalar'
): Promise<void> {
  const XLSX = await import('xlsx');
  const rows = transactions.map((tx) => {
    const amt = toIntUzs(tx.amount);
    const methodLabel =
      tx.type === 'transfer' && tx.toPaymentMethod
        ? `${PAYMENT_METHOD_LABELS[tx.paymentMethod]} → ${PAYMENT_METHOD_LABELS[tx.toPaymentMethod]}`
        : PAYMENT_METHOD_LABELS[tx.paymentMethod];

    return {
      ID: tx.txNumber,
      Sana: formatDateTimeUz(tx.date),
      Tur: TRANSACTION_TYPE_LABELS[tx.type],
      Holat: tx.status === 'confirmed' ? 'Tasdiqlangan' : 'Bekor qilingan',
      Toifa: tx.category,
      Mijoz: tx.customerName || '',
      Izoh: tx.description || '',
      'Kirim (UZS)': tx.type === 'income' ? amt : 0,
      'Chiqim (UZS)': tx.type === 'expense' ? amt : 0,
      "O'tkazma (UZS)": tx.type === 'transfer' ? amt : 0,
      "To'lov usuli": methodLabel,
      'Kiritgan xodim': tx.createdByName,
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Tranzaksiyalar');
  XLSX.writeFile(workbook, `${filenamePrefix}-${toTashkentDateKey(new Date())}.xlsx`);
}

export async function exportSummaryRowsToExcel(
  rows: Array<Record<string, string | number>>,
  sheetName: string,
  filenamePrefix: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filenamePrefix}-${toTashkentDateKey(new Date())}.xlsx`);
}
