import { useLanguage } from '../../context/LanguageContext.jsx';
import { lazy, Suspense, useState } from 'react';
import SidebarNav from './SidebarNav';
import LoginModal from './LoginModal';
import { NAV_TABS } from './dashboardNavigation';
import { useAuth } from '../../context/AuthContext';
import '../../styles/dashboard.css';

const FeedbackWorkspace = lazy(() => import('./feedback/FeedbackWorkspace'));
const TrainingWorkspace = lazy(() => import('./training/TrainingWorkspace'));
const AiWorkspace = lazy(() => import('./ai/AiWorkspace'));

export default function AdminDashboardLayout() {
  const { t, locale } = useLanguage();
  const { currentUser, authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState('inbox');
  const [hasOpenedAi, setHasOpenedAi] = useState(false);
  const isAi = Boolean(currentUser && activeTab === 'ai');

  function navigate(tab) {
    if (tab === 'ai') {
      setHasOpenedAi(true);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => document.getElementById('dashboard-main')?.focus({ preventScroll: true }));
  }

  if (authLoading) return <div className="dashboard-loading" role="status">{t("Đang kiểm tra phiên đăng nhập…")}</div>;

  return <div className="dashboard-shell">
    <a className="dashboard-skip" href="#dashboard-main">{t("Đến nội dung chính")}</a>
    <SidebarNav activeTab={activeTab} onTabChange={navigate} />
    <div className="dashboard-workspace">
      {!isAi && <header className="dashboard-topbar">
        <div className="dashboard-breadcrumb">
          <span>{t("Chăm sóc khách hàng")}</span><span aria-hidden="true">/</span>
          <strong>{t(NAV_TABS.find((item) => item.id === activeTab)?.label)}</strong>
        </div>
        <time className="dashboard-date" dateTime={new Date().toLocaleDateString('sv-SE')}>{new Date().toLocaleDateString(locale, { day: '2-digit', month: 'long', year: 'numeric' })}</time>
      </header>}
      <main id="dashboard-main" tabIndex={-1} className={`dashboard-main ${isAi ? 'dashboard-main-ai' : ''}`}>
        {!currentUser ? <LoginModal isOpen /> : <Suspense fallback={<div className="dashboard-loading" role="status">{t("Đang tải nội dung…")}</div>}>
          <div hidden={activeTab === 'training' || activeTab === 'ai'}><FeedbackWorkspace activeTab={activeTab} /></div>
          {activeTab === 'training' && <TrainingWorkspace />}
          {hasOpenedAi && <div className="dashboard-ai-view" hidden={activeTab !== 'ai'}><AiWorkspace /></div>}
        </Suspense>}
      </main>
    </div>
  </div>;
}
