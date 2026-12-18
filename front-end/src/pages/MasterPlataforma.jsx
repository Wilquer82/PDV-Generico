import { useState } from 'react';
import {
  CATALOGO_MODULOS, MODELOS_TENANT, NUCLEO, alternarModulo,
  modulosDoModelo, previaMenuCliente, resolverDependencias, rotuloModulo,
} from '../config/modulosComercio.js';

/**
 * Tela do Master: Wilquer vendeu, abre aqui e monta o PDV daquele cliente —
 * o que entra, o que não entra, com dependências e prévia do menu.
 * Na demonstração o acesso é rotulado e o estado fica na sessão; no sistema
 * real quem entra é o admin_plataforma (senha master do login da plataforma,
 * provisionada por variável de ambiente no servidor).
 */
export default function MasterPlataforma({ tenants, demo, onSalvar, onAplicar }) {
  const [editando, setEditando] = useState(null);
  const [avisos, setAvisos] = useState([]);

  const abrirNovo = () => {
    setAvisos([]);
    setEditando({
      id: null, nome: '', dono: '', modelo: 'comercio_simples', cor: '#14666b',
      modulos: modulosDoModelo('comercio_simples'),
    });
  };

  const abrirExistente = (tenant) => {
    setAvisos([]);
    setEditando({ ...tenant, modulos: resolverDependencias(tenant.modulos).modulos });
  };

  const trocarModelo = (modelo) => {
    setAvisos([]);
    setEditando((e) => ({ ...e, modelo, modulos: modulosDoModelo(modelo) }));
  };

  const alternar = (id) => {
    const resultado = alternarModulo(editando.modulos, id, !editando.modulos[id]);
    setAvisos(resultado.avisos);
    setEditando((e) => ({ ...e, modulos: resultado.modulos }));
  };

  return (
    <section className="painel" aria-label="Tela do Master">
      <h2>Master — montar o PDV de cada cliente</h2>
      <p className="sub">
        {demo
          ? 'Demonstração do Master: sem senha real aqui, os tenants ficam só nesta aba. No sistema real, só o seu login master entra.'
          : 'Só o login master entra aqui. O cliente não altera módulos.'}
        {' '}Você cria a loja, escolhe o modelo e ajusta o que entra e o que não entra.
      </p>

      {!editando && (
        <>
          <div className="acoes">
            <button type="button" className="botao" onClick={abrirNovo}>+ Nova loja (tenant)</button>
          </div>
          <div className="modulos-lista" style={{ marginTop: 14 }}>
            {tenants.map((tenant) => {
              const ligados = CATALOGO_MODULOS.filter((m) => tenant.modulos?.[m.id]).map((m) => m.label);
              return (
                <div className="modulo-linha" key={tenant.id}>
                  <div className="modulo-texto">
                    <strong>{tenant.nome}</strong>
                    <span>
                      {MODELOS_TENANT.find((m) => m.id === tenant.modelo)?.label || tenant.modelo}
                      {tenant.dono ? ` · ${tenant.dono}` : ''}
                    </span>
                    <span>Entra: {ligados.length ? ligados.join(', ') : 'só o núcleo'}</span>
                  </div>
                  <button type="button" className="botao secundario" onClick={() => abrirExistente(tenant)}>
                    Configurar
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {editando && (
        <form onSubmit={(e) => { e.preventDefault(); onSalvar(editando, () => setEditando(null)); }}>
          <div className="campos">
            <label>
              Nome da loja
              <input
                value={editando.nome} required placeholder="Ex.: Espetaria do Zé"
                onChange={(e) => setEditando({ ...editando, nome: e.target.value })}
              />
            </label>
            <label>
              Dono
              <input
                value={editando.dono || ''} placeholder="Nome de quem comprou"
                onChange={(e) => setEditando({ ...editando, dono: e.target.value })}
              />
            </label>
            <label>
              Modelo pronto
              <select value={editando.modelo} onChange={(e) => trocarModelo(e.target.value)}>
                {MODELOS_TENANT.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <label>
              Cor da marca
              <input
                type="color" value={editando.cor || '#14666b'}
                onChange={(e) => setEditando({ ...editando, cor: e.target.value })}
              />
            </label>
          </div>
          <p className="sub">{MODELOS_TENANT.find((m) => m.id === editando.modelo)?.descricao}</p>

          <h3 style={{ marginTop: 18 }}>Sempre entra (núcleo, não desliga)</h3>
          <p className="sub">{NUCLEO.map((n) => n.label).join(' · ')}</p>

          <h3 style={{ marginTop: 18 }}>O que entra neste PDV</h3>
          {avisos.map((aviso) => <p className="alerta-item" key={aviso} role="status">{aviso}</p>)}
          <div className="modulos-lista">
            {CATALOGO_MODULOS.map((modulo) => {
              const ligado = Boolean(editando.modulos[modulo.id]);
              const deps = [
                ...(modulo.dependencias || []).map((d) => `precisa de ${rotuloModulo(d)}`),
                ...(modulo.dependenciasAlternativas || []).map(
                  (g) => `precisa de um: ${g.map(rotuloModulo).join(' ou ')}`,
                ),
              ];
              return (
                <div className="modulo-linha" key={modulo.id}>
                  <div className="modulo-texto">
                    <strong>{modulo.label}</strong>
                    <span>{modulo.descricao}</span>
                    {deps.length > 0 && <span>{deps.join(' · ')}</span>}
                  </div>
                  <button
                    type="button"
                    className={ligado ? 'modulo-toggle ligado' : 'modulo-toggle'}
                    aria-pressed={ligado}
                    aria-label={`${ligado ? 'Tirar' : 'Colocar'} ${modulo.label} deste PDV`}
                    onClick={() => alternar(modulo.id)}
                  >
                    {ligado ? 'Entra' : 'Não entra'}
                  </button>
                </div>
              );
            })}
          </div>

          <h3 style={{ marginTop: 18 }}>Prévia: o menu que o cliente vai ver</h3>
          <div className="previa-menu" aria-label="Prévia do menu do cliente">
            {previaMenuCliente(editando.modulos).map((item) => (
              <span className="previa-item" key={item}>{item}</span>
            ))}
          </div>

          <div className="acoes" style={{ marginTop: 16, flexWrap: 'wrap' }}>
            <button type="submit" className="botao">Salvar loja</button>
            {demo && (
              <button
                type="button" className="botao secundario"
                onClick={() => onSalvar(editando, (salvo) => onAplicar(salvo || editando))}
              >
                Salvar e ver a cara do cliente
              </button>
            )}
            <button type="button" className="botao secundario" onClick={() => setEditando(null)}>
              Voltar à lista
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
