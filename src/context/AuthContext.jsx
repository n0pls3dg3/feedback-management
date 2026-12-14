import { createContext, useContext, useEffect, useState } from 'react';
import { findDemoAccount } from '../data/demoAccounts.js';
import { SHARED_MODE } from '../utils/runtime.js';
import { apiRequest } from '../utils/api.js';
const AuthContext = createContext(null);
const KEY = 'business_feedback_demo_auth_v1';
export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => { if (SHARED_MODE) return null; try { return findDemoAccount(JSON.parse(localStorage.getItem(KEY) || 'null')?.username); } catch { return null; } });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(SHARED_MODE);
  useEffect(() => {
    if (!SHARED_MODE) return;
    const controller = new AbortController();
    apiRequest('/api/auth/session', { signal: controller.signal }).then(({ user }) => setCurrentUser(user)).catch((cause) => { if (cause.name !== 'AbortError' && cause.status !== 401) setAuthError(cause.message); }).finally(() => { if (!controller.signal.aborted) setAuthLoading(false); });
    const expired = () => { setCurrentUser(null); setAuthError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'); };
    window.addEventListener('review-session-expired', expired);
    return () => { controller.abort(); window.removeEventListener('review-session-expired', expired); };
  }, []);
  function select(user) {
    if (!user) return null;
    if (!SHARED_MODE) { try { localStorage.setItem(KEY, JSON.stringify({ username: user.username })); } catch { /* Keep this development session in memory. */ } }
    setCurrentUser(user); setAuthError(''); return user;
  }
  async function login(username, password) {
    try {
      const user = SHARED_MODE ? (await apiRequest('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) })).user : password === '123456' ? findDemoAccount(username.trim()) : null;
      if (!user) throw Error('Tên đăng nhập hoặc mật khẩu không chính xác.');
      select(user); return { success: true, user };
    } catch (cause) { setAuthError(cause.message); return { success: false }; }
  }
  const loginAsDemo = (username) => SHARED_MODE ? null : select(findDemoAccount(username));
  async function logout() {
    try {
      if (SHARED_MODE) await apiRequest('/api/auth/logout', { method: 'POST' });
      else { try { localStorage.removeItem(KEY); } catch { /* Clear the in-memory session too. */ } }
      setCurrentUser(null); setAuthError('');
    } catch (cause) { setAuthError(cause.message); }
  }
  return <AuthContext.Provider value={{ currentUser, isAuthenticated: Boolean(currentUser), authError, authLoading, sharedMode: SHARED_MODE, login, loginAsDemo, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() { const context = useContext(AuthContext); if (!context) throw Error('Cần AuthProvider.'); return context; }
