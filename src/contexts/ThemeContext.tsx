"use client";

import type { ReactNode } from 'react';
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { themes, type AppTheme, type ThemeColors } from '@/themes';

type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  theme: AppTheme;
  mode: ThemeMode;
  setThemeByName: (themeName: string) => void;
  toggleMode: () => void;
  availableThemes: AppTheme[];
  hasMounted: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const applyThemeStyles = (colors: ThemeColors) => {
  const root = document.documentElement;
  Object.entries(colors).forEach(([key, value]) => {
    const cssVarName = `--${key.replace(/([A-Z])/g, '-$1').toLowerCase()}`;
    root.style.setProperty(cssVarName, value);
  });
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [currentThemeName, setCurrentThemeName] = useState<string>(themes[0].name);
  const [mode, setMode] = useState<ThemeMode>('light');
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  useEffect(() => {
    if (!hasMounted) return;
    // Reset any legacy Emerald theme key so ARTPRINT light business theme is applied cleanly
    localStorage.setItem('artprintTheme', themes[0].name);
    const storedMode = localStorage.getItem('artprintMode') as ThemeMode | null;
    if (storedMode === 'dark' || storedMode === 'light') {
      setMode(storedMode);
    } else {
      setMode('light');
    }
  }, [hasMounted]);

  const theme = themes.find((t) => t.name === currentThemeName) || themes[0];

  useEffect(() => {
    if (!hasMounted) return;
    const root = document.documentElement;
    const colorsToApply = mode === 'dark' ? theme.dark : theme.light;
    applyThemeStyles(colorsToApply);

    if (mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('artprintMode', mode);
  }, [theme, mode, hasMounted]);

  const setThemeByName = useCallback((themeName: string) => {
    const found = themes.find((t) => t.name === themeName);
    if (found) setCurrentThemeName(found.name);
  }, []);

  const toggleMode = useCallback(() => {
    setMode((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        mode,
        setThemeByName,
        toggleMode,
        availableThemes: themes,
        hasMounted,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
