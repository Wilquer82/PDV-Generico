import { useEffect, useState } from 'react';
import api from '../services/api.jsx';
import { AuthContext } from './AuthContextDefinition.jsx';
import { canRestoreSession, logoutAccessSession, readCachedProfile, refreshAccessSession, setAccessSession, runSessionLogin } from '../services/accessSession.js';

const demoMode = import.meta.env?.VITE_DEMO_MODE === 'true';
const demoUser = Object.freeze({
  id: 'demo-admin',
  username: 'demo',
  nome: 'Demonstração',
  role: 'admin',
});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => demoMode ? demoUser : readCachedProfile());
  const [loading, setLoading] = useState(() => !demoMode && navigator.onLine !== false && canRestoreSession());
  useEffect(() => {
    if (demoMode) return undefined;
    let active = true;
    const change = event => { if (event.detail.scope === 'pdv' && active) setUser(event.detail.user); };
    const restore = async () => {
      if (navigator.onLine === false || !canRestoreSession()) { if (active) setLoading(false); return; }
      try { await refreshAccessSession('pdv', api.defaults.baseURL); }
      catch { /* Cached identity is UI only; API always requires a live bearer. */ }
      finally { if (active) setLoading(false); }
    };
    window.addEventListener('session:change', change);
    window.addEventListener('online', restore);
    restore();
    return () => { active = false; window.removeEventListener('session:change', change); window.removeEventListener('online', restore); };
  }, []);
  
  const login = async (username, password) => {
    if (demoMode) throw new Error('O login está desativado no modo demonstração.');
    const { data } = await runSessionLogin('pdv', () => api.post('/auth/login', { username, password }));
    const profile = setAccessSession('pdv', data);
    setUser(profile);
    return profile;
  };

  const logout = () => {
    if (demoMode) return;
    logoutAccessSession('pdv', api.defaults.baseURL);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};
