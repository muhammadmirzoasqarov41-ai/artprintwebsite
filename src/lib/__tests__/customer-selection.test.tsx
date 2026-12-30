import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CustomerPicker } from '@/components/pos/CustomerPicker';
import { QuickAddCustomerModal } from '@/components/pos/QuickAddCustomerModal';
import {
  filterCustomersByQuery,
  formatTelegramUsername,
  normalizePhoneKey,
  normalizeTelegramUsername,
  validateCustomerInput,
  validateCustomerPhone,
} from '@/lib/customerUtils';
import type { Customer } from '@/types';

const SAMPLE_CUSTOMERS: Customer[] = [
  {
    id: 'c1',
    businessId: 'biz1',
    name: 'Mega Stroy MCHJ',
    phone: '+998 90 123 45 67',
    telegramUsername: 'megastroy_uz',
    note: 'Doimiy mijoz',
    createdByUid: 'u1',
    createdAt: '2026-12-20T10:00:00.000Z',
  },
  {
    id: 'c2',
    businessId: 'biz1',
    name: 'Sardor Print',
    phone: '+998 99 765 43 21',
    note: '',
    createdByUid: 'u1',
    createdAt: '2026-12-21T10:00:00.000Z',
  },
];

describe('customerUtils validation and search helpers', () => {
  it('normalizes phone keys across local and +998 formats', () => {
    expect(normalizePhoneKey('+998 90 123 45 67')).toBe('998901234567');
    expect(normalizePhoneKey('90 123-45-67')).toBe('998901234567');
    expect(validateCustomerPhone('90 123 45 67').ok).toBe(true);
    expect(validateCustomerPhone('12345').ok).toBe(false);
    expect(validateCustomerPhone('').ok).toBe(false);
  });

  it('prevents duplicate customers with matching phone numbers', () => {
    const res = validateCustomerInput(
      { name: 'Yangi nom', phone: '90 123 45 67' },
      SAMPLE_CUSTOMERS,
      { requirePhone: true }
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('Mega Stroy MCHJ');
    }

    // Editing the same customer should not conflict with itself
    const editRes = validateCustomerInput(
      { name: 'Mega Stroy Updated', phone: '+998 90 123 45 67' },
      SAMPLE_CUSTOMERS,
      { requirePhone: true, excludeCustomerId: 'c1' }
    );
    expect(editRes.ok).toBe(true);
  });

  it('accepts optional Telegram username with or without @ and allows blank', () => {
    expect(normalizeTelegramUsername('')).toEqual({ ok: true, value: '' });
    expect(normalizeTelegramUsername('@artprint_client')).toEqual({
      ok: true,
      value: 'artprint_client',
    });
    expect(normalizeTelegramUsername('artprint_client')).toEqual({
      ok: true,
      value: 'artprint_client',
    });
    expect(normalizeTelegramUsername('@ab').ok).toBe(false);
    expect(formatTelegramUsername('artprint_client')).toBe('@artprint_client');
    expect(formatTelegramUsername('')).toBe('');
  });

  it('filters customers by name, phone, digits-only, and telegram username', () => {
    expect(filterCustomersByQuery(SAMPLE_CUSTOMERS, 'sardor').map((c) => c.id)).toEqual(['c2']);
    expect(filterCustomersByQuery(SAMPLE_CUSTOMERS, '901234567').map((c) => c.id)).toEqual(['c1']);
    expect(filterCustomersByQuery(SAMPLE_CUSTOMERS, '+998 99').map((c) => c.id)).toEqual(['c2']);
    expect(filterCustomersByQuery(SAMPLE_CUSTOMERS, '@megastroy').map((c) => c.id)).toEqual(['c1']);
  });
});

describe('CustomerPicker component', () => {
  it('searches and selects a customer, displays name/phone, and allows clearing', () => {
    const onSelect = vi.fn();
    const { rerender } = render(
      <CustomerPicker
        customers={SAMPLE_CUSTOMERS}
        selectedCustomerId=""
        onSelect={onSelect}
        canAddCustomer
        onAddClick={() => {}}
        required
        error="Iltimos, mijozni tanlang"
      />
    );

    expect(screen.getByText('Iltimos, mijozni tanlang')).toBeInTheDocument();
    expect(screen.getByText(/Mijozni qidiring yoki tanlang/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Mijoz\*/i }));
    const search = screen.getByPlaceholderText(/Ism yoki telefon bo'yicha qidirish/i);
    fireEvent.change(search, { target: { value: '765' } });
    fireEvent.click(screen.getByRole('option', { name: /Sardor Print/i }));
    expect(onSelect).toHaveBeenCalledWith('c2');

    rerender(
      <CustomerPicker
        customers={SAMPLE_CUSTOMERS}
        selectedCustomerId="c2"
        onSelect={onSelect}
        canAddCustomer
        onAddClick={() => {}}
        required
      />
    );
    expect(screen.getByText('Sardor Print')).toBeInTheDocument();
    expect(screen.getByText('+998 99 765 43 21')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tanlangan mijozni olib tashlash/i }));
    expect(onSelect).toHaveBeenCalledWith('');
  });
});

describe('QuickAddCustomerModal component', () => {
  it('blocks duplicate phone and allows creating without telegram/note, then auto-closes and selects', async () => {
    const createdCustomer: Customer = {
      id: 'c3',
      businessId: 'biz1',
      name: 'Art Dizayn',
      phone: '+998 91 555 66 77',
      note: '',
      createdByUid: 'u1',
      createdAt: '2026-12-30T10:00:00.000Z',
    };
    const onCreateCustomer = vi.fn().mockResolvedValue(createdCustomer);
    const onCreated = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <QuickAddCustomerModal
        open
        onOpenChange={onOpenChange}
        existingCustomers={SAMPLE_CUSTOMERS}
        onCreateCustomer={onCreateCustomer}
        onCreated={onCreated}
      />
    );

    // Duplicate phone blocked
    fireEvent.change(screen.getByLabelText(/Mijoz ismi/i), { target: { value: 'Dublikat' } });
    fireEvent.change(screen.getByLabelText(/Telefon raqami/i), { target: { value: '90 123 45 67' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    expect(await screen.findByText(/Bu telefon raqamli mijoz allaqachon mavjud/i)).toBeInTheDocument();
    expect(onCreateCustomer).not.toHaveBeenCalled();

    // Valid customer without Telegram and note succeeds
    fireEvent.change(screen.getByLabelText(/Mijoz ismi/i), { target: { value: '  Art Dizayn  ' } });
    fireEvent.change(screen.getByLabelText(/Telefon raqami/i), { target: { value: ' +998 91 555 66 77 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    await waitFor(() => {
      expect(onCreateCustomer).toHaveBeenCalledWith({
        name: 'Art Dizayn',
        phone: '+998 91 555 66 77',
        telegramUsername: undefined,
        note: undefined,
      });
      expect(onCreated).toHaveBeenCalledWith(createdCustomer);
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('keeps modal open and shows error when customer creation fails', async () => {
    const onCreateCustomer = vi.fn().mockResolvedValue(null);
    const onCreated = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <QuickAddCustomerModal
        open
        onOpenChange={onOpenChange}
        existingCustomers={SAMPLE_CUSTOMERS}
        onCreateCustomer={onCreateCustomer}
        onCreated={onCreated}
      />
    );

    fireEvent.change(screen.getByLabelText(/Mijoz ismi/i), { target: { value: 'Test Mijoz' } });
    fireEvent.change(screen.getByLabelText(/Telefon raqami/i), { target: { value: '+998 93 111 22 33' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));

    expect(await screen.findByText(/Mijozni saqlab bo'lmadi/i)).toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
