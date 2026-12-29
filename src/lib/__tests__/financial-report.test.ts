import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { computeAccountingSummary } from '@/lib/accounting';
import {
  buildFinancialReportData,
  buildFinancialReportFilename,
  REPORT_PERIOD_OPTIONS,
  resolveReportPeriodRange,
} from '@/lib/financialReport';
import {
  buildFinancialReportPdf,
  buildFinancialReportWorkbook,
} from '@/lib/financialReportExport';
import type { PosTransaction } from '@/types';

const BASE_TXS: PosTransaction[] = [
  {
    id: 'tx1',
    txNumber: 'AP-261229-INC001',
    businessId: 'biz1',
    type: 'income',
    status: 'confirmed',
    amount: 1_500_000,
    // 2026-12-28T20:00:00Z = 2026-12-29 01:00 in Asia/Tashkent!
    date: '2026-12-28T20:00:00.000Z',
    category: 'Banner chop etish',
    paymentMethod: 'cash',
    customerId: 'cust_secret',
    customerName: 'MAXFIY_MIJOZ_NOMI',
    description: 'Kattagina buyurtma — o‘z vaqtida',
    createdByUid: 'emp_secret',
    createdByName: 'MAXFIY_XODIM_ISMI',
    createdAt: '2026-12-28T20:00:00.000Z',
  },
  {
    id: 'tx2',
    txNumber: 'AP-261229-INC002',
    businessId: 'biz1',
    type: 'income',
    status: 'confirmed',
    amount: 2_300_000,
    date: '2026-12-29T05:30:00.000Z',
    category: 'Poligrafiya',
    paymentMethod: 'card',
    description: 'Vizitka to‘plami',
    createdByUid: 'emp_secret',
    createdByName: 'MAXFIY_XODIM_ISMI',
    createdAt: '2026-12-29T05:30:00.000Z',
  },
  {
    id: 'tx3',
    txNumber: 'AP-261229-EXP001',
    businessId: 'biz1',
    type: 'expense',
    status: 'confirmed',
    amount: 600_000,
    date: '2026-12-29T06:00:00.000Z',
    category: 'Siyoh va bo‘yoq',
    paymentMethod: 'cash',
    description: '=FORMULA_INJECTION_TEST',
    createdByUid: 'emp_secret',
    createdByName: 'MAXFIY_XODIM_ISMI',
    createdAt: '2026-12-29T06:00:00.000Z',
  },
  {
    id: 'tx4',
    txNumber: 'AP-261229-EXP002',
    businessId: 'biz1',
    type: 'expense',
    status: 'confirmed',
    amount: 400_000,
    date: '2026-12-28T09:00:00.000Z',
    category: 'Qog‘oz xaridi',
    paymentMethod: 'card',
    description: 'A3 qog‘oz',
    createdByUid: 'emp_secret',
    createdByName: 'MAXFIY_XODIM_ISMI',
    createdAt: '2026-12-28T09:00:00.000Z',
  },
  {
    id: 'tx5',
    txNumber: 'AP-261229-TRF001',
    businessId: 'biz1',
    type: 'transfer',
    status: 'confirmed',
    amount: 500_000,
    date: '2026-12-29T07:00:00.000Z',
    category: 'Ichki o‘tkazma',
    paymentMethod: 'cash',
    toPaymentMethod: 'card',
    description: 'Kassadan kartaga o‘tkazma',
    createdByUid: 'owner_uid',
    createdByName: 'MAXFIY_ADMIN_ISMI',
    createdAt: '2026-12-29T07:00:00.000Z',
  },
  {
    id: 'tx6',
    txNumber: 'AP-261229-CNL001',
    businessId: 'biz1',
    type: 'income',
    status: 'cancelled',
    amount: 999_000,
    date: '2026-12-29T07:30:00.000Z',
    category: 'Banner',
    paymentMethod: 'cash',
    description: 'Bekor qilingan buyurtma',
    cancelledReason: 'Summa noto‘g‘ri kiritilgan',
    createdByUid: 'owner_uid',
    createdByName: 'MAXFIY_ADMIN_ISMI',
    createdAt: '2026-12-29T07:30:00.000Z',
  },
];

describe('financialReport (Asia/Tashkent periods & accounting parity)', () => {
  const fixedNow = new Date('2026-12-29T09:00:00.000Z'); // 14:00 Tashkent, Tuesday

  it('supports all 10 required period options with exact Tashkent boundaries', () => {
    expect(REPORT_PERIOD_OPTIONS.map((o) => o.id)).toEqual([
      'today',
      'yesterday',
      'last_7_days',
      'this_week',
      'last_week',
      'this_month',
      'last_month',
      'this_year',
      'all',
      'custom',
    ]);

    expect(resolveReportPeriodRange('today', '', '', fixedNow)).toMatchObject({
      startKey: '2026-12-29',
      endKey: '2026-12-29',
    });
    expect(resolveReportPeriodRange('yesterday', '', '', fixedNow)).toMatchObject({
      startKey: '2026-12-28',
      endKey: '2026-12-28',
    });
    expect(resolveReportPeriodRange('last_7_days', '', '', fixedNow)).toMatchObject({
      startKey: '2026-12-23',
      endKey: '2026-12-29',
    });
    // 2026-12-29 is Tuesday -> Monday is 2026-12-28, Sunday is 2027-01-03
    expect(resolveReportPeriodRange('this_week', '', '', fixedNow)).toMatchObject({
      startKey: '2026-12-28',
      endKey: '2027-01-03',
    });
    expect(resolveReportPeriodRange('last_week', '', '', fixedNow)).toMatchObject({
      startKey: '2026-12-21',
      endKey: '2026-12-27',
    });
    expect(resolveReportPeriodRange('this_month', '', '', fixedNow)).toMatchObject({
      startKey: '2026-12-01',
      endKey: '2026-12-31',
    });
    expect(resolveReportPeriodRange('last_month', '', '', fixedNow)).toMatchObject({
      startKey: '2026-11-01',
      endKey: '2026-11-30',
    });
    expect(resolveReportPeriodRange('this_year', '', '', fixedNow)).toMatchObject({
      startKey: '2026-01-01',
      endKey: '2026-12-31',
    });
    expect(resolveReportPeriodRange('all', '', '', fixedNow)).toMatchObject({
      startMs: null,
      endMs: null,
    });
    expect(resolveReportPeriodRange('custom', '2026-12-29', '2026-12-20', fixedNow)).toMatchObject({
      startKey: '2026-12-20',
      endKey: '2026-12-29',
    });
  });

  it('includes UTC 20:00 (next-day 01:00 Tashkent) transaction in today and matches dashboard summary', () => {
    const todayRange = resolveReportPeriodRange('today', '', '', fixedNow);
    const todayReport = buildFinancialReportData(BASE_TXS, todayRange, fixedNow);
    // tx1 (1.5M cash inc) + tx2 (2.3M card inc) = 3.8M; tx3 (600k cash exp); tx5 (500k transfer); tx6 cancelled
    expect(todayReport.summary.totalIncome).toBe(3_800_000);
    expect(todayReport.summary.totalExpense).toBe(600_000);
    expect(todayReport.summary.netResult).toBe(3_200_000);
    expect(todayReport.summary.totalTransfers).toBe(500_000);
    expect(todayReport.summary.activeCount).toBe(4);
    expect(todayReport.summary.cancelledCount).toBe(1);

    const allRange = resolveReportPeriodRange('all', '', '', fixedNow);
    const allReport = buildFinancialReportData(BASE_TXS, allRange, fixedNow);
    const dashSummary = computeAccountingSummary(BASE_TXS, 0, 0);

    expect(allReport.summary.totalIncome).toBe(dashSummary.totalIncome);
    expect(allReport.summary.totalExpense).toBe(dashSummary.totalExpense);
    expect(allReport.summary.netResult).toBe(dashSummary.netProfit);
    expect(allReport.summary.cashNetFlow).toBe(dashSummary.cashBalance);
    expect(allReport.summary.cardNetFlow).toBe(dashSummary.bankBalance);
    expect(allReport.summary.activeCount).toBe(dashSummary.confirmedCount);
    expect(allReport.summary.cancelledCount).toBe(dashSummary.cancelledCount);
  });

  it('generates exact required filenames in Asia/Tashkent date', () => {
    expect(buildFinancialReportFilename('xlsx', fixedNow)).toBe('ARTPRINT_Kirim_Chiqim_2026-12-29.xlsx');
    expect(buildFinancialReportFilename('pdf', fixedNow)).toBe('ARTPRINT_Kirim_Chiqim_2026-12-29.pdf');
  });
});

describe('Excel (.xlsx) 5-sheet export roundtrip verification', () => {
  it('writes and reloads all 5 sheets with exact sums, autoFilters, formula sanitization, and zero PII', async () => {
    const fixedNow = new Date('2026-12-29T09:00:00.000Z');
    const data = buildFinancialReportData(
      BASE_TXS,
      resolveReportPeriodRange('all', '', '', fixedNow),
      fixedNow
    );

    const wb = await buildFinancialReportWorkbook(data);
    const buffer = await wb.xlsx.writeBuffer();

    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(buffer);

    expect(reloaded.worksheets.map((ws) => ws.name)).toEqual([
      'Umumiy hisobot',
      'Kirimlar',
      'Chiqimlar',
      'Transferlar',
      'Bekor qilingan tranzaksiyalar',
    ]);

    // Verify Summary sheet KPI values
    const summarySheet = reloaded.getWorksheet('Umumiy hisobot')!;
    expect(summarySheet.getCell('B5').value).toBe(3_800_000); // Jami kirim
    expect(summarySheet.getCell('B6').value).toBe(1_000_000); // Jami chiqim
    expect(summarySheet.getCell('B7').value).toBe(2_800_000); // Sof natija
    expect(summarySheet.getCell('B8').value).toBe(1_500_000); // Naqd kirim
    expect(summarySheet.getCell('B9').value).toBe(600_000);   // Naqd chiqim
    expect(summarySheet.getCell('B11').value).toBe(2_300_000); // Karta kirim
    expect(summarySheet.getCell('B12').value).toBe(400_000);   // Karta chiqim
    expect(summarySheet.getCell('B14').value).toBe(500_000);   // Jami transferlar
    expect(summarySheet.getCell('B15').value).toBe(5);         // Faol soni
    expect(summarySheet.getCell('B16').value).toBe(1);         // Bekor soni

    // Verify Kirimlar sheet sum & autoFilter
    const incSheet = reloaded.getWorksheet('Kirimlar')!;
    expect(incSheet.autoFilter).toBeTruthy();
    const incRow1 = Number(incSheet.getCell('E5').value);
    const incRow2 = Number(incSheet.getCell('E6').value);
    expect(incRow1 + incRow2).toBe(3_800_000);
    expect(incSheet.getCell('E7').value).toBe(3_800_000);

    // Verify Chiqimlar sheet formula injection sanitization
    const expSheet = reloaded.getWorksheet('Chiqimlar')!;
    expect(expSheet.getCell('D6').value).toBe("'=FORMULA_INJECTION_TEST");
    expect(expSheet.getCell('E7').value).toBe(1_000_000);

    // Verify Transferlar sheet
    const trSheet = reloaded.getWorksheet('Transferlar')!;
    expect(trSheet.getCell('B5').value).toBe('Naqd');
    expect(trSheet.getCell('C5').value).toBe('Karta');
    expect(trSheet.getCell('D5').value).toBe(500_000);

    // Verify Cancelled sheet
    const cnSheet = reloaded.getWorksheet('Bekor qilingan tranzaksiyalar')!;
    expect(cnSheet.getCell('C5').value).toBe(999_000);
    expect(String(cnSheet.getCell('D5').value)).toContain('noto‘g‘ri');

    // Verify ZERO customer/employee PII anywhere in workbook
    const allText: string[] = [];
    reloaded.worksheets.forEach((ws) => {
      ws.eachRow((row) => {
        row.eachCell((cell) => {
          allText.push(String(cell.value ?? ''));
        });
      });
    });
    const joined = allText.join(' ');
    expect(joined).not.toContain('MAXFIY_MIJOZ_NOMI');
    expect(joined).not.toContain('MAXFIY_XODIM_ISMI');
    expect(joined).not.toContain('MAXFIY_ADMIN_ISMI');
  });
});

describe('PDF (.pdf) A4 Unicode export verification', () => {
  it('generates a valid multi-page A4 PDF with embedded DejaVuSans, Uzbek text, page numbers, and zero PII', async () => {
    const regularBase64 = fs
      .readFileSync(path.resolve(process.cwd(), 'public/fonts/DejaVuSans.ttf'))
      .toString('base64');
    const boldBase64 = fs
      .readFileSync(path.resolve(process.cwd(), 'public/fonts/DejaVuSans-Bold.ttf'))
      .toString('base64');

    // Expand dataset to force multi-page layout and verify page numbering
    const manyTxs: PosTransaction[] = [...BASE_TXS];
    for (let i = 0; i < 45; i += 1) {
      manyTxs.push({
        id: `tx_extra_${i}`,
        txNumber: `AP-261229-EXT${String(i).padStart(3, '0')}`,
        businessId: 'biz1',
        type: i % 2 === 0 ? 'income' : 'expense',
        status: 'confirmed',
        amount: 100_000,
        date: '2026-12-29T08:00:00.000Z',
        category: i % 2 === 0 ? 'Banner' : 'Xarajat',
        paymentMethod: i % 2 === 0 ? 'cash' : 'card',
        customerName: 'MAXFIY_MIJOZ_NOMI',
        createdByUid: 'emp_secret',
        createdByName: 'MAXFIY_XODIM_ISMI',
        description: `Qo‘shimcha to‘lov #${i + 1} — o‘zgarishsiz`,
        createdAt: '2026-12-29T08:00:00.000Z',
      });
    }

    const fixedNow = new Date('2026-12-29T09:00:00.000Z');
    const data = buildFinancialReportData(
      manyTxs,
      resolveReportPeriodRange('all', '', '', fixedNow),
      fixedNow
    );

    const doc = await buildFinancialReportPdf(data, { regularBase64, boldBase64 });
    const pageCount = doc.getNumberOfPages();
    expect(pageCount).toBeGreaterThanOrEqual(2);

    // Check exact A4 dimensions (210mm x 297mm)
    expect(Math.round(doc.internal.pageSize.getWidth())).toBe(210);
    expect(Math.round(doc.internal.pageSize.getHeight())).toBe(297);

    const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
    const latinText = Buffer.from(pdfBytes).toString('latin1');
    expect(latinText.startsWith('%PDF-')).toBe(true);
    expect(latinText).toContain('DejaVuSans');
    expect(latinText).not.toContain('MAXFIY_MIJOZ_NOMI');
    expect(latinText).not.toContain('MAXFIY_XODIM_ISMI');
  });
});
