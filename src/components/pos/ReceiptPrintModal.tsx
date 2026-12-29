"use client";

import * as React from 'react';
import { Printer, FileText, Receipt } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { formatPaymentMethodLabel, TRANSACTION_TYPE_LABELS, type PosTransaction } from '@/types';
import { formatUzs } from '@/lib/currencyUtils';
import { formatDateTimeUz } from '@/lib/dateUtils';
import { usePosData } from '@/contexts/PosDataContext';

interface ReceiptPrintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: PosTransaction | null;
}

export function ReceiptPrintModal({ open, onOpenChange, transaction }: ReceiptPrintModalProps) {
  const { business } = usePosData();
  const [formatMode, setFormatMode] = React.useState<'thermal' | 'a4'>('thermal');

  if (!transaction) return null;

  const handlePrint = () => {
    document.body.classList.add('print-receipt-mode');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('print-receipt-mode');
    }, 500);
  };

  const isIncome = transaction.type === 'income';
  const isExpense = transaction.type === 'expense';
  const paymentDisplay =
    transaction.type === 'transfer' && transaction.toPaymentMethod
      ? `${formatPaymentMethodLabel(transaction.paymentMethod)} → ${formatPaymentMethodLabel(transaction.toPaymentMethod)}`
      : formatPaymentMethodLabel(transaction.paymentMethod);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] p-0 overflow-hidden bg-card border-border rounded-xl">
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-border bg-muted/40">
          <DialogHeader className="space-y-0 text-left">
            <DialogTitle className="text-base font-semibold text-foreground">
              Chekni chop etish
            </DialogTitle>
          </DialogHeader>
          <div className="flex items-center gap-2 pr-8">
            <div className="flex items-center gap-1 p-0.5 bg-muted rounded-lg border border-border">
              <button
                type="button"
                onClick={() => setFormatMode('thermal')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  formatMode === 'thermal'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                Termal (80mm)
              </button>
              <button
                type="button"
                onClick={() => setFormatMode('a4')}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  formatMode === 'a4'
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                A4 varaq
              </button>
            </div>
          </div>
        </div>

        <div className="p-5 bg-muted/30 max-h-[70vh] overflow-y-auto">
          <div
            id="artprint-receipt-root"
            className={`mx-auto bg-white text-slate-900 border border-slate-200 rounded-lg shadow-sm ${
              formatMode === 'thermal'
                ? 'thermal-mode max-w-[300px] p-5 text-[12px] font-mono'
                : 'max-w-[500px] p-8 text-sm'
            }`}
          >
            {/* Header */}
            <div className="text-center border-b border-dashed border-slate-300 pb-4 mb-4">
              <div className="flex justify-center mb-2">
                <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
                  <rect width="36" height="36" rx="8" fill="#1E3A5F" />
                  <path
                    d="M18 7.5L27 27H22.8L20.9 22.6H15.1L13.2 27H9L18 7.5ZM18 13.8L16.2 19.1H19.8L18 13.8Z"
                    fill="#FFFFFF"
                  />
                  <rect x="24" y="8" width="4" height="4" rx="1" fill="#10B981" />
                </svg>
              </div>
              <div className={`font-bold tracking-wide text-slate-900 ${formatMode === 'thermal' ? 'text-base' : 'text-xl'}`}>
                {business?.name || 'ARTPRINT'}
              </div>
              {business?.address && (
                <div className="text-[11px] text-slate-600 mt-0.5">{business.address}</div>
              )}
              {business?.phone && (
                <div className="text-[11px] text-slate-600">Tel: {business.phone}</div>
              )}
              <div className="text-[11px] uppercase tracking-wider text-slate-500 mt-2">
                {TRANSACTION_TYPE_LABELS[transaction.type]} kvitansiyasi
              </div>
            </div>

            {transaction.status === 'cancelled' && (
              <div className="mb-3 py-1.5 px-2 text-center border border-red-400 bg-red-50 text-red-700 font-semibold text-xs rounded">
                BEKOR QILINGAN
              </div>
            )}

            {/* Metadata rows */}
            <div className="space-y-2 border-b border-dashed border-slate-300 pb-4 mb-4">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Chek №:</span>
                <span className="font-semibold tabular-nums">{transaction.txNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Sana va vaqt:</span>
                <span className="tabular-nums">{formatDateTimeUz(transaction.date)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Tranzaksiya turi:</span>
                <span className="font-semibold">{TRANSACTION_TYPE_LABELS[transaction.type]}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Toifa:</span>
                <span className="text-right">{transaction.category}</span>
              </div>
              {transaction.customerName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Mijoz:</span>
                  <span className="text-right font-medium">{transaction.customerName}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">To&apos;lov usuli:</span>
                <span className="text-right">{paymentDisplay}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Mas&apos;ul xodim:</span>
                <span className="text-right">{transaction.createdByName}</span>
              </div>
            </div>

            {transaction.description && (
              <div className="border-b border-dashed border-slate-300 pb-4 mb-4">
                <div className="text-[11px] text-slate-500 mb-1">Izoh:</div>
                <div className="text-slate-800 whitespace-pre-wrap break-words">
                  {transaction.description}
                </div>
              </div>
            )}

            {/* Total */}
            <div className="flex items-center justify-between py-2 border-b border-dashed border-slate-300 mb-4">
              <span className="font-bold text-slate-900">JAMI SUMMA:</span>
              <span
                className={`font-bold tabular-nums ${
                  formatMode === 'thermal' ? 'text-base' : 'text-xl'
                } ${
                  isIncome
                    ? 'text-emerald-700'
                    : isExpense
                      ? 'text-red-700'
                      : 'text-slate-900'
                }`}
              >
                {formatUzs(transaction.amount)}
              </span>
            </div>

            {formatMode === 'a4' && (
              <div className="grid grid-cols-2 gap-8 pt-6 pb-4 text-xs text-slate-600">
                <div>
                  <div>Topshirdi / Mijoz:</div>
                  <div className="mt-6 border-b border-slate-400" />
                </div>
                <div>
                  <div>Qabul qildi ({transaction.createdByName}):</div>
                  <div className="mt-6 border-b border-slate-400" />
                </div>
              </div>
            )}

            <div className="text-center text-[11px] font-medium text-slate-600 mt-2">
              Chekni yo&apos;qotmang bu cheksiz buyurtmangizni qabul qila olmaysiz
            </div>
          </div>
        </div>

        <div className="no-print flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-border bg-card">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Yopish
          </Button>
          <Button
            type="button"
            onClick={handlePrint}
            className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
          >
            <Printer className="h-4 w-4" />
            Chop etish
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
