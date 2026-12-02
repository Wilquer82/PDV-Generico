import { useEffect, useState } from 'react';
import api from '../services/api.jsx';
import { AuthContext } from './AuthContextDefinition.jsx';
import { canRestoreSession, logoutAccessSession, readCachedProfile, refreshAccessSession, setAccessSession, runSessionLogin } from '../services/accessSession.js';

const demoMode = import.meta.env.VITE_DEMO_MODE === 'true';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => demoMode ? null : readCachedProfile());
  const [loading, setLoading] = useState(() => demoMode || (navigator.onLine !== false && canRestoreSession()));
  useEffect(() => {
    let active = true;
    const change = event => { if (event.detail.scope === 'pdv' && active) setUser(event.detail.user); };
    const restore = async () => {
      if (demoMode) {
        try {
          const { data } = await api.get('/auth/me');
          if (active) setUser(data);
        } catch (error) {
          console.error('[DEMO] Não foi possível confirmar o acesso local de demonstração.', error);
          if (active) setUser(null);
        } finally {
          if (active) setLoading(false);
        }
        return;
      }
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
    <AuthContext.Provider value={{ user, loading, login, logout, demoMode }}>
      {children}
    </AuthContext.Provider>
  );
};
