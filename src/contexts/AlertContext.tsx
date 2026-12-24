"use client";

import React, { createContext, useContext } from 'react';
import { useToast } from '@/hooks/use-toast';

type AlertType = 'success' | 'error' | 'info' | 'warning';

interface AlertContextType {
  showAlert: (message: string, type?: AlertType, title?: string) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const AlertContext = createContext<AlertContextType | undefined>(undefined);

export function AlertProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();

  const showAlert = (message: string, type: AlertType = 'info', title?: string) => {
    const defaultTitles = {
      success: 'Success',
      error: 'Error',
      warning: 'Warning',
      info: 'Information'
    };

    const variants = {
      success: 'success',
      error: 'destructive',
      warning: 'warning',
      info: 'info'
    } as const;

    // Use a simple string for the title to avoid type issues
    toast({
      title: title || defaultTitles[type],
      description: message,
      variant: variants[type],
    });
  };

  const success = (message: string, title?: string) => {
    showAlert(message, 'success', title);
  };

  const error = (message: string, title?: string) => {
    showAlert(message, 'error', title);
  };

  const warning = (message: string, title?: string) => {
    showAlert(message, 'warning', title);
  };

  const info = (message: string, title?: string) => {
    showAlert(message, 'info', title);
  };

  return (
    <AlertContext.Provider value={{ 
      showAlert,
      success,
      error,
      warning,
      info
    }}>
      {children}
    </AlertContext.Provider>
  );
}

export function useAlert() {
  const context = useContext(AlertContext);
  if (context === undefined) {
    throw new Error('useAlert must be used within an AlertProvider');
  }
  return context;
}