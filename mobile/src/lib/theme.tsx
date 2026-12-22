import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { secureStorage } from './secure-storage';

export const fonts = {
  heavy: 'RedHatDisplay_800ExtraBold',
  display: 'RedHatDisplay_700Bold',
  regular: 'RedHatText_400Regular',
  medium: 'RedHatText_500Medium',
  semibold: 'RedHatText_600SemiBold',
};

/* Palette: navy #131B2B, deep blue #2F4A63, muted blue #5B91A3, mint #CFEAE0. */
const dark = {
  dark: true,
  canvas: '#131B2B',
  glow: '#2F4A63',
  panel: 'rgba(135,172,190,0.10)',
  raised: '#1D2A3D',
  bar: 'rgba(24,35,53,0.72)',
  well: 'rgba(207,234,224,0.07)',
  line: 'rgba(207,234,224,0.13)',
  ink: '#EEF6F4',
  soft: '#B4C8D0',
  faint: '#8EA6B4',
  action: '#CFEAE0',
  onAction: '#131B2B',
  accent: '#7FB2C2',
  track: '#2F4A63',
  worked: '#CFEAE0',
  over: '#E3B062',
  good: '#CFEAE0',
  goodFill: 'rgba(207,234,224,0.14)',
  warn: '#ECC27F',
  warnFill: 'rgba(227,176,98,0.15)',
  bad: '#F3A898',
  badFill: 'rgba(238,145,130,0.15)',
};

export type Theme = typeof dark;

const light: Theme = {
  dark: false,
  canvas: '#E9F0F1',
  glow: '#C4DADF',
  panel: 'rgba(255,255,255,0.72)',
  raised: '#FBFDFD',
  bar: 'rgba(251,253,253,0.78)',
  well: 'rgba(47,74,99,0.08)',
  line: 'rgba(47,74,99,0.15)',
  ink: '#131B2B',
  soft: '#41596C',
  faint: '#5A7080',
  action: '#2F4A63',
  onAction: '#FFFFFF',
  accent: '#36687A',
  track: '#C3D3DA',
  worked: '#4A8196',
  over: '#B9791C',
  good: '#1F6B54',
  goodFill: '#CFEAE0',
  warn: '#8F5A0C',
  warnFill: '#F6E4C3',
  bad: '#A63C2E',
  badFill: '#F7DAD5',
};

export type ThemeChoice = 'dark' | 'light' | 'system';

const ThemeContext = createContext<{ theme: Theme; choice: ThemeChoice; setChoice(choice: ThemeChoice): void }>({
  theme: dark,
  choice: 'dark',
  setChoice: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoice] = useState<ThemeChoice>('dark');

  useEffect(() => {
    void secureStorage.get('theme').then((saved) => {
      if (saved === 'light' || saved === 'system') setChoice(saved);
    });
  }, []);

  const value = useMemo(
    () => ({
      theme: (choice === 'system' ? system : choice) === 'light' ? light : dark,
      choice,
      setChoice(next: ThemeChoice) {
        setChoice(next);
        void secureStorage.set('theme', next);
      },
    }),
    [choice, system],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export const useTheme = () => use(ThemeContext).theme;
export const useThemeChoice = () => use(ThemeContext);
