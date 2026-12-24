'use client';

import type { ReactNode } from 'react';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { SaasModuleKey } from '@/lib/saas/modules';
import { mockBusinessService } from '@/lib/frontend/mockServices';
import type { PreviewBusiness } from '@/lib/frontend/types';

interface BusinessPreviewContextValue {
  business: PreviewBusiness | null;
  loading: boolean;
  refresh: () => Promise<void>;
  saveModules: (modules: SaasModuleKey[]) => Promise<string>;
  saveProfile: (patch: {
    name: string;
    category: string;
    city: string;
    phone: string;
    address: string;
    openingCashBalance: number;
    openingBankBalance: number;
    receiptHeader: string;
    receiptFooter: string;
  }) => Promise<string>;
}

const BusinessPreviewContext = createContext<BusinessPreviewContextValue | undefined>(undefined);

export function BusinessPreviewProvider({ children }: { children: ReactNode }) {
  const [business, setBusiness] = useState<PreviewBusiness | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const current = await mockBusinessService.getCurrentBusiness();
      setBusiness(current);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveModules = useCallback(async (modules: SaasModuleKey[]) => {
    const result = await mockBusinessService.updateSelectedModules(modules);
    setBusiness(result.data);
    return result.messageUz;
  }, []);

  const saveProfile = useCallback(
    async (patch: {
      name: string;
      category: string;
      city: string;
      phone: string;
      address: string;
      openingCashBalance: number;
      openingBankBalance: number;
      receiptHeader: string;
      receiptFooter: string;
    }) => {
      const result = await mockBusinessService.updateBusinessProfile(patch);
      setBusiness(result.data);
      return result.messageUz;
    },
    []
  );

  return (
    <BusinessPreviewContext.Provider
      value={{ business, loading, refresh, saveModules, saveProfile }}
    >
      {children}
    </BusinessPreviewContext.Provider>
  );
}

export function useBusinessPreview() {
  const ctx = useContext(BusinessPreviewContext);
  if (!ctx) {
    throw new Error('useBusinessPreview must be used within BusinessPreviewProvider');
  }
  return ctx;
}
