import { useLanguage } from '../../context/LanguageContext.jsx';
import { useState } from 'react';
import { MessageSquareText, Menu, X } from 'lucide-react';
import { NAV_TABS } from './dashboardNavigation';
import { useAuth } from '../../context/AuthContext';
import LanguageSwitcher from '../common/LanguageSwitcher.jsx';
import { DEMO_ACCOUNTS } from '../../data/demoAccounts.js';
export default function SidebarNav({ activeTab, onTabChange }) {
  const { t } = useLanguage();
  const { currentUser, logout, loginAsDemo, sharedMode } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  function navigate(id) { onTabChange(id); setMenuOpen(false); }
  return <aside className="dashboard-sidebar" data-open={menuOpen}>
    <div className="sidebar-header"><a className="dashboard-brand" href="#inbox" onClick={(event) => { event.preventDefault(); navigate('inbox'); }}><span className="sidebar-brand-mark" aria-hidden="true"><MessageSquareText size={23} strokeWidth={1.7} /></span><div><strong className="dashboard-brand-name">{t("Quản lý phản hồi")}</strong><small>{t("Không gian vận hành")}</small></div></a><div className="sidebar-header-tools"><div className="mobile-language"><LanguageSwitcher /></div><button className="sidebar-menu-toggle" aria-label={menuOpen ? t('Đóng điều hướng') : t('Mở điều hướng')} aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={18} /> : <Menu size={18} />}<span>Menu</span></button></div></div>
    <nav id="workspace-navigation" aria-label={t("Điều hướng hệ thống")} className="dashboard-nav">{[['Nghiệp vụ', NAV_TABS.slice(0, 3)], ['Công cụ hỗ trợ', NAV_TABS.slice(3)]].map(([group, tabs]) => <div key={group}><p className="nav-group-label">{t(group)}</p>{tabs.map(({ id, label, icon: Icon }) => <button key={id} aria-current={activeTab === id ? 'page' : undefined} className={activeTab === id ? 'active' : ''} onClick={() => navigate(id)}><Icon size={18} strokeWidth={1.7} /><span>{t(label)}</span></button>)}</div>)}</nav>
    <div className="sidebar-bottom"><div className="sidebar-language"><LanguageSwitcher /></div>{currentUser && !sharedMode && <details className="account-demo"><summary>{t("Đổi vai trò demo")}</summary><label htmlFor="demo-user">{t("Vai trò mô phỏng")}</label><select id="demo-user" value={currentUser.username} onChange={(event) => loginAsDemo(event.target.value)}>{DEMO_ACCOUNTS.map((user) => <option key={user.id} value={user.username}>{user.username === 'staff' ? t(user.full_name) : t(user.role)}</option>)}</select></details>}<div className="sidebar-profile"><span className="profile-avatar">{currentUser ? 'CH' : '—'}</span><div><strong>{t(currentUser?.full_name) || t('Chưa đăng nhập')}</strong></div>{currentUser && <button onClick={logout}>{t("Thoát")}</button>}</div></div>
  </aside>;
}
