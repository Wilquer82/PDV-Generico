import { useCallback, useContext, useEffect, useState } from 'react';
import { Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContextDefinition.jsx';
import { ThemeContext } from '../context/ThemeContextDefinition.js';
import StatusConexao from './StatusConexao.jsx';
import api from '../services/api.jsx';
import { APP_GIT_HASH } from '../services/appVersion.js';
import NovidadesModal from './NovidadesModal.jsx';
import { branding } from '../config/branding.js';
import { menuEnxuto, lerModulosPublicados, normalizarModulos, moduloDaRota, moduloLigado, rotuloModulo, EVENTO_MODULOS } from '../config/modulosComercio.js';

const demoMode = import.meta.env?.VITE_DEMO_MODE === 'true';

const gruposMenu = [
  {
    chave: 'atendimento',
    label: '🏪 ATENDIMENTO',
    items: [
      { label: 'PDV · Nova venda', icon: '🛒', to: '/pdv' },
      { label: 'Entregas', icon: '🛵', to: '/entregas', roles: ['admin', 'operador'], badge: true },
      { label: 'Mesas / Comandas', icon: '🪑', to: '/comandas', badge: 'comandas' },
      { label: 'A Receber', icon: '💰', to: '/contas-receber', admin: true },
    ],
  },
  {
    chave: 'cadastro',
    label: '📦 CADASTRO',
    items: [
      { label: 'Produtos', icon: '📦', to: '/produtos', roles: ['admin', 'gerente'] },
      { label: 'Mesas', icon: '🪑', to: '/cadastro/mesas', admin: true },
    ],
  },
  {
    chave: 'compras',
    label: '🧾 COMPRAS',
    items: [
      { label: 'Lançar Entrada', icon: '🧾', to: '/compras', admin: true },
      { label: 'Histórico de Compras', icon: '📚', to: '/compras', admin: true },
    ],
  },
  {
    chave: 'producao',
    label: '🧪 PRODUÇÃO',
    items: [
      { label: 'Estoque de Insumos', icon: '📦', to: '/producao', roles: ['admin', 'gerente'] },
      { label: 'Lançar Produção', icon: '🔄', to: '/producao', admin: true },
      { label: 'Histórico de Movimentação', icon: '📜', to: '/producao', admin: true },
      { label: 'Cozinha', icon: '🍳', to: '/cozinha', roles: ['admin', 'operador', 'cozinha'] },
    ],
  },
  {
    chave: 'financeiro',
    label: '💰 GESTÃO',
    items: [
      { label: 'Dashboard', icon: '📊', to: '/dashboard', admin: true },
      { label: 'Meu Comércio (MEI)', icon: '💧', to: '/agua', admin: true },
      { label: 'Fechamento de Caixa', icon: '💵', to: '/caixa', roles: ['admin', 'gerente'] },
      { label: 'DRE / Demonstrativo', icon: '📈', to: '/financeiro', admin: true },
      { label: 'Auditoria', icon: '🧾', to: '/auditoria', admin: true },
    ],
  },
  {
    chave: 'pessoas',
    label: '👥 PESSOAS',
    items: [
      { label: 'Clientes', icon: '👤', to: '/clientes', roles: ['admin', 'gerente'] },
      { label: 'Usuários', icon: '👥', to: '/usuarios', admin: true },
    ],
  },
  {
    chave: 'configuracoes',
    label: '⚙️ CONFIGURAÇÕES',
    items: [
      { label: 'Autorização de gerente', icon: '🔐', to: '/configuracoes', admin: true },
      { label: 'Aparência', icon: '🎨', to: '/configuracoes/aparencia', admin: true },
      { label: 'Impressoras', icon: '🖨️', to: '/ajustes/impressoras', admin: true },
      { label: 'Pagamentos', icon: '💳', to: '/configuracoes/pagamentos', admin: true },
    ],
  },
];

const pageIcons = {
  '/pdv': { icon: '🛒', title: 'Atendimento' },
  '/entregas': { icon: '🛵', title: 'Entregas' },
  '/produtos': { icon: '📦', title: 'Produtos' },
  '/clientes': { icon: '👤', title: 'Clientes' },
  '/comandas': { icon: '🪑', title: 'Mesas / Comandas' },
  '/cozinha': { icon: '🍳', title: 'Cozinha' },
  '/contas-receber': { icon: '💰', title: 'A Receber' },
  '/usuarios': { icon: '👥', title: 'Usuários' },
  '/dashboard': { icon: '📊', title: 'Dashboard' },
  '/agua': { icon: '🏠', title: 'Meu Comércio' },
  '/comercio': { icon: '🏠', title: 'Meu Comércio' },
  '/producao/fichas': { icon: '📋', title: 'Ficha técnica' },
  '/producao': { icon: '🧪', title: 'Produção' },
  '/compras': { icon: '🧾', title: 'Compras' },
  '/financeiro': { icon: '💵', title: 'Financeiro' },
  '/auditoria': { icon: '🧾', title: 'Auditoria' },
  '/ajustes/impressoras': { icon: '🖨️', title: 'Impressoras' },
  '/configuracoes/pagamentos': { icon: '💳', title: 'Pagamentos' },
  '/configuracoes/aparencia': { icon: '🎨', title: 'Aparência' },
  '/configuracoes': { icon: '🔐', title: 'Autorização de gerente' },
};

export default function Layout({ children }) {
  const { user, logout } = useContext(AuthContext);
  const { isDark, toggleTheme } = useContext(ThemeContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [showConfirm, setShowConfirm] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflowAnterior; };
  }, [mobileMenuOpen]);
  const [gruposAbertos, setGruposAbertos] = useState({ atendimento: true });
  const [entregasPendentes, setEntregasPendentes] = useState(0);
  // Cara enxuta do comércio simples: demo sempre; tenant real quando a
  // loja publica seus módulos (Meu Comércio). Restaurante/genérico sem
  // módulos publicados mantém o menu completo de sempre.
  const [modulosComercio, setModulosComercio] = useState(() => lerModulosPublicados());
  useEffect(() => {
    const aoMudar = (e) => setModulosComercio(normalizarModulos(e.detail));
    window.addEventListener(EVENTO_MODULOS, aoMudar);
    return () => window.removeEventListener(EVENTO_MODULOS, aoMudar);
  }, []);
  const perfilEnxuto = demoMode || modulosComercio !== null;
  const modulosEfetivos = normalizarModulos(modulosComercio);
  const [comandasAbertas, setComandasAbertas] = useState(0);

  const userRole = user?.role;
  const userTenantId = user?.tenantId;

  const carregarBadgeEntregas = useCallback(async () => {
    if (!userTenantId || !['admin', 'operador'].includes(userRole)) {
      setEntregasPendentes(0);
      return;
    }
    try {
      const { data } = await api.get('/entregas/estatisticas', { pdvSilenciosa: true });
      setEntregasPendentes(Number(data.prontos || 0) + Number(data.despachados || 0));
    } catch (error) {
      console.warn('[Entregas] Não foi possível atualizar o indicador do menu.', error.response?.status || error.code || error.message);
    }
  }, [userRole, userTenantId]);

  useEffect(() => {
    const inicio = window.setTimeout(() => { void carregarBadgeEntregas(); }, 0);
    const polling = window.setInterval(() => { void carregarBadgeEntregas(); }, 15000);
    return () => { window.clearTimeout(inicio); window.clearInterval(polling); };
  }, [carregarBadgeEntregas]);

  useEffect(() => {
    if (!user?.tenantId) {
      const timer = window.setTimeout(() => setComandasAbertas(0), 0);
      return () => window.clearTimeout(timer);
    }
    let ativo = true;
    const carregarComandasAbertas = async () => {
      try {
        const { data } = await api.get('/comandas?status=aberta', { pdvSilenciosa: true });
        if (ativo) setComandasAbertas(Array.isArray(data) ? data.length : 0);
      } catch (error) {
        console.warn('[Comandas] Não foi possível atualizar o indicador do menu.', error.response?.status || error.code || error.message);
      }
    };
    void carregarComandasAbertas();
    const polling = window.setInterval(() => { void carregarComandasAbertas(); }, 30000);
    return () => { ativo = false; window.clearInterval(polling); };
  }, [user?.tenantId]);

  const sair = () => { logout(); navigate('/login'); };

  const toggleGrupo = (chave) => {
    setGruposAbertos((prev) => {
      const novo = {};
      Object.keys(prev).forEach((k) => { if (k !== chave) novo[k] = false; });
      novo[chave] = !prev[chave];
      return novo;
    });
  };

  const pathAtivo = location.pathname;
  const grupoAtivo = gruposMenu.find((g) => g.items.some((item) => pathAtivo.startsWith(item.to)));

  const toggleMobileMenu = (open) => {
    setMobileMenuOpen(open);
    if (open) {
      const activeKey = grupoAtivo?.chave;
      const novo = {};
      gruposMenu.forEach((g) => {
        if (g.chave === activeKey) novo[g.chave] = true;
        else novo[g.chave] = false;
      });
      setGruposAbertos(novo);
    }
  };

  const pageInfo = Object.entries(pageIcons).find(([path]) => pathAtivo.startsWith(path));
  const tituloPagina = pageInfo ? pageInfo[1].title : 'Atendimento';

  const visibleGroups = () => {
    const userRole = user?.role;
    return gruposMenu.filter((grupo) => {
      if (grupo.chave === 'atendimento') {
        return grupo.items.some((item) => !item.admin || userRole === 'admin');
      }
      if (grupo.admin) return userRole === 'admin';
      return grupo.items.some((item) => {
        if (item.admin) return userRole === 'admin';
        if (item.roles) return item.roles.includes(userRole);
        return true;
      });
    });
  };

  const renderGrupo = (grupo, isMobile) => {
    const isOpen = gruposAbertos[grupo.chave] || grupo.sempreVisivel;
    const userRole = user?.role;
    const visibleItems = grupo.items.filter((item) => {
      if (item.admin) return userRole === 'admin';
      if (item.roles) return item.roles.includes(userRole);
      return true;
    });
    if (visibleItems.length === 0) return null;

    return (
      <div className="nav-group-container" key={grupo.chave}>
        <button
          type="button"
          className={'nav-group-header ' + (isOpen ? 'open' : '')}
          onClick={() => toggleGrupo(grupo.chave)}
          aria-expanded={isOpen}
        >
          <span className="nav-group-label">{grupo.label}</span>
          <span className="nav-group-arrow">{isOpen ? '▼' : '▶'}</span>
        </button>
        {isOpen && (
          <div className={'nav-group-content ' + (isOpen ? 'open' : '')}>
            {visibleItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={pathAtivo.startsWith(item.to.split('?')[0]) ? 'nav-link active' : 'nav-link'}
                onClick={() => {
                  if (isMobile) toggleMobileMenu(false);
                  toggleGrupo(grupo.chave);
                }}
              >
                <span className="nav-link-icon">{item.icon}</span>
                <span className="nav-link-text">{item.label}</span>
                {item.badge === true && entregasPendentes > 0 && <span className="nav-link-badge" aria-label={`${entregasPendentes} entregas pendentes`}>{entregasPendentes}</span>}
                {item.badge === 'comandas' && comandasAbertas > 0 && <span className="nav-link-badge" aria-label={`${comandasAbertas} comandas abertas`}>{comandasAbertas}</span>}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  };

  const groups = perfilEnxuto ? menuEnxuto(modulosEfetivos) : visibleGroups();

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', fontFamily: 'var(--font-body)', color: 'var(--text-primary)', transition: 'background-color 0.3s ease, color 0.3s ease' }}>
      <NovidadesModal />
      <header id="header-mobile">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
          <button type="button" className="hamburger" onClick={() => toggleMobileMenu(true)} aria-label="Abrir menu" aria-expanded={mobileMenuOpen}>
            &#9776;
          </button>
          <h1 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tituloPagina}</h1>
        </div>
        <button type="button" onClick={toggleTheme} aria-label={isDark ? 'Modo claro' : 'Modo escuro'} title={isDark ? 'Modo claro' : 'Modo escuro'} style={{ width: 48, height: 48, flexShrink: 0, background: 'transparent', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: 10, fontSize: 18, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {isDark ? '☀️' : '🌙'}
        </button>
        <button type="button" onClick={() => setShowConfirm(true)} style={{ minHeight: 48, flexShrink: 0, background: 'var(--error-bg)', color: 'var(--error-text)', border: 'none', borderRadius: 10, padding: '0 16px', fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit' }}>Sair</button>
        <div style={{ flexBasis: '100%' }}><StatusConexao compacto /></div>
      </header>
      <div className="connection-status-desktop"><StatusConexao compacto /></div>

      <aside id="sidebar-desktop">
        <Link to={perfilEnxuto ? '/agua' : (user?.role === 'admin' ? '/dashboard' : '/pdv')} aria-label="Página inicial" style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 40, textDecoration: 'none' }}>
          <img src={branding.logoUrl} alt={branding.name} style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'contain', border: '1px solid var(--border-color)' }} />
          <div>
            <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 17, color: 'var(--text-primary)' }}>{branding.name}</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{branding.tagline}</div>
          </div>
        </Link>
        <button onClick={toggleTheme} style={{ width: '100%', padding: '10px', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '10px', cursor: 'pointer', fontWeight: '600', fontSize: '13px', minHeight: '40px', fontFamily: 'inherit', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }} title={isDark ? 'Modo claro' : 'Modo escuro'}>
          {isDark ? '☀️ Modo Claro' : '🌙 Modo Escuro'}
        </button>
        <nav className="sidebar-nav">{groups.map((grupo) => renderGrupo(grupo, false))}</nav>
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 16, marginTop: 'auto' }}>
          <button onClick={() => setShowConfirm(true)} className="btn-logout">Sair</button>
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="mobile-menu-backdrop" onClick={() => toggleMobileMenu(false)}>
          <div className="mobile-menu-panel" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-menu-header">
              <Link to={perfilEnxuto ? '/agua' : (user?.role === 'admin' ? '/dashboard' : '/pdv')} onClick={() => toggleMobileMenu(false)} aria-label="Página inicial" style={{ display: 'flex', alignItems: 'center', gap: 12, textDecoration: 'none' }}>
                <img src={branding.logoUrl} alt={branding.name} style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'contain', border: '1px solid var(--border-color)' }} />
                <div>
                  <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: 15, color: 'var(--text-primary)' }}>{branding.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{branding.tagline}</div>
                </div>
              </Link>
              <button type="button" className="mobile-menu-close" onClick={() => toggleMobileMenu(false)} aria-label="Fechar menu">x</button>
            </div>
            <nav className="mobile-menu-nav">{groups.map((grupo) => renderGrupo(grupo, true))}</nav>
            <div className="mobile-menu-footer">
              <button onClick={() => { setShowConfirm(true); toggleMobileMenu(false); }} className="btn-logout">Sair</button>
            </div>
          </div>
        </div>
      )}

      <main id="main-content">{(() => {
        const moduloRota = perfilEnxuto ? moduloDaRota(pathAtivo) : null;
        if (moduloRota && !moduloLigado(modulosEfetivos, moduloRota)) {
          return (
            <section style={{ maxWidth: 520, margin: '24px auto', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 14, padding: 24 }}>
              <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>{rotuloModulo(moduloRota)} está desligado</h2>
              <p style={{ margin: '0 0 16px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Sua loja está na versão enxuta, de venda direta. Se precisar de {rotuloModulo(moduloRota).toLowerCase()},
                ligue o módulo em Configurações → Módulos, dentro do Meu Comércio.
              </p>
              <Link to="/agua?aba=config" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 48, padding: '0 18px', borderRadius: 10, background: 'var(--accent-primary, #14666b)', color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Ir para Configurações → Módulos</Link>
            </section>
          );
        }
        return children || <Outlet />;
      })()}</main>

      {showConfirm && (
        <div onClick={() => setShowConfirm(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--bg-secondary)', borderRadius: 16, padding: 28, width: '100%', maxWidth: 360, textAlign: 'center', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-lg)' }}>
            <img src={branding.logoUrl} alt={branding.name} style={{ display: 'block', width: 64, height: 64, borderRadius: 14, objectFit: 'contain', margin: '0 auto 16px', border: '1px solid var(--border-color)' }} />
            <h3 style={{ margin: '0 0 8px', fontSize: 18, color: 'var(--text-primary)' }}>Deseja realmente sair?</h3>
            <p style={{ margin: '0 0 20px', fontSize: 14, color: 'var(--text-secondary)' }}>Você precisará entrar novamente para continuar.</p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button type="button" onClick={() => setShowConfirm(false)} style={{ padding: '10px 18px', borderRadius: 10, border: '1px solid var(--border-color)', background: 'var(--bg-tertiary)', color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }}>Cancelar</button>
              <button type="button" onClick={sair} style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: 'var(--error-bg)', color: 'var(--error-text)', fontWeight: 700, cursor: 'pointer' }}>Sair</button>
            </div>
          </div>
        </div>
      )}

      <footer style={{ padding: '8px 16px', fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center' }}>
        <span>{branding.name} · v{APP_GIT_HASH}</span>
      </footer>

      <style>{`
        #sidebar-desktop { position: fixed; top: 0; left: 0; width: 260px; height: 100vh; background: var(--bg-secondary); border-right: 1px solid var(--border-color); padding: 24px 16px; display: flex; flex-direction: column; z-index: 40; overflow-y: auto; }
        #header-mobile { display: none; }
        #main-content { margin-left: 260px; min-height: 100vh; padding: 24px; overflow-x: hidden; }
        .connection-status-desktop { position: fixed; top: 12px; right: 16px; z-index: 50; }
        .nav-group-header { width: 100%; min-height: 48px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border: 0; background: transparent; color: var(--text-secondary); font: 700 11px var(--font-body); letter-spacing: 0.04em; cursor: pointer; border-radius: 8px; }
        .nav-group-header:hover { background: var(--bg-tertiary); color: var(--text-primary); }
        .nav-group-content { display: grid; gap: 2px; padding: 0 0 8px 8px; }
        .nav-link { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 10px 12px; border-radius: 10px; color: var(--text-primary); text-decoration: none; font-size: 13px; font-weight: 600; }
        .nav-link:hover { background: var(--bg-tertiary); }
        .nav-link.active { background: var(--accent-light); color: var(--accent-primary); }
        .nav-link-badge { margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 999px; background: var(--error-bg); color: var(--error-text); font-size: 11px; display: inline-flex; align-items: center; justify-content: center; }
        .btn-logout { width: 100%; min-height: 48px; padding: 10px; border: 0; border-radius: 10px; background: var(--error-bg); color: var(--error-text); font-weight: 700; cursor: pointer; }
        .hamburger { width: 48px; height: 48px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: transparent; border: 1px solid var(--border-color); border-radius: 10px; font-size: 22px; cursor: pointer; color: var(--text-primary); }
        .mobile-menu-backdrop { position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 80; }
        .mobile-menu-panel { width: min(320px, 88vw); height: 100dvh; background: var(--bg-secondary); padding: 16px; display: flex; flex-direction: column; overflow: auto; }
        .mobile-menu-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
        .mobile-menu-close { border: 0; background: var(--bg-tertiary); border-radius: 8px; width: 48px; height: 48px; cursor: pointer; font-size: 16px; }
        @media (max-width: 900px) {
          #sidebar-desktop { display: none; }
          #header-mobile { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 14px; background: var(--bg-secondary); border-bottom: 1px solid var(--border-color); position: sticky; top: 0; z-index: 30; }
          #main-content { margin-left: 0; padding: 16px; }
          .connection-status-desktop { display: none; }
        }
      `}</style>
    </div>
  );
}
