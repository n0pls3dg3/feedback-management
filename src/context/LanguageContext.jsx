import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LANGUAGE_KEY, localeFor, readLanguage, translate } from '../i18n/translate.js';

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => { try { return readLanguage(window.localStorage); } catch { return 'vi'; } });
  const t = useCallback((value) => translate(value, language), [language]);
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = language === 'en' ? 'Feedback management · Customer care' : 'Quản lý phản hồi · Chăm sóc khách hàng';
    try { window.localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Keep the selection in memory when storage is unavailable. */ }
  }, [language]);
  const value = useMemo(() => ({ language, setLanguage, locale: localeFor(language), t }), [language, t]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw Error('LanguageProvider is required.');
  return context;
}
