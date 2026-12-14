import { useLanguage } from '../../context/LanguageContext.jsx';
import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import useDialogFocus from '../common/useDialogFocus';
import { MessageSquareText } from 'lucide-react';
import LanguageSwitcher from '../common/LanguageSwitcher.jsx';
import { DEMO_ACCOUNTS } from '../../data/demoAccounts.js';

export default function LoginModal({ isOpen, onClose }) {
  const { t } = useLanguage();
  const { login, loginAsDemo, authError, sharedMode } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState(sharedMode ? '' : '123456');
  const [submitting, setSubmitting] = useState(false);
  const ref = useRef(null);
  useDialogFocus(ref, isOpen, onClose);
  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try { if ((await login(username, password)).success) onClose?.(); } finally { setSubmitting(false); }
  };

  return <div className="modal-backdrop"><div ref={ref} className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="login-title">
    <div className="login-language"><LanguageSwitcher /></div><div className="login-brand"><MessageSquareText size={28} /><span>{t("Feedback & Improvement")}</span></div>
    <h1 id="login-title">{t("Đăng nhập quản trị")}</h1><p>{t("Ghi nhận phản hồi khách hàng và cải tiến hoạt động cửa hàng. ")}{sharedMode ? t('Dùng tài khoản và mật khẩu nghiệm thu được cung cấp.') : t('Tài khoản hiện tại dùng để chạy thử.')}</p>
    <form onSubmit={handleSubmit}>{authError && <p role="alert" className="form-error">{t(authError)}</p>}<div className="form-field"><label htmlFor="login-username">{t("Tên đăng nhập")}</label><input id="login-username" name="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></div><div className="form-field"><label htmlFor="login-password">{t("Mật khẩu")}</label><input id="login-password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></div><button className="plain-button primary" type="submit" disabled={submitting}>{submitting ? t('Đang đăng nhập…') : t('Đăng nhập')}</button></form>
    {!sharedMode && <details className="demo-login"><summary>{t("Dùng tài khoản mô phỏng")}</summary>{DEMO_ACCOUNTS.map(({ username: key, role, full_name: name }) => <button key={key} type="button" onClick={() => { loginAsDemo(key); onClose?.(); }}>{t(role)}<span>{t(name)}</span></button>)}</details>}
  </div></div>;
}
