import { createContext, useContext } from 'react';

export type Language = 'en' | 'vi';

export interface LanguageContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  toggleLang: () => void;
  t: (en: string, vi: string) => string;
}

export const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export function useI18n(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside LanguageProvider');
  }
  return ctx;
}
