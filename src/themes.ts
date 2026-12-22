export interface ThemeColors {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
  ring: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
}

export interface AppTheme {
  name: string;
  light: ThemeColors;
  dark: ThemeColors;
}

export const themes: AppTheme[] = [
  {
    name: "Artprint",
    light: {
      background: "216 25% 96%", // #F2F5F8 very light neutral gray canvas
      foreground: "215 35% 12%", // #141D29 crisp dark navy charcoal
      card: "0 0% 100%",         // #FFFFFF pure white cards
      cardForeground: "215 35% 12%",
      popover: "0 0% 100%",
      popoverForeground: "215 35% 12%",
      primary: "214 54% 25%",    // #1E3A5F ARTPRINT deep business navy
      primaryForeground: "0 0% 100%",
      secondary: "214 28% 93%",  // #E8EDF3
      secondaryForeground: "215 35% 18%",
      muted: "214 25% 94%",      // #ECF0F4
      mutedForeground: "215 16% 45%", // #607085
      accent: "214 28% 93%",
      accentForeground: "215 35% 15%",
      destructive: "0 72% 51%",  // #DC2626 expense red
      destructiveForeground: "0 0% 100%",
      border: "214 22% 88%",     // #D9E1EA subtle hairline border
      input: "214 22% 85%",
      ring: "214 54% 25%",
      chart1: "160 84% 39%",     // #10B981 income green
      chart2: "0 72% 51%",       // #DC2626 expense red
      chart3: "214 54% 35%",     // #295084 navy
      chart4: "217 91% 60%",     // #3B82F6 transfer blue
      chart5: "38 92% 50%",      // #F59E0B amber
    },
    dark: {
      background: "218 32% 9%",
      foreground: "210 25% 95%",
      card: "218 28% 12%",
      cardForeground: "210 25% 95%",
      popover: "218 28% 12%",
      popoverForeground: "210 25% 95%",
      primary: "212 65% 58%",
      primaryForeground: "218 35% 9%",
      secondary: "217 24% 18%",
      secondaryForeground: "210 25% 92%",
      muted: "217 24% 17%",
      mutedForeground: "215 18% 66%",
      accent: "217 24% 18%",
      accentForeground: "210 25% 95%",
      destructive: "0 72% 55%",
      destructiveForeground: "0 0% 100%",
      border: "217 22% 22%",
      input: "217 22% 22%",
      ring: "212 65% 58%",
      chart1: "160 72% 48%",
      chart2: "0 80% 60%",
      chart3: "212 65% 58%",
      chart4: "217 90% 65%",
      chart5: "38 92% 55%",
    },
  },
];
