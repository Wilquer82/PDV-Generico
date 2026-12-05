import { useContext, useState, useEffect } from 'react';
import api from '../services/api.jsx';
import { AuthContext } from './AuthContextDefinition.jsx';
import { ConfiguracoesContext } from './ConfiguracoesContextDefinition.js';

const demoMode = import.meta.env?.VITE_DEMO_MODE === 'true';

export const ConfiguracoesProvider = ({ children }) => {
  const { user, loading: authLoading } = useContext(AuthContext);
  const [exigirAutorizacaoGerente, setExigirAutorizacaoGerente] = useState(true);
  const [bloqueadoPorSuporte, setBloqueadoPorSuporte] = useState(false);
  const [loading, setLoading] = useState(!demoMode);

  useEffect(() => {
    if (demoMode) return undefined;
    let active = true;
    const fetchConfiguracoes = async () => {
      if (authLoading) {
        setLoading(true);
        return;
      }
      if (!user?.id || user.role !== 'admin') {
        setExigirAutorizacaoGerente(true);
        setBloqueadoPorSuporte(false);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const { data } = await api.get('/configuracoes');
        if (!active) return;
        setExigirAutorizacaoGerente(data.exigirAutorizacaoGerente !== false);
        setBloqueadoPorSuporte(Boolean(data.bloqueadoPorSuporte));
      } catch (error) {
        if (!active) return;
        console.error('Erro ao buscar configurações:', error);
        setExigirAutorizacaoGerente(true);
        setBloqueadoPorSuporte(false);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchConfiguracoes();
    return () => { active = false; };
  }, [authLoading, user?.id, user?.role]);

  const updateConfiguracoes = async (valor, motivo) => {
    if (demoMode) throw new Error('Configurações de gerente indisponíveis no modo demonstração.');
    const { data } = await api.patch('/configuracoes/autorizacao-gerente', { valor, motivo });
    setExigirAutorizacaoGerente(data.exigirAutorizacaoGerente !== false);
    return data;
  };

  return (
    <ConfiguracoesContext.Provider value={{
      exigirAutorizacaoGerente,
      bloqueadoPorSuporte,
      loading,
      updateConfiguracoes,
    }}>
      {children}
    </ConfiguracoesContext.Provider>
  );
};
