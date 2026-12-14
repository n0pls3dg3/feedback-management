import { Globe2 } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();
  return <div className="language-switcher" role="group" aria-label={language === 'en' ? 'Interface language' : 'Ngôn ngữ giao diện'}>
    <Globe2 size={16} aria-hidden="true" />
    <button type="button" lang="vi" title="Tiếng Việt" aria-label="Tiếng Việt" aria-pressed={language === 'vi'} onClick={() => setLanguage('vi')}>VI</button>
    <button type="button" lang="en" title="English" aria-label="English" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
  </div>;
}
