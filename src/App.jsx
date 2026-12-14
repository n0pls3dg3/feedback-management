import { useLanguage } from './context/LanguageContext.jsx';
import { lazy, Suspense } from 'react';
import { AuthProvider } from './context/AuthContext';
const AdminDashboardLayout = lazy(() => import('./components/admin-dashboard/AdminDashboardLayout'));
export default function App() {
  const { t } = useLanguage();
  return <AuthProvider><div className="app-shell"><Suspense fallback={<div role="status" className="p-8">{t("Đang tải không gian làm việc…")}</div>}><AdminDashboardLayout /></Suspense></div></AuthProvider>;
}
