"use client";

import * as React from 'react';
import { Check, ChevronDown, Phone, Plus, Search, UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { filterCustomersByQuery, formatTelegramUsername } from '@/lib/customerUtils';
import type { Customer } from '@/types';

interface CustomerPickerProps {
  customers: ReadonlyArray<Customer>;
  selectedCustomerId: string;
  onSelect: (customerId: string) => void;
  onAddClick?: () => void;
  canAddCustomer?: boolean;
  required?: boolean;
  error?: string | null;
  label?: string;
  id?: string;
}

export function CustomerPicker({
  customers,
  selectedCustomerId,
  onSelect,
  onAddClick,
  canAddCustomer = false,
  required = false,
  error = null,
  label = 'Mijoz',
  id = 'customer-picker-input',
}: CustomerPickerProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  const selectedCustomer = React.useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const filtered = React.useMemo(
    () => filterCustomersByQuery(customers, query).slice(0, 60),
    [customers, query]
  );

  React.useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  React.useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else {
      setQuery('');
    }
  }, [open]);

  const handleChoose = (customer: Customer) => {
    onSelect(customer.id);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="flex items-center gap-1">
          {label}
          {required && <span className="text-red-500">*</span>}
        </Label>
        <div className="flex items-center gap-2">
          {required && !selectedCustomer && (
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Tanlash majburiy
            </span>
          )}
          {canAddCustomer && onAddClick && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onAddClick}
              className="h-7 px-2.5 text-xs font-medium gap-1 border-primary/30 text-primary hover:bg-primary/5 hover:text-primary shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Mijoz qo&apos;shish
            </Button>
          )}
        </div>
      </div>

      {/* Selected customer display with quick Replace / Clear */}
      {selectedCustomer && !open ? (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 bg-background transition-colors ${
            error ? 'border-destructive' : 'border-emerald-500/50 bg-emerald-50/40 dark:bg-emerald-950/15'
          }`}
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600/10 text-emerald-700 dark:text-emerald-400">
              <UserRound className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground truncate">
                {selectedCustomer.name}
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                {selectedCustomer.phone ? (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="h-3 w-3" />
                    {selectedCustomer.phone}
                  </span>
                ) : (
                  <span>Telefon kiritilmagan</span>
                )}
                {selectedCustomer.telegramUsername && (
                  <span className="truncate">{formatTelegramUsername(selectedCustomer.telegramUsername)}</span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setOpen(true)}
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              Almashtirish
            </Button>
            <button
              type="button"
              onClick={() => onSelect('')}
              aria-label="Tanlangan mijozni olib tashlash"
              title="Olib tashlash"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="relative">
          <button
            id={id}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-haspopup="listbox"
            className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 text-sm bg-background text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              error ? 'border-destructive' : 'border-input hover:bg-muted/40'
            }`}
          >
            <span className={selectedCustomer ? 'text-foreground font-medium truncate' : 'text-muted-foreground truncate'}>
              {selectedCustomer
                ? `${selectedCustomer.name}${selectedCustomer.phone ? ` — ${selectedCustomer.phone}` : ''}`
                : "Mijozni qidiring yoki tanlang..."}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>

          {open && (
            <div className="absolute left-0 right-0 z-50 mt-1.5 rounded-xl border border-border bg-card shadow-lg overflow-hidden">
              <div className="p-2 border-b border-border bg-muted/30">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                  <Input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ism yoki telefon bo'yicha qidirish..."
                    className="h-9 pl-8 pr-8 text-sm bg-background"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Qidiruvni tozalash"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div role="listbox" className="max-h-56 overflow-y-auto py-1">
                {filtered.length === 0 ? (
                  <div className="px-3 py-5 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {customers.length === 0
                        ? "Hozircha mijozlar qo'shilmagan."
                        : "Qidiruv bo'yicha mijoz topilmadi."}
                    </p>
                    {canAddCustomer && onAddClick && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setOpen(false);
                          onAddClick();
                        }}
                        className="h-8 gap-1 text-xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Yangi mijoz qo&apos;shish
                      </Button>
                    )}
                  </div>
                ) : (
                  filtered.map((c) => {
                    const active = c.id === selectedCustomerId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => handleChoose(c)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                          active
                            ? 'bg-primary/10 text-primary'
                            : 'hover:bg-muted/60 text-foreground'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{c.name}</div>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                            {c.phone && <span className="font-mono">{c.phone}</span>}
                            {c.telegramUsername && (
                              <span className="truncate">{formatTelegramUsername(c.telegramUsername)}</span>
                            )}
                          </div>
                        </div>
                        {active && <Check className="h-4 w-4 shrink-0 text-primary" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {error && <p className="text-xs font-medium text-destructive">{error}</p>}
    </div>
  );
}
