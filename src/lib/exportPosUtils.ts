import { PAYMENT_METHOD_LABELS, TRANSACTION_TYPE_LABELS, type PosTransaction } from '@/types';
import { toIntUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz, toTashkentDateKey } from '@/lib/dateUtils';

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) in exported cells
 * while preserving numeric values untouched.
 */
function sanitizeSpreadsheetText(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function csvEscape(value: string | number): string {
  const str = typeof value === 'number' ? String(value) : sanitizeSpreadsheetText(String(value));
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Write-only CSV export with UTF-8 BOM for Uzbek character compatibility in Excel.
 */
export function exportTransactionsToCsv(
  transactions: PosTransaction[],
  filenamePrefix = 'artprint-tranzaksiyalar'
): void {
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

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerBrowserDownload(blob, `${filenamePrefix}-${toTashkentDateKey(new Date())}.csv`);
}

function normalizeSheetName(name: string): string {
  // Excel forbids: \ / ? * [ ] : and max length is 31 chars
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim();
  return (cleaned || 'Hisobot').slice(0, 31);
}

/**
 * Write-only Excel (.xlsx) export backed by ExcelJS (replaces vulnerable `xlsx` package).
 * Untrusted spreadsheet imports are intentionally NOT supported.
 */
export async function exportTransactionsToExcel(
  transactions: PosTransaction[],
  filenamePrefix = 'artprint-tranzaksiyalar'
): Promise<void> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AnjurXKassa / ARTPRINT';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Tranzaksiyalar');
  sheet.columns = [
    { header: 'ID', key: 'id', width: 18 },
    { header: 'Sana', key: 'date', width: 20 },
    { header: 'Tur', key: 'type', width: 14 },
    { header: 'Holat', key: 'status', width: 16 },
    { header: 'Toifa', key: 'category', width: 22 },
    { header: 'Mijoz', key: 'customer', width: 22 },
    { header: 'Izoh', key: 'description', width: 32 },
    { header: 'Kirim (UZS)', key: 'income', width: 16, style: { numFmt: '#,##0' } },
    { header: 'Chiqim (UZS)', key: 'expense', width: 16, style: { numFmt: '#,##0' } },
    { header: "O'tkazma (UZS)", key: 'transfer', width: 16, style: { numFmt: '#,##0' } },
    { header: "To'lov usuli", key: 'method', width: 26 },
    { header: 'Kiritgan xodim', key: 'creator', width: 22 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFE2E8F0' },
  };

  for (const tx of transactions) {
    const amt = toIntUzs(tx.amount);
    const methodLabel =
      tx.type === 'transfer' && tx.toPaymentMethod
        ? `${PAYMENT_METHOD_LABELS[tx.paymentMethod]} → ${PAYMENT_METHOD_LABELS[tx.toPaymentMethod]}`
        : PAYMENT_METHOD_LABELS[tx.paymentMethod];

    sheet.addRow({
      id: sanitizeSpreadsheetText(tx.txNumber),
      date: formatDateTimeUz(tx.date),
      type: TRANSACTION_TYPE_LABELS[tx.type],
      status: tx.status === 'confirmed' ? 'Tasdiqlangan' : 'Bekor qilingan',
      category: sanitizeSpreadsheetText(tx.category),
      customer: sanitizeSpreadsheetText(tx.customerName || ''),
      description: sanitizeSpreadsheetText(tx.description || ''),
      income: tx.type === 'income' ? amt : 0,
      expense: tx.type === 'expense' ? amt : 0,
      transfer: tx.type === 'transfer' ? amt : 0,
      method: methodLabel,
      creator: sanitizeSpreadsheetText(tx.createdByName),
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBrowserDownload(blob, `${filenamePrefix}-${toTashkentDateKey(new Date())}.xlsx`);
}

/**
 * Write-only summary table Excel (.xlsx) export backed by ExcelJS.
 */
export async function exportSummaryRowsToExcel(
  rows: Array<Record<string, string | number>>,
  sheetName: string,
  filenamePrefix: string
): Promise<void> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AnjurXKassa / ARTPRINT';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(normalizeSheetName(sheetName));
  const keys = rows.length > 0 ? Object.keys(rows[0]) : [];
  if (keys.length > 0) {
    sheet.columns = keys.map((key) => {
      const hasNumericValues = rows.some((r) => typeof r[key] === 'number');
      return {
        header: key,
        key,
        width: Math.min(40, Math.max(14, key.length + 6)),
        ...(hasNumericValues ? { style: { numFmt: '#,##0' } } : {}),
      };
    });

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' },
    };

    for (const row of rows) {
      const sanitized: Record<string, string | number> = {};
      for (const key of keys) {
        const val = row[key];
        sanitized[key] = typeof val === 'number' ? val : sanitizeSpreadsheetText(String(val ?? ''));
      }
      sheet.addRow(sanitized);
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBrowserDownload(blob, `${filenamePrefix}-${toTashkentDateKey(new Date())}.xlsx`);
}
