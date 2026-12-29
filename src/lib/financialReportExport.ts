import type ExcelJS from 'exceljs';
import type { jsPDF as JsPDFType } from 'jspdf';
import { formatUzs } from '@/lib/currencyUtils';
import {
  buildFinancialReportFilename,
  type FinancialReportData,
} from '@/lib/financialReport';

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) on text cells
 * while preserving numeric values untouched.
 */
function sanitizeText(value: string): string {
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
};

const TOTAL_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'medium', color: { argb: 'FF0F172A' } },
  bottom: { style: 'double', color: { argb: 'FF0F172A' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
};

function styleTitleBanner(
  sheet: ExcelJS.Worksheet,
  lastCol: string,
  title: string,
  subtitle: string
): void {
  sheet.mergeCells(`A1:${lastCol}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = title;
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 30;

  sheet.mergeCells(`A2:${lastCol}2`);
  const subCell = sheet.getCell('A2');
  subCell.value = subtitle;
  subCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 22;

  sheet.getRow(3).height = 8;
}

function styleTableHeader(row: ExcelJS.Row, colCount: number, fgArgb: string): void {
  row.height = 24;
  for (let c = 1; c <= colCount; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgArgb } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = THIN_BORDER;
  }
}

/**
 * Builds the 5-sheet ARTPRINT CRM Excel workbook (.xlsx):
 *   1. Umumiy hisobot
 *   2. Kirimlar
 *   3. Chiqimlar
 *   4. Transferlar
 *   5. Bekor qilingan tranzaksiyalar
 * Strictly excludes customer, debt, and employee personal information.
 */
export async function buildFinancialReportWorkbook(
  data: FinancialReportData
): Promise<ExcelJS.Workbook> {
  const ExcelJSModule = await import('exceljs');
  const wb = new ExcelJSModule.Workbook();
  wb.creator = 'ARTPRINT CRM';
  wb.created = new Date();
  wb.modified = new Date();

  const subtitle = `Hisobot davri: ${data.periodLabel}  ·  Shakllantirildi: ${data.generatedAt} (Asia/Tashkent)`;
  const s = data.summary;

  // --- Sheet 1: Umumiy hisobot ---
  const summarySheet = wb.addWorksheet('Umumiy hisobot', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });
  summarySheet.columns = [
    { width: 36 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
  ];
  styleTitleBanner(summarySheet, 'E', 'ARTPRINT CRM — Kirim va Chiqim Hisoboti', subtitle);

  const kpiHeader = summarySheet.addRow(["Ko'rsatkich", 'Qiymat', 'Izoh', '', '']);
  summarySheet.mergeCells(`C${kpiHeader.number}:E${kpiHeader.number}`);
  styleTableHeader(kpiHeader, 5, 'FF1E293B');

  const kpiRows: Array<{ label: string; value: number; isCount?: boolean; color?: string; note: string }> = [
    { label: 'Jami kirim', value: s.totalIncome, color: 'FF047857', note: 'Faol kirimlar yig‘indisi (UZS)' },
    { label: 'Jami chiqim', value: s.totalExpense, color: 'FFB91C1C', note: 'Faol chiqimlar yig‘indisi (UZS)' },
    {
      label: 'Sof moliyaviy natija',
      value: s.netResult,
      color: s.netResult < 0 ? 'FFB91C1C' : 'FF047857',
      note: 'Jami kirim − Jami chiqim (transfer va bekor qilinganlarsiz)',
    },
    { label: 'Naqd pul kirimi', value: s.cashIncome, color: 'FF047857', note: 'Faol naqd kirimlar' },
    { label: 'Naqd pul chiqimi', value: s.cashExpense, color: 'FFB91C1C', note: 'Faol naqd chiqimlar' },
    { label: 'Naqd sof oqim (transferlar bilan)', value: s.cashNetFlow, note: 'Naqd kirim − chiqim + kirish − chiqish transferlari' },
    { label: 'Karta kirimi', value: s.cardIncome, color: 'FF047857', note: 'Faol karta/bank kirimlar' },
    { label: 'Karta chiqimi', value: s.cardExpense, color: 'FFB91C1C', note: 'Faol karta/bank chiqimlar' },
    { label: 'Karta sof oqim (transferlar bilan)', value: s.cardNetFlow, note: 'Karta kirim − chiqim + kirish − chiqish transferlari' },
    { label: 'Jami transferlar', value: s.totalTransfers, note: `${s.transferCount} ta ichki o‘tkazma (kirim/chiqimga kirmaydi)` },
    { label: 'Faol tranzaksiyalar soni', value: s.activeCount, isCount: true, note: 'Tasdiqlangan kirim, chiqim va transferlar' },
    { label: 'Bekor qilingan tranzaksiyalar soni', value: s.cancelledCount, isCount: true, note: 'Umumiy summaga qo‘shilmaydi' },
  ];

  if (s.missingPaymentMethodCount > 0) {
    kpiRows.push({
      label: 'To‘lov turi ko‘rsatilmagan kirim',
      value: s.unclassifiedIncome,
      color: 'FFB45309',
      note: `${s.missingPaymentMethodCount} ta eski yozuv alohida hisobga olingan`,
    });
    kpiRows.push({
      label: 'To‘lov turi ko‘rsatilmagan chiqim',
      value: s.unclassifiedExpense,
      color: 'FFB45309',
      note: 'Naqd yoki kartaga avtomatik qo‘shilmagan',
    });
  }

  kpiRows.forEach((item, idx) => {
    const r = summarySheet.addRow([item.label, item.value, item.note, '', '']);
    summarySheet.mergeCells(`C${r.number}:E${r.number}`);
    r.height = 20;
    const isHighlight = item.label === 'Sof moliyaviy natija';
    const bg = isHighlight ? 'FFECFDF5' : idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    for (let c = 1; c <= 5; c += 1) {
      const cell = r.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.border = isHighlight ? TOTAL_BORDER : THIN_BORDER;
      cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'right' : 'left' };
    }
    r.getCell(1).font = { name: 'Calibri', size: 10, bold: isHighlight || idx < 3 };
    const valCell = r.getCell(2);
    valCell.numFmt = item.isCount ? '#,##0' : '#,##0 "UZS"';
    valCell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: item.color || 'FF0F172A' },
    };
    r.getCell(3).font = { name: 'Calibri', size: 9, color: { argb: 'FF64748B' } };
  });

  summarySheet.addRow([]);
  const bTitle = summarySheet.addRow([
    data.breakdownMode === 'monthly'
      ? 'Oylar bo‘yicha moliyaviy statistika'
      : 'Kunlar bo‘yicha moliyaviy statistika',
  ]);
  summarySheet.mergeCells(`A${bTitle.number}:E${bTitle.number}`);
  bTitle.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  bTitle.height = 22;

  const bHeader = summarySheet.addRow([
    data.breakdownMode === 'monthly' ? 'Oy' : 'Sana',
    'Kirim (UZS)',
    'Chiqim (UZS)',
    'Sof natija (UZS)',
    'Transferlar (UZS)',
  ]);
  styleTableHeader(bHeader, 5, 'FF0F766E');

  if (data.breakdown.length === 0) {
    const empty = summarySheet.addRow(["Tanlangan davr bo‘yicha ma'lumot topilmadi", 0, 0, 0, 0]);
    summarySheet.mergeCells(`A${empty.number}:E${empty.number}`);
    empty.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    empty.height = 22;
  } else {
    data.breakdown.forEach((b, idx) => {
      const r = summarySheet.addRow([b.label, b.income, b.expense, b.net, b.transfers]);
      r.height = 19;
      const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
      for (let c = 1; c <= 5; c += 1) {
        const cell = r.getCell(c);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = THIN_BORDER;
        cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' };
        if (c >= 2) cell.numFmt = '#,##0';
      }
      r.getCell(2).font = { name: 'Calibri', size: 10, color: { argb: 'FF047857' } };
      r.getCell(3).font = { name: 'Calibri', size: 10, color: { argb: 'FFB91C1C' } };
      r.getCell(4).font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: b.net < 0 ? 'FFB91C1C' : 'FF0F172A' },
      };
    });

    const bTotal = summarySheet.addRow([
      'JAMI',
      s.totalIncome,
      s.totalExpense,
      s.netResult,
      s.totalTransfers,
    ]);
    bTotal.height = 22;
    for (let c = 1; c <= 5; c += 1) {
      const cell = bTotal.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.border = TOTAL_BORDER;
      cell.font = { name: 'Calibri', size: 10, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: c === 1 ? 'left' : 'right' };
      if (c >= 2) cell.numFmt = '#,##0';
    }
  }

  // Helper for transaction sheets (Kirimlar & Chiqimlar)
  const addTxSheet = (
    name: string,
    title: string,
    headerArgb: string,
    rows: FinancialReportData['incomes'],
    expectedTotal: number
  ) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 4 }] });
    ws.columns = [
      { width: 20 },
      { width: 20 },
      { width: 24 },
      { width: 38 },
      { width: 18 },
      { width: 18 },
    ];
    styleTitleBanner(ws, 'F', title, subtitle);
    const hdr = ws.addRow([
      'Sana va vaqt',
      'Tranzaksiya raqami',
      'Kategoriya',
      'Izoh',
      'Summa (UZS)',
      'To‘lov usuli',
    ]);
    styleTableHeader(hdr, 6, headerArgb);

    if (rows.length === 0) {
      const empty = ws.addRow(["Tanlangan davrda yozuvlar yo'q", '', '', '', 0, '']);
      ws.mergeCells(`A${empty.number}:F${empty.number}`);
      empty.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      empty.height = 22;
    } else {
      rows.forEach((row, idx) => {
        const r = ws.addRow([
          row.dateTime,
          sanitizeText(row.txNumber),
          sanitizeText(row.category),
          sanitizeText(row.description),
          row.amount,
          sanitizeText(row.paymentMethodLabel),
        ]);
        r.height = 19;
        const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
        for (let c = 1; c <= 6; c += 1) {
          const cell = r.getCell(c);
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
          cell.border = THIN_BORDER;
          cell.alignment = {
            vertical: 'middle',
            horizontal: c === 5 ? 'right' : c === 1 || c === 6 ? 'center' : 'left',
          };
        }
        r.getCell(5).numFmt = '#,##0';
        r.getCell(5).font = { name: 'Calibri', size: 10, bold: true };
      });
      ws.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: 4 + rows.length, column: 6 },
      };
    }

    const totalRow = ws.addRow(['', '', '', `JAMI (${rows.length} ta)`, expectedTotal, '']);
    totalRow.height = 22;
    for (let c = 1; c <= 6; c += 1) {
      const cell = totalRow.getCell(c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.border = TOTAL_BORDER;
      cell.font = { name: 'Calibri', size: 10, bold: true };
      cell.alignment = { vertical: 'middle', horizontal: c === 5 ? 'right' : 'left' };
    }
    totalRow.getCell(5).numFmt = '#,##0';
  };

  // --- Sheet 2: Kirimlar ---
  addTxSheet('Kirimlar', 'ARTPRINT CRM — Faol kirimlar', 'FF047857', data.incomes, s.totalIncome);

  // --- Sheet 3: Chiqimlar ---
  addTxSheet('Chiqimlar', 'ARTPRINT CRM — Faol chiqimlar', 'FFB91C1C', data.expenses, s.totalExpense);

  // --- Sheet 4: Transferlar ---
  const trSheet = wb.addWorksheet('Transferlar', { views: [{ state: 'frozen', ySplit: 4 }] });
  trSheet.columns = [
    { width: 20 },
    { width: 20 },
    { width: 20 },
    { width: 18 },
    { width: 42 },
  ];
  styleTitleBanner(trSheet, 'E', "ARTPRINT CRM — Ichki o'tkazmalar (Transferlar)", subtitle);
  const trHdr = trSheet.addRow([
    'Sana',
    'Qaysi hisobdan',
    'Qaysi hisobga',
    'Summa (UZS)',
    'Izoh',
  ]);
  styleTableHeader(trHdr, 5, 'FF2563EB');

  if (data.transfers.length === 0) {
    const empty = trSheet.addRow(["Tanlangan davrda transferlar yo'q", '', '', 0, '']);
    trSheet.mergeCells(`A${empty.number}:E${empty.number}`);
    empty.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    empty.height = 22;
  } else {
    data.transfers.forEach((row, idx) => {
      const r = trSheet.addRow([
        row.dateTime,
        sanitizeText(row.fromAccountLabel),
        sanitizeText(row.toAccountLabel),
        row.amount,
        sanitizeText(row.description),
      ]);
      r.height = 19;
      const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
      for (let c = 1; c <= 5; c += 1) {
        const cell = r.getCell(c);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = THIN_BORDER;
        cell.alignment = {
          vertical: 'middle',
          horizontal: c === 4 ? 'right' : c <= 3 ? 'center' : 'left',
        };
      }
      r.getCell(4).numFmt = '#,##0';
      r.getCell(4).font = { name: 'Calibri', size: 10, bold: true };
    });
    trSheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: 4 + data.transfers.length, column: 5 },
    };
  }
  const trTotal = trSheet.addRow(['', '', `JAMI (${data.transfers.length} ta)`, s.totalTransfers, '']);
  trTotal.height = 22;
  for (let c = 1; c <= 5; c += 1) {
    const cell = trTotal.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.border = TOTAL_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: c === 4 ? 'right' : 'left' };
  }
  trTotal.getCell(4).numFmt = '#,##0';

  // --- Sheet 5: Bekor qilingan tranzaksiyalar ---
  const cnSheet = wb.addWorksheet('Bekor qilingan tranzaksiyalar', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });
  cnSheet.columns = [
    { width: 20 },
    { width: 20 },
    { width: 18 },
    { width: 48 },
  ];
  styleTitleBanner(cnSheet, 'D', 'ARTPRINT CRM — Bekor qilingan tranzaksiyalar', subtitle);
  const cnHdr = cnSheet.addRow([
    'Sana',
    'Tranzaksiya turi',
    'Summa (UZS)',
    'Bekor qilish sababi',
  ]);
  styleTableHeader(cnHdr, 4, 'FF64748B');

  let cancelledSum = 0;
  if (data.cancelled.length === 0) {
    const empty = cnSheet.addRow(["Tanlangan davrda bekor qilingan tranzaksiyalar yo'q", '', 0, '']);
    cnSheet.mergeCells(`A${empty.number}:D${empty.number}`);
    empty.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    empty.height = 22;
  } else {
    data.cancelled.forEach((row, idx) => {
      cancelledSum += row.amount;
      const r = cnSheet.addRow([
        row.dateTime,
        sanitizeText(row.typeLabel),
        row.amount,
        sanitizeText(row.reason),
      ]);
      r.height = 19;
      const bg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
      for (let c = 1; c <= 4; c += 1) {
        const cell = r.getCell(c);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
        cell.border = THIN_BORDER;
        cell.alignment = {
          vertical: 'middle',
          horizontal: c === 3 ? 'right' : c <= 2 ? 'center' : 'left',
        };
      }
      r.getCell(3).numFmt = '#,##0';
    });
    cnSheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: 4 + data.cancelled.length, column: 4 },
    };
  }
  const cnTotal = cnSheet.addRow(['', `JAMI (${data.cancelled.length} ta)`, cancelledSum, "Balansga qo'shilmagan"]);
  cnTotal.height = 22;
  for (let c = 1; c <= 4; c += 1) {
    const cell = cnTotal.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.border = TOTAL_BORDER;
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: c === 3 ? 'right' : 'left' };
  }
  cnTotal.getCell(3).numFmt = '#,##0';

  return wb;
}

export async function exportFinancialReportToExcel(
  data: FinancialReportData,
  now: Date = new Date()
): Promise<string> {
  const wb = await buildFinancialReportWorkbook(data);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const filename = buildFinancialReportFilename('xlsx', now);
  triggerDownload(blob, filename);
  return filename;
}

// --- PDF Generation (A4, Unicode DejaVuSans for Uzbek Latin & Cyrillic) ---

export interface PdfFontBundle {
  regularBase64: string;
  boldBase64: string;
}

let cachedBrowserFonts: PdfFontBundle | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadBrowserPdfFonts(): Promise<PdfFontBundle> {
  if (cachedBrowserFonts) return cachedBrowserFonts;
  const [regRes, boldRes] = await Promise.all([
    fetch('/fonts/DejaVuSans.ttf'),
    fetch('/fonts/DejaVuSans-Bold.ttf'),
  ]);
  if (!regRes.ok || !boldRes.ok) {
    throw new Error("PDF shriftlarini yuklab bo'lmadi (/fonts/DejaVuSans.ttf).");
  }
  const [regBuf, boldBuf] = await Promise.all([regRes.arrayBuffer(), boldRes.arrayBuffer()]);
  cachedBrowserFonts = {
    regularBase64: arrayBufferToBase64(regBuf),
    boldBase64: arrayBufferToBase64(boldBuf),
  };
  return cachedBrowserFonts;
}

/**
 * Builds an A4 PDF financial report using jsPDF + jspdf-autotable + embedded DejaVuSans.
 * Strictly excludes customer, debt, and employee personal information.
 */
export async function buildFinancialReportPdf(
  data: FinancialReportData,
  fonts?: PdfFontBundle
): Promise<JsPDFType> {
  const [{ jsPDF }, autoTableMod] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable = autoTableMod.default;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  let fontName = 'helvetica';
  if (fonts) {
    doc.addFileToVFS('DejaVuSans.ttf', fonts.regularBase64);
    doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.boldBase64);
    doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
    doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
    doc.setFont('DejaVuSans', 'normal');
    fontName = 'DejaVuSans';
  }

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const s = data.summary;

  // Header band
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, 10, pageWidth - margin * 2, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont(fontName, 'bold');
  doc.setFontSize(14);
  doc.text('ARTPRINT CRM — Kirim va Chiqim Hisoboti', margin + 5, 19);
  doc.setFont(fontName, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Davr: ${data.periodLabel}  ·  Sana: ${data.generatedAt} (Asia/Tashkent)`,
    margin + 5,
    25.5
  );

  // Summary KPI Table
  let y = 34;
  doc.setTextColor(15, 23, 42);
  doc.setFont(fontName, 'bold');
  doc.setFontSize(10);
  doc.text('Umumiy moliyaviy ko‘rsatkichlar', margin, y);
  y += 2;

  const summaryRows: Array<[string, string]> = [
    ['Jami kirim', formatUzs(s.totalIncome)],
    ['Jami chiqim', formatUzs(s.totalExpense)],
    ['Sof moliyaviy natija', formatUzs(s.netResult)],
    ['Naqd pul kirimi / chiqimi', `${formatUzs(s.cashIncome)}  /  ${formatUzs(s.cashExpense)}`],
    ['Naqd sof oqim (transfer bilan)', formatUzs(s.cashNetFlow)],
    ['Karta kirimi / chiqimi', `${formatUzs(s.cardIncome)}  /  ${formatUzs(s.cardExpense)}`],
    ['Karta sof oqim (transfer bilan)', formatUzs(s.cardNetFlow)],
    ['Jami transferlar', `${formatUzs(s.totalTransfers)} (${s.transferCount} ta)`],
    ['Faol / Bekor qilingan tranzaksiyalar', `${s.activeCount} ta faol  /  ${s.cancelledCount} ta bekor`],
  ];
  if (s.missingPaymentMethodCount > 0) {
    summaryRows.push([
      'To‘lov turi ko‘rsatilmagan',
      `Kirim: ${formatUzs(s.unclassifiedIncome)} / Chiqim: ${formatUzs(s.unclassifiedExpense)} (${s.missingPaymentMethodCount} ta)`,
    ]);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Ko‘rsatkich', 'Qiymat']],
    body: summaryRows,
    styles: { font: fontName, fontSize: 8.5, cellPadding: 2.3, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 80, fontStyle: 'bold' },
      1: { halign: 'right' },
    },
  });

  const getLastY = () => ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;

  // Helper for section headings + tables
  const drawSection = (
    heading: string,
    head: string[][],
    body: Array<Array<string | number>>,
    headColor: [number, number, number],
    columnStyles: Record<number, { cellWidth?: number; halign?: 'left' | 'center' | 'right' }>
  ) => {
    let startY = getLastY();
    if (startY > 258) {
      doc.addPage();
      startY = 16;
    }
    doc.setFont(fontName, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(heading, margin, startY);

    autoTable(doc, {
      startY: startY + 2,
      margin: { left: margin, right: margin, bottom: 16 },
      head,
      body,
      styles: { font: fontName, fontSize: 7.5, cellPadding: 2, overflow: 'linebreak', textColor: [15, 23, 42] },
      headStyles: { fillColor: headColor, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles,
      showHead: 'everyPage',
    });
  };

  // Kirimlar table
  drawSection(
    `Kirimlar (${data.incomes.length} ta · Jami: ${formatUzs(s.totalIncome)})`,
    [['Sana va vaqt', 'Raqam', 'Kategoriya', 'Izoh', 'Summa (UZS)', 'To‘lov usuli']],
    data.incomes.length > 0
      ? data.incomes.map((r) => [r.dateTime, r.txNumber, r.category, r.description, formatUzs(r.amount), r.paymentMethodLabel])
      : [['Tanlangan davrda kirimlar yo‘q', '', '', '', '', '']],
    [4, 120, 87],
    {
      0: { cellWidth: 27 },
      1: { cellWidth: 29 },
      2: { cellWidth: 28 },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 21, halign: 'center' },
    }
  );

  // Chiqimlar table
  drawSection(
    `Chiqimlar (${data.expenses.length} ta · Jami: ${formatUzs(s.totalExpense)})`,
    [['Sana va vaqt', 'Raqam', 'Kategoriya', 'Izoh', 'Summa (UZS)', 'To‘lov usuli']],
    data.expenses.length > 0
      ? data.expenses.map((r) => [r.dateTime, r.txNumber, r.category, r.description, formatUzs(r.amount), r.paymentMethodLabel])
      : [['Tanlangan davrda chiqimlar yo‘q', '', '', '', '', '']],
    [185, 28, 28],
    {
      0: { cellWidth: 27 },
      1: { cellWidth: 29 },
      2: { cellWidth: 28 },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 21, halign: 'center' },
    }
  );

  // Transferlar table
  drawSection(
    `Transferlar (${data.transfers.length} ta · Jami: ${formatUzs(s.totalTransfers)})`,
    [['Sana', 'Qaysi hisobdan', 'Qaysi hisobga', 'Summa (UZS)', 'Izoh']],
    data.transfers.length > 0
      ? data.transfers.map((r) => [r.dateTime, r.fromAccountLabel, r.toAccountLabel, formatUzs(r.amount), r.description])
      : [['Tanlangan davrda transferlar yo‘q', '', '', '', '']],
    [37, 99, 235],
    {
      0: { cellWidth: 29 },
      1: { cellWidth: 26, halign: 'center' },
      2: { cellWidth: 26, halign: 'center' },
      3: { cellWidth: 30, halign: 'right' },
    }
  );

  // Bekor qilingan operatsiyalar table
  const cancelledTotal = data.cancelled.reduce((acc, r) => acc + r.amount, 0);
  drawSection(
    `Bekor qilingan operatsiyalar (${data.cancelled.length} ta · Jami: ${formatUzs(cancelledTotal)})`,
    [['Sana', 'Tranzaksiya turi', 'Summa (UZS)', 'Bekor qilish sababi']],
    data.cancelled.length > 0
      ? data.cancelled.map((r) => [r.dateTime, r.typeLabel, formatUzs(r.amount), r.reason])
      : [['Tanlangan davrda bekor qilingan operatsiyalar yo‘q', '', '', '']],
    [100, 116, 139],
    {
      0: { cellWidth: 30 },
      1: { cellWidth: 30, halign: 'center' },
      2: { cellWidth: 30, halign: 'right' },
    }
  );

  // Page numbers & footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 11, pageWidth - margin, pageHeight - 11);
    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('ARTPRINT CRM · Kirim va chiqim moliyaviy hisoboti', margin, pageHeight - 6.5);
    doc.text(`Sahifa ${i} / ${totalPages}`, pageWidth - margin, pageHeight - 6.5, { align: 'right' });
  }

  return doc;
}

export async function exportFinancialReportToPdf(
  data: FinancialReportData,
  now: Date = new Date()
): Promise<string> {
  const fonts = await loadBrowserPdfFonts();
  const doc = await buildFinancialReportPdf(data, fonts);
  const filename = buildFinancialReportFilename('pdf', now);
  doc.save(filename);
  return filename;
}
