import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CATALOGO_MODULOS, abasDoCliente, linguagemDoTenant, normalizarModulos, publicarModulos } from '../config/modulosComercio.js';
import MasterPlataforma from './MasterPlataforma.jsx';
import { EQUIPAMENTOS_SUGERIDOS, calcularEnergiaEquipamento } from '../services/custoEnergia.js';
import {
  aguaDemoMode, carregarAgua, registrarVendaAgua, salvarProdutoAgua,
  importarXmlCompraAgua, salvarClienteAgua, ajustarEstoqueAgua, baixarFiadoAgua,
  textoLembreteFiado, processarLoteFiscalAgua, cancelarFiscalAgua,
  salvarCustoFixoAgua, removerCustoFixoAgua, simularPrecoAgua, salvarConfigAgua,
  conferirCaderninhoAgua, confirmarCaderninhoAgua,
  marcarVendaEntregueAgua, cancelarVendaAgua,
  salvarEquipamentoAgua, removerEquipamentoAgua,
  salvarTenantMaster, aplicarTenantMaster,
} from '../services/aguaApi.js';
import './DepositoAgua.css';

const brl = (v) => `R$ ${(Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dataBr = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
// Abas vêm de abasDoCliente (fonte única com a prévia do Master);
// 'master' é só da demonstração, não entra na cara do cliente.
const IDS_ABAS = ['dashboard', 'venda', 'acompanhamento', 'produtos', 'clientes', 'estoque', 'fiado', 'fiscal', 'financeiro', 'caderninho', 'config', 'master'];

function baixarArquivo(nome, conteudo, tipo = 'application/xml') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url; a.download = nome; a.click();
  URL.revokeObjectURL(url);
}

export default function DepositoAgua() {
  const [searchParams] = useSearchParams();
  const [aba, setAba] = useState(() => (IDS_ABAS.includes(searchParams.get('aba')) ? searchParams.get('aba') : 'dashboard'));
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [ok, setOk] = useState('');
  const [venda, setVenda] = useState({ clienteId: '', produtoId: '', quantidade: 1, vaziosRecolhidos: 1, formaPagamento: 'pix' });
  const [produtoForm, setProdutoForm] = useState({ nome: '', preco: 13, custo: 7, estoqueCheios: 0, estoqueMinimo: 10, ncm: '22011000', cfopVenda: '5102', csosn: '102' });
  const [clienteForm, setClienteForm] = useState({ nome: '', tipoPessoa: 'PF', documento: '', ie: '', telefone: '', endereco: '', bairro: '' });
  const [ajuste, setAjuste] = useState({ produtoId: '', cheiosDelta: 0, vaziosDelta: 0, motivo: '' });
  const [custoForm, setCustoForm] = useState({ nome: '', valorMensal: '' });
  const [simulador, setSimulador] = useState({ custoCompra: 7.74, custoEntregaPorGalao: 1, margemDesejadaPercentual: 35 });
  const [configForm, setConfigForm] = useState(null);
  const [lembrete, setLembrete] = useState('');
  const [caderninho, setCaderninho] = useState({ clientesTexto: '', fiadoTexto: '', estoqueTexto: '', custosTexto: '' });
  const [previaCaderninho, setPreviaCaderninho] = useState(null);
  const [periodoVendas, setPeriodoVendas] = useState('hoje');
  const [vendaDetalhe, setVendaDetalhe] = useState(null);
  const [equipForm, setEquipForm] = useState({ nome: 'Fritadeira elétrica', potenciaW: 3000, horasDia: 6, diasMes: 26, tarifaKwh: 0.85 });

  const recarregar = useCallback(async () => {
    try {
      const d = await carregarAgua();
      setDados(d);
      setConfigForm(d.config);
      setVenda((v) => ({
        ...v,
        clienteId: v.clienteId || d.clientes[0]?._id || '',
        produtoId: v.produtoId || d.produtos[0]?._id || '',
      }));
      setAjuste((a) => ({ ...a, produtoId: a.produtoId || d.produtos[0]?._id || '' }));
    } catch (e) {
      setErro(e.response?.data?.msg || e.message || 'Não foi possível carregar.');
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    carregarAgua()
      .then((d) => {
        if (!ativo) return;
        setDados(d);
        setConfigForm(d.config);
        setVenda((v) => ({ ...v, clienteId: v.clienteId || d.clientes[0]?._id || '', produtoId: v.produtoId || d.produtos[0]?._id || '' }));
        setAjuste((a) => ({ ...a, produtoId: a.produtoId || d.produtos[0]?._id || '' }));
      })
      .catch((e) => { if (ativo) setErro(e.response?.data?.msg || e.message || 'Não foi possível carregar.'); });
    return () => { ativo = false; };
  }, []);

  // White label por tenant: título, cor e manifest PWA com a marca da loja.
  useEffect(() => {
    const branding = dados?.config?.branding;
    if (!branding) return undefined;
    const tituloAnterior = document.title;
    if (branding.name) document.title = branding.name;
    const meta = document.querySelector('meta[name="theme-color"]');
    const corAnterior = meta?.getAttribute('content');
    if (meta && branding.themeColor) meta.setAttribute('content', branding.themeColor);
    const slug = dados?.config?.loja?.slug;
    let linkManifest = null;
    if (slug) {
      linkManifest = document.createElement('link');
      linkManifest.rel = 'manifest';
      linkManifest.href = `/api/agua-plataforma/manifest?loja=${encodeURIComponent(slug)}`;
      document.head.appendChild(linkManifest);
    }
    return () => {
      document.title = tituloAnterior;
      if (meta && corAnterior) meta.setAttribute('content', corAnterior);
      linkManifest?.remove();
    };
  }, [dados]);

  const executar = async (fn, mensagemOk) => {
    setErro(''); setOk('');
    try {
      const resultado = await fn();
      await recarregar();
      if (mensagemOk) setOk(typeof mensagemOk === 'function' ? mensagemOk(resultado) : mensagemOk);
      return resultado;
    } catch (e) {
      setErro(e.response?.data?.msg || e.message || 'Algo deu errado.');
      return null;
    }
  };

  // Fonte única: a conta do mês vem calculada do financeiro (demo e
  // back-end usam a mesma fórmula). Início e Dinheiro do mês leem os
  // mesmos campos — nenhum rótulo com valor diferente entre telas.
  const contaDoMes = dados?.financeiro?.contaDoMes || null;

  useEffect(() => {
    if (dados?.config?.modulos) publicarModulos(dados.config.modulos);
  }, [dados?.config?.modulos]);

  if (!dados) {
    return <main className="agua"><h1>Meu Comércio</h1>{erro ? <p className="erro">{erro}</p> : <p>Carregando…</p>}</main>;
  }

  const { dashboard: d, produtos, clientes, vendas, fiados, fiscal, custosFixos, equipamentos = [], masterTenants = [], financeiro: f, config, diagnostico } = dados;
  const ling = linguagemDoTenant(config.modulos, config.modelo || config.ramo);
  const modulos = ling.modulos;
  const produtoVenda = produtos.find((p) => p._id === venda.produtoId);
  const simulacao = simularPrecoAgua(simulador);

  return (
    <main className="agua">
      <h1>{config.branding?.name || 'Meu Comércio'}</h1>
      <p className="sub">{ling.subtitulo}</p>
      {aguaDemoMode && (
        <div className="aviso">
          <strong>Demonstração com dados fictícios</strong> {ling.bannerDemo}.
          Nada aqui é venda real{ling.fiscal ? ' nem nota emitida' : ''}. Os dados ficam só nesta aba do navegador.
        </div>
      )}
      {ling.fiscal && diagnostico.modo !== 'emissao_real' && (
        <div className="aviso">
          Notas fiscais em <strong>simulação local/homologação pendente</strong>: o sistema monta e guarda o XML,
          mas nenhuma autorização da SEFAZ é simulada. Para emitir de verdade faltam certificado A1 do CNPJ,
          IE ativa, credenciamento na SEFAZ-SP e a assinatura digital auditada.
        </div>
      )}
      <nav className="abas" aria-label="Seções da loja">
        {[...abasDoCliente(modulos), ...(aguaDemoMode ? [['master', 'Master (demonstração)']] : [])].map(([id, rotulo]) => (
          <button key={id} type="button" className={aba === id ? 'ativa' : ''} onClick={() => setAba(id)}>{rotulo}</button>
        ))}
      </nav>
      {erro && <p className="erro" role="alert">{erro}</p>}
      {ok && <p className="ok" role="status">{ok}</p>}

      {aba === 'dashboard' && (
        <>
          <section className="painel" aria-label="A conta do mês sem papel">
            <h2>A conta do mês, sem papel</h2>
            <p className="sub">É a conta que você fazia de cabeça, agora com número confiável.</p>
            <div className="grade">
              <div className="cartao"><div className="rotulo">Quanto entrou (vendas do mês)</div><div className="valor">{brl(contaDoMes.entrou)}</div><div className="detalhe">{d.galoesMes} {ling.unidade} vendidos</div></div>
              <div className="cartao"><div className="rotulo">Quanto é custo (compra + contas fixas)</div><div className="valor">{brl(contaDoMes.custos)}</div><div className="detalhe">{ling.custoUnitarioRotulo}: {brl(f.custoVariavelPorGalao)}</div></div>
              <div className="cartao"><div className="rotulo">Imposto e reserva (DAS + guardar pro giro)</div><div className="valor">{brl(contaDoMes.impostoReserva)}</div><div className="detalhe">DAS {brl(config.dasMensal)} + reserva que falta {brl(f.faltaReservaGiro)}</div></div>
              <div className="cartao"><div className="rotulo">Pode tirar (pró-labore seguro)</div><div className="valor">{brl(contaDoMes.podeTirar)}</div><div className="detalhe">Sem quebrar o capital de giro</div></div>
              <div className="cartao"><div className="rotulo">Sobrou do mês depois de tirar</div><div className="valor">{brl(contaDoMes.sobraDoMes)}</div><div className="detalhe">{ling.reporDetalhe}</div></div>
              <div className="cartao"><div className="rotulo">Precisa ficar no caixa (giro)</div><div className="valor">{brl(contaDoMes.precisaFicarNoCaixa)}</div><div className="detalhe">{ling.giroDetalhe}</div></div>
            </div>
          </section>

          <div className="grade">
            <div className="cartao"><div className="rotulo">Vendas de hoje</div><div className="valor">{brl(d.vendasDiaValor)}</div><div className="detalhe">{d.galoesDia} {ling.unidade}</div></div>
            <div className="cartao"><div className="rotulo">{ling.estoqueRotulo}</div><div className="valor">{d.estoqueCheios}</div>{ling.agua && <div className="detalhe">{d.estoqueVazios} vazios esperando troca</div>}</div>
            {ling.agua && <div className="cartao"><div className="rotulo">Vasilhames na rua</div><div className="valor">{d.vasilhameNaRua}</div><div className="detalhe">Galões seus na casa dos clientes</div></div>}
            {ling.fiado && <div className="cartao"><div className="rotulo">Fiado em aberto</div><div className="valor">{brl(d.fiadoAberto)}</div></div>}
            <button type="button" className="cartao cartao-botao" onClick={() => setAba('acompanhamento')}>
              <div className="rotulo">Acompanhamento de vendas</div>
              <div className="valor">{vendas.filter((v) => v.statusEntrega === 'a_entregar').length} {ling.entrega ? 'a entregar' : 'a concluir'}</div>
              <div className="detalhe">Toque para ver as vendas de hoje</div>
            </button>
            {ling.fiscal && <div className="cartao">
              <div className="rotulo">Teto do MEI no ano ({brl(d.tetoMei.anual)})</div>
              <div className="valor">{d.tetoMei.percentual}%</div>
              <div className="detalhe">{brl(d.tetoMei.faturadoAno)} faturados</div>
              <div className="barra"><div style={{ width: `${Math.min(100, d.tetoMei.percentual)}%` }} /></div>
            </div>}
            {ling.fiscal && <div className="cartao">
              <div className="rotulo">Fechamento do mês</div>
              <div className="detalhe">Pessoa física (consolidado): {brl(d.fechamentoMes.pfConsolidado.valor)} em {d.fechamentoMes.pfConsolidado.vendas} vendas</div>
              <div className="detalhe">Empresa (NF-e): {d.fechamentoMes.pjNotas} nota(s), {brl(d.fechamentoMes.pjValor)}</div>
              <div className="detalhe">{d.fiscalPendentes} documento(s) fiscal(is) pendente(s)</div>
            </div>}
          </div>
          {d.alertas.length > 0 && (
            <section className="painel"><h2>Avisos</h2>
              {d.alertas.map((a) => <p className="alerta-item" key={a}>{a}</p>)}
            </section>
          )}
        </>
      )}

      {aba === 'venda' && (
        <section className="painel">
          <h2>{abasDoCliente(modulos).find(([id]) => id === 'venda')[1]}</h2>
          <div className="produtos-grade">
            {produtos.map((p) => (
              <button key={p._id} type="button" className={`produto-botao ${venda.produtoId === p._id ? 'selecionado' : ''}`}
                onClick={() => setVenda({ ...venda, produtoId: p._id })}>
                <div>{p.nome}</div>
                <div className="preco">{brl(p.preco)}</div>
                <div className="detalhe">{ling.agua ? `${p.estoqueCheios} cheios · ${p.estoqueVazios} vazios` : `${p.estoqueCheios} em estoque`}</div>
              </button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); executar(() => registrarVendaAgua(venda), `Venda registrada: estoque${ling.agua ? ', vasilhame' : ''}${ling.fiscal ? ' e fila fiscal' : ''} atualizados.`); }}>
            <div className="campos">
              <label>Cliente
                <select value={venda.clienteId} onChange={(e) => setVenda({ ...venda, clienteId: e.target.value })} required>
                  {clientes.map((c) => <option key={c._id} value={c._id}>{c.nome} ({c.tipoPessoa}){ling.agua ? ` — ${c.saldoVasilhame} vasilhame(s) com ele` : ''}</option>)}
                </select>
              </label>
              <label>{ling.quantidadeVendaRotulo}
                <input type="number" min="1" step="1" value={venda.quantidade} onChange={(e) => setVenda({ ...venda, quantidade: Number(e.target.value) })} required />
              </label>
              {ling.agua && (
                <label>Vazios recolhidos (módulo água)
                  <input type="number" min="0" step="1" value={venda.vaziosRecolhidos} onChange={(e) => setVenda({ ...venda, vaziosRecolhidos: Number(e.target.value) })} />
                </label>
              )}
              <label>Pagamento
                <select value={venda.formaPagamento} onChange={(e) => setVenda({ ...venda, formaPagamento: e.target.value })}>
                  <option value="pix">Pix</option><option value="dinheiro">Dinheiro</option>
                  <option value="cartao">Cartão</option>{ling.fiado && <option value="fiado">Fiado (15 dias)</option>}
                </select>
              </label>
            </div>
            <p>Total: <strong>{brl((produtoVenda?.preco || 0) * venda.quantidade)}</strong>
              {ling.fiscal && (clientes.find((c) => c._id === venda.clienteId)?.tipoPessoa === 'PJ'
                ? ' · Cliente empresa: gera NF-e individual na fila fiscal.'
                : ' · Cliente pessoa física: entra no consolidado mensal.')}</p>
            <div className="acoes"><button className="botao botao-grande" type="submit">Registrar venda</button></div>
          </form>
          <h2 style={{ marginTop: 24 }}>Últimas vendas</h2>
          <div className="tabela-wrap"><table>
            <thead><tr><th>Data</th><th>Cliente</th><th>Produto</th><th>Qtd</th>{ling.agua && <th>Vazios</th>}<th>Pagamento</th><th>Total</th></tr></thead>
            <tbody>{vendas.slice(0, 20).map((v) => (
              <tr key={v._id}><td>{dataBr(v.entregueEm)}</td><td>{v.clienteNome}</td><td>{v.produtoNome}</td>
                <td>{v.quantidade}</td>{ling.agua && <td>{v.vaziosRecolhidos}</td>}<td>{v.formaPagamento}</td><td>{brl(v.total)}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
      )}


      {aba === 'acompanhamento' && (() => {
        const agora = new Date();
        const noPeriodo = (v) => {
          const data = new Date(v.entregueEm);
          if (periodoVendas === 'hoje') return data.toDateString() === agora.toDateString();
          if (periodoVendas === 'semana') return agora - data <= 7 * 86400000;
          return data.getMonth() === agora.getMonth() && data.getFullYear() === agora.getFullYear();
        };
        const lista = vendas.filter(noPeriodo);
        const pendentes = vendas.filter((v) => v.statusEntrega === 'a_entregar');
        const fiadoVencendo = fiados.filter((fi) => fi.status !== 'pago'
          && new Date(fi.vencimento) <= new Date(agora.getTime() + 7 * 86400000));
        const rotuloStatus = ling.entrega ? { entregue: 'Entregue', a_entregar: 'A entregar', cancelada: 'Cancelada' } : { entregue: 'Concluída', a_entregar: 'A concluir', cancelada: 'Cancelada' };
        const rotuloPagamento = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', fiado: 'Fiado' };
        return (
          <section className="painel" aria-label="Acompanhamento de vendas">
            <h2>Acompanhamento de vendas</h2>
            <p className="sub">Quem comprou, o que saiu, o que falta {ling.entrega ? 'entregar' : 'concluir'} e o que já foi pago.</p>
            <div className="grade">
              <div className="cartao"><div className="rotulo">{ling.entrega ? 'Falta entregar' : 'Falta concluir'}</div><div className="valor">{pendentes.length}</div><div className="detalhe">{brl(pendentes.reduce((s, v) => s + v.total, 0))} em vendas pendentes</div></div>
              {ling.fiado && <div className="cartao"><div className="rotulo">Fiado vencendo (7 dias)</div><div className="valor">{brl(fiadoVencendo.reduce((s, fi) => s + (fi.valor - fi.valorPago), 0))}</div><div className="detalhe">{fiadoVencendo.length} conta(s) para cobrar</div></div>}
              <div className="cartao"><div className="rotulo">Vendido no período</div><div className="valor">{brl(lista.filter((v) => v.statusEntrega !== 'cancelada').reduce((s, v) => s + v.total, 0))}</div><div className="detalhe">{lista.length} venda(s)</div></div>
            </div>
            <div className="abas" role="group" aria-label="Período das vendas" style={{ marginTop: 14 }}>
              {[['hoje', 'Hoje'], ['semana', 'Semana'], ['mes', 'Mês']].map(([id, rotulo]) => (
                <button key={id} type="button" className={periodoVendas === id ? 'ativa' : ''} onClick={() => setPeriodoVendas(id)}>{rotulo}</button>
              ))}
            </div>
            <ul className="fila-fiscal">
              {lista.map((v) => (
                <li className="fiscal-item" key={v._id}>
                  <div className="fiscal-topo">
                    <strong>{v.clienteNome || 'Cliente'} · {brl(v.total)}</strong>
                    <span className="fiscal-status">{rotuloStatus[v.statusEntrega] || rotuloStatus.entregue}</span>
                  </div>
                  <div className="detalhe">
                    {new Date(v.entregueEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    {' · '}{v.quantidade}× {v.produtoNome || 'produto'} · {rotuloPagamento[v.formaPagamento] || v.formaPagamento}
                  </div>
                  <div className="acoes" style={{ flexWrap: 'wrap' }}>
                    <button type="button" className="botao secundario" onClick={() => setVendaDetalhe(vendaDetalhe?._id === v._id ? null : v)}>Detalhe</button>
                    {v.statusEntrega === 'a_entregar' && (
                      <button type="button" className="botao" onClick={() => executar(() => marcarVendaEntregueAgua(v._id), ling.entrega ? 'Venda marcada como entregue.' : 'Venda marcada como concluída.')}>{ling.entrega ? 'Entreguei' : 'Concluir'}</button>
                    )}
                    {v.statusEntrega !== 'cancelada' && (
                      <button type="button" className="botao perigo" onClick={() => executar(() => cancelarVendaAgua(v._id), 'Venda cancelada e estoque devolvido.')}>Cancelar venda</button>
                    )}
                  </div>
                  {vendaDetalhe?._id === v._id && (
                    <div className="detalhe" style={{ marginTop: 8 }}>
                      {v.quantidade} × {brl(v.precoUnitario)} = {brl(v.total)}{ling.agua ? ` · vazios recolhidos: ${v.vaziosRecolhidos}` : ''}
                      {' · '}pagamento: {rotuloPagamento[v.formaPagamento] || v.formaPagamento}
                      {' · '}situação: {rotuloStatus[v.statusEntrega] || rotuloStatus.entregue}
                    </div>
                  )}
                </li>
              ))}
              {lista.length === 0 && <li className="fiscal-item">Nenhuma venda neste período.</li>}
            </ul>
          </section>
        );
      })()}

      {aba === 'produtos' && (
        <>
          <section className="painel">
            <h2>Produtos</h2>
            <div className="tabela-wrap"><table>
              <thead><tr><th>Nome</th><th>Preço</th><th>Custo</th><th>{ling.agua ? 'Cheios' : 'Estoque'}</th>{ling.agua && <th>Vazios</th>}{(ling.fiscal || ling.comprasXml) && <><th>NCM</th><th>CFOP/CSOSN venda</th></>}</tr></thead>
              <tbody>{produtos.map((p) => (
                <tr key={p._id}><td>{p.nome}</td><td>{brl(p.preco)}</td><td>{brl(p.custo)}</td>
                  <td>{p.estoqueCheios}</td>{ling.agua && <td>{p.estoqueVazios}</td>}{(ling.fiscal || ling.comprasXml) && <><td>{p.ncm}</td><td>{p.cfopVenda} / {p.csosn}</td></>}</tr>
              ))}</tbody>
            </table></div>
          </section>
          {ling.comprasXml && <section className="painel">
            <h2>Cadastrar pela nota de compra (XML)</h2>
            <p className="sub">Suba o XML da NF-e do fornecedor: o sistema cadastra o produto, dá entrada {ling.agua ? 'nos galões cheios' : 'no estoque'}, atualiza o custo e sugere o perfil fiscal (CFOP/CSOSN) lido da nota.</p>
            <input type="file" accept=".xml,text/xml" aria-label="Arquivo XML da nota de compra"
              onChange={async (e) => {
                const arquivo = e.target.files?.[0];
                if (!arquivo) return;
                const xml = await arquivo.text();
                executar(() => importarXmlCompraAgua(xml),
                  (r) => `Nota ${r.nota.numero} de ${r.nota.emitente}: ${r.resultados.map((x) => `${x.produto} (+${x.entrada})`).join('; ')}`);
              }} />
          </section>}
          <section className="painel">
            <h2>Cadastro manual rápido</h2>
            <form onSubmit={(e) => { e.preventDefault(); executar(() => salvarProdutoAgua(produtoForm), 'Produto cadastrado.'); }}>
              <div className="campos">
                <label>Nome<input value={produtoForm.nome} onChange={(e) => setProdutoForm({ ...produtoForm, nome: e.target.value })} required /></label>
                <label>Preço de venda (R$)<input type="number" step="0.01" min="0" value={produtoForm.preco} onChange={(e) => setProdutoForm({ ...produtoForm, preco: e.target.value })} /></label>
                <label>Custo de compra (R$)<input type="number" step="0.01" min="0" value={produtoForm.custo} onChange={(e) => setProdutoForm({ ...produtoForm, custo: e.target.value })} /></label>
                <label>{ling.agua ? 'Galões cheios em estoque' : 'Quantidade em estoque'}<input type="number" min="0" step="1" value={produtoForm.estoqueCheios} onChange={(e) => setProdutoForm({ ...produtoForm, estoqueCheios: e.target.value })} /></label>
                <label>Estoque mínimo (aviso)<input type="number" min="0" step="1" value={produtoForm.estoqueMinimo} onChange={(e) => setProdutoForm({ ...produtoForm, estoqueMinimo: e.target.value })} /></label>
                {(ling.fiscal || ling.comprasXml) && <>
                <label>NCM<input value={produtoForm.ncm} onChange={(e) => setProdutoForm({ ...produtoForm, ncm: e.target.value })} /></label>
                <label>CFOP de venda<input value={produtoForm.cfopVenda} onChange={(e) => setProdutoForm({ ...produtoForm, cfopVenda: e.target.value })} /></label>
                <label>CSOSN<input value={produtoForm.csosn} onChange={(e) => setProdutoForm({ ...produtoForm, csosn: e.target.value })} /></label>
                </>}
              </div>
              <div className="acoes"><button className="botao" type="submit">Cadastrar produto</button></div>
            </form>
          </section>
        </>
      )}

      {aba === 'clientes' && (
        <>
          <section className="painel">
            <h2>Clientes</h2>
            <div className="tabela-wrap"><table>
              <thead><tr><th>Nome</th><th>Tipo</th><th>Bairro</th><th>Telefone</th>{ling.agua && <th>Vasilhames com ele</th>}<th>{ling.ultimaCompraRotulo}</th></tr></thead>
              <tbody>{clientes.map((c) => (
                <tr key={c._id}><td>{c.nome}</td><td>{c.tipoPessoa}</td><td>{c.bairro || '—'}</td>
                  <td>{c.telefone || '—'}</td>{ling.agua && <td>{c.saldoVasilhame}</td>}<td>{dataBr(c.ultimaEntregaEm)}</td></tr>
              ))}</tbody>
            </table></div>
          </section>
          <section className="painel">
            <h2>Novo cliente</h2>
            <form onSubmit={(e) => { e.preventDefault(); executar(() => salvarClienteAgua(clienteForm), 'Cliente cadastrado.'); }}>
              <div className="campos">
                <label>Nome<input value={clienteForm.nome} onChange={(e) => setClienteForm({ ...clienteForm, nome: e.target.value })} required /></label>
                <label>Tipo
                  <select value={clienteForm.tipoPessoa} onChange={(e) => setClienteForm({ ...clienteForm, tipoPessoa: e.target.value })}>
                    <option value="PF">Pessoa física</option><option value="PJ">Empresa (CNPJ)</option>
                  </select>
                </label>
                <label>CPF ou CNPJ<input value={clienteForm.documento} onChange={(e) => setClienteForm({ ...clienteForm, documento: e.target.value })} /></label>
                {ling.fiscal && <label>Inscrição estadual (empresa)<input value={clienteForm.ie} onChange={(e) => setClienteForm({ ...clienteForm, ie: e.target.value })} /></label>}
                <label>Telefone / WhatsApp<input value={clienteForm.telefone} onChange={(e) => setClienteForm({ ...clienteForm, telefone: e.target.value })} /></label>
                <label>Endereço<input value={clienteForm.endereco} onChange={(e) => setClienteForm({ ...clienteForm, endereco: e.target.value })} /></label>
                <label>Bairro<input value={clienteForm.bairro} onChange={(e) => setClienteForm({ ...clienteForm, bairro: e.target.value })} /></label>
              </div>
              <div className="acoes"><button className="botao" type="submit">Cadastrar cliente</button></div>
            </form>
          </section>
        </>
      )}

      {aba === 'estoque' && (
        <>
          <div className="grade">
            {produtos.map((p) => (
              <div className="cartao" key={p._id}>
                <div className="rotulo">{p.nome}</div>
                <div className="valor">{p.estoqueCheios}{ling.agua ? ' cheios' : ' em estoque'}</div>
                <div className="detalhe">{ling.agua ? `${p.estoqueVazios} vazios no depósito · ` : ''}aviso abaixo de {p.estoqueMinimo}</div>
              </div>
            ))}
            {ling.agua && <div className="cartao"><div className="rotulo">Vasilhames na rua</div><div className="valor">{d.vasilhameNaRua}</div>
              <div className="detalhe">Valor de reposição parado: {brl(d.vasilhameNaRua * config.valorReposicaoVasilhame)}</div></div>}
          </div>
          <section className="painel">
            <h2>Ajuste manual de estoque</h2>
            <form onSubmit={(e) => { e.preventDefault(); executar(() => ajustarEstoqueAgua(ajuste), 'Estoque ajustado.'); }}>
              <div className="campos">
                <label>Produto
                  <select value={ajuste.produtoId} onChange={(e) => setAjuste({ ...ajuste, produtoId: e.target.value })}>
                    {produtos.map((p) => <option key={p._id} value={p._id}>{p.nome}</option>)}
                  </select>
                </label>
                <label>{ling.ajusteEstoqueRotulo}<input type="number" step="1" value={ajuste.cheiosDelta} onChange={(e) => setAjuste({ ...ajuste, cheiosDelta: Number(e.target.value) })} /></label>
                {ling.agua && <label>Vazios (+ entra, − sai)<input type="number" step="1" value={ajuste.vaziosDelta} onChange={(e) => setAjuste({ ...ajuste, vaziosDelta: Number(e.target.value) })} /></label>}
                <label>Motivo<input value={ajuste.motivo} onChange={(e) => setAjuste({ ...ajuste, motivo: e.target.value })} required placeholder={ling.motivoAjustePlaceholder} /></label>
              </div>
              <div className="acoes"><button className="botao" type="submit">Ajustar</button></div>
            </form>
          </section>
          <section className="painel">
            <h2>Movimentos recentes</h2>
            <div className="tabela-wrap"><table>
              <thead><tr><th>Data</th><th>Tipo</th><th>{ling.agua ? 'Cheios' : 'Estoque'}</th>{ling.agua && <th>Vazios</th>}<th>Motivo</th></tr></thead>
              <tbody>{(dados.movimentos || []).slice(0, 20).map((m) => (
                <tr key={m._id}><td>{dataBr(m.createdAt)}</td><td>{m.tipo}</td><td>{m.cheiosDelta}</td>{ling.agua && <td>{m.vaziosDelta}</td>}<td>{m.motivo}</td></tr>
              ))}</tbody>
            </table></div>
          </section>
        </>
      )}

      {aba === 'fiado' && (
        <section className="painel">
          <h2>Fiado / contas a receber</h2>
          <div className="tabela-wrap"><table>
            <thead><tr><th>Cliente</th><th>Valor</th><th>Pago</th><th>Em aberto</th><th>Vencimento</th><th>Situação</th><th>Ações</th></tr></thead>
            <tbody>{fiados.map((fi) => (
              <tr key={fi._id}>
                <td>{fi.clienteNome}</td><td>{brl(fi.valor)}</td><td>{brl(fi.valorPago)}</td>
                <td>{brl(fi.valor - fi.valorPago)}</td><td>{dataBr(fi.vencimento)}</td><td>{fi.status}</td>
                <td>
                  {fi.status !== 'pago' && (
                    <>
                      <button type="button" className="botao secundario"
                        onClick={() => executar(() => baixarFiadoAgua(fi._id, fi.valor - fi.valorPago), 'Fiado baixado.')}>Receber tudo</button>{' '}
                      <button type="button" className="botao secundario" onClick={() => setLembrete(textoLembreteFiado(fi))}>Texto de cobrança</button>
                    </>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
          {lembrete && (
            <>
              <p className="sub" style={{ marginTop: 14 }}>Texto pronto para você enviar no WhatsApp (o sistema não envia sozinho):</p>
              <textarea readOnly rows={4} style={{ width: '100%' }} value={lembrete} />
              <div className="acoes">
                <button type="button" className="botao secundario" onClick={() => navigator.clipboard?.writeText(lembrete)}>Copiar texto</button>
              </div>
            </>
          )}
        </section>
      )}

      {aba === 'fiscal' && (
        <>
          <section className="painel">
            <h2>Fila de notas (lote)</h2>
            <p className="sub">
              Empresa gera NF-e modelo 55 individual. Pessoa física acumula no documento consolidado do mês (regra 2027).
              O lote processa uma nota por vez, com autorização síncrona na SEFAZ-SP.
            </p>
            <div className="acoes" style={{ marginBottom: 14 }}>
              <button type="button" className="botao"
                onClick={() => executar(() => processarLoteFiscalAgua(), (r) => `Lote processado: ${r.processados} documento(s).`)}>
                Processar lote agora
              </button>
            </div>
            <ul className="fila-fiscal">{fiscal.map((doc) => (
                <li className="fiscal-item" key={doc._id}>
                  <div className="fiscal-topo">
                    <strong>{doc.tipo === 'nfe55' ? 'NF-e 55 (empresa)' : `Consolidado PF ${doc.competencia || ''}`}</strong>
                    <span className="fiscal-status">{doc.status}</span>
                  </div>
                  <div className="detalhe">{doc.clienteNome} · {doc.quantidadeVendas} venda(s) · {brl(doc.valorTotal)}</div>
                  <div className="detalhe">Número: {doc.numero || (doc.numeroSimulado ? `${doc.numeroSimulado} (simulação)` : '—')}</div>
                  {doc.mensagem ? <div className="detalhe">{doc.mensagem}</div> : null}
                  <div className="acoes">
                    {doc.xml && (
                      <button type="button" className="botao secundario"
                        onClick={() => baixarArquivo(`nfe-${doc.numero || doc.numeroSimulado}.xml`, doc.xml)}>Baixar XML</button>
                    )}
                    {doc.xml && (
                      <button type="button" className="botao secundario"
                        onClick={() => baixarArquivo(`danfe-previa-${doc.numero || doc.numeroSimulado}.html`,
                          `<html><body><h1>Prévia DANFE — sem valor fiscal</h1><p>Documento ${doc.tipo}, valor ${brl(doc.valorTotal)}, situação ${doc.status}.</p><pre>${doc.xml.replace(/</g, '&lt;')}</pre></body></html>`, 'text/html')}>
                        Prévia DANFE
                      </button>
                    )}
                    {doc.status !== 'cancelada' && (
                      <button type="button" className="botao perigo"
                        onClick={() => executar(() => cancelarFiscalAgua(doc._id, 'Cancelamento solicitado pelo dono do deposito'), 'Documento cancelado.')}>
                        Cancelar
                      </button>
                    )}
                  </div>
                </li>
              ))}</ul>
          </section>
          <section className="painel">
            <h2>O que falta para emitir de verdade</h2>
            <ul>
              {[...new Set([...(diagnostico.pendencias || []), ...(diagnostico.preRequisitos || [])])]
                .map((item) => <li key={item}>{item}</li>)}
            </ul>
            <p className="sub">
              Ambiente atual: {diagnostico.ambiente} · Série {diagnostico.serie} · Próximo número real: {diagnostico.proximoNumero}.
              A numeração real só é usada no envio à SEFAZ (a inutilização foi desligada em SP), e a simulação usa numeração separada.
              MEI é dispensado de destacar CBS/IBS: o imposto segue no DAS fixo.
            </p>
          </section>
        </>
      )}

      {aba === 'financeiro' && (
        <>
          <section className="painel" aria-label="Conta do mês em linguagem simples">
            <h2>Dinheiro do mês, sem jargão</h2>
            <div className="grade">
              <div className="cartao"><div className="rotulo">Quanto entrou</div><div className="valor">{brl(contaDoMes.entrou)}</div><div className="detalhe">Recebido sem fiado: {brl(f.recebimentosMes)}</div></div>
              <div className="cartao"><div className="rotulo">{ling.custoUnitarioRotulo}</div><div className="valor">{brl(f.custoVariavelPorGalao)}</div><div className="detalhe">Compra + entrega. Sobra {brl(f.margemContribuicaoPorGalao)} por {ling.unidadeSingular} ({f.margemPercentual}%)</div></div>
              <div className="cartao"><div className="rotulo">Contas fixas do mês</div><div className="valor">{brl(f.custosFixosMes)}</div><div className="detalhe">Precisa vender {f.pontoEquilibrioGaloes ?? '—'} {ling.unidade}/mês só para empatar</div></div>
              <div className="cartao"><div className="rotulo">Pode tirar (pró-labore seguro)</div><div className="valor">{brl(contaDoMes.podeTirar)}</div><div className="detalhe">{config.percentualProlabore}% do que sobra depois de completar a reserva</div></div>
              <div className="cartao"><div className="rotulo">Sobrou do mês depois de tirar</div><div className="valor">{brl(contaDoMes.sobraDoMes)}</div><div className="detalhe">Entrou − custo − imposto/reserva − pode tirar</div></div>
              <div className="cartao"><div className="rotulo">Precisa ficar no caixa (giro)</div><div className="valor">{brl(contaDoMes.precisaFicarNoCaixa)}</div><div className="detalhe">{ling.giroDetalhe}</div></div>
              <div className="cartao"><div className="rotulo">Recebido menos compras e contas (caixa livre)</div><div className="valor">{brl(f.caixaLivreMes)}</div><div className="detalhe">Resultado do mês: {brl(f.resultadoOperacionalMes)}</div></div>
            </div>
          </section>

          <section className="painel">
            <h2>Custos fixos mensais</h2>
            <div className="tabela-wrap"><table>
              <thead><tr><th>Conta</th><th>Valor/mês</th><th /></tr></thead>
              <tbody>{custosFixos.map((c) => (
                <tr key={c._id}><td>{c.nome}</td><td>{brl(c.valorMensal)}</td>
                  <td><button type="button" className="botao perigo" onClick={() => executar(() => removerCustoFixoAgua(c._id), 'Custo removido.')}>Remover</button></td></tr>
              ))}</tbody>
            </table></div>
            <form onSubmit={(e) => { e.preventDefault(); executar(() => salvarCustoFixoAgua(custoForm), 'Custo fixo cadastrado.'); }}>
              <div className="campos">
                <label>Nome da conta<input value={custoForm.nome} onChange={(e) => setCustoForm({ ...custoForm, nome: e.target.value })} required placeholder="Ex.: aluguel" /></label>
                <label>Valor por mês (R$)<input type="number" step="0.01" min="0" value={custoForm.valorMensal} onChange={(e) => setCustoForm({ ...custoForm, valorMensal: e.target.value })} required /></label>
              </div>
              <div className="acoes"><button className="botao" type="submit">Adicionar custo fixo</button></div>
            </form>
          </section>


          {modulos.auxiliaresCusto && (
            <section className="painel" aria-label="Auxiliar de custo de energia">
              <h2>Auxiliar de custo: energia dos equipamentos</h2>
              <p className="sub">
                Fritadeira, geladeira e estufa gastam todo mês — aqui esse gasto entra sozinho
                nas contas fixas e na conta do mês.
                {f.energia?.custoMes > 0 && <> Hoje: <strong>{brl(f.energia.custoMes)}/mês</strong> ({f.energia.kwhMes} kWh)
                {f.energia.custoPorVenda != null && <>, ou {brl(f.energia.custoPorVenda)} por venda do mês</>}.</>}
              </p>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 48 }}>
                <input
                  type="checkbox"
                  checked={config.widgetsAuxiliares?.energia !== false}
                  onChange={(e) => executar(
                    () => salvarConfigAgua({ widgetsAuxiliares: { energia: e.target.checked } }),
                    e.target.checked ? 'Widget de energia ligado.' : 'Widget de energia desligado.',
                  )}
                />
                Usar o widget de energia na conta do mês
              </label>
              <ul className="fila-fiscal">
                {equipamentos.map((eq) => {
                  const calc = calcularEnergiaEquipamento(eq);
                  return (
                    <li className="fiscal-item" key={eq._id}>
                      <div className="fiscal-topo">
                        <strong>{eq.nome} · {brl(calc.custoMes)}/mês</strong>
                        <span className="fiscal-status">{calc.kwhMes} kWh/mês</span>
                      </div>
                      <div className="detalhe">
                        {eq.potenciaW} W · {eq.horasDia}h por dia · {eq.diasMes} dias/mês · tarifa {brl(eq.tarifaKwh)}/kWh
                      </div>
                      <div className="acoes">
                        <button type="button" className="botao perigo" onClick={() => executar(() => removerEquipamentoAgua(eq._id), 'Equipamento removido.')}>Remover</button>
                      </div>
                    </li>
                  );
                })}
                {equipamentos.length === 0 && <li className="fiscal-item">Nenhum equipamento cadastrado ainda.</li>}
              </ul>
              <form onSubmit={(e) => { e.preventDefault(); executar(() => salvarEquipamentoAgua({
                nome: equipForm.nome, potenciaW: Number(equipForm.potenciaW),
                horasDia: Number(equipForm.horasDia), diasMes: Number(equipForm.diasMes),
                tarifaKwh: Number(equipForm.tarifaKwh),
              }), 'Equipamento cadastrado e somado no custo do mês.'); }}>
                <div className="campos">
                  <label>Equipamento
                    <select value={equipForm.nome} onChange={(e) => {
                      const sugerido = EQUIPAMENTOS_SUGERIDOS.find((s) => s.nome === e.target.value);
                      setEquipForm({ ...equipForm, nome: e.target.value, ...(sugerido || {}) });
                    }}>
                      {EQUIPAMENTOS_SUGERIDOS.map((s) => <option key={s.nome} value={s.nome}>{s.nome}</option>)}
                    </select>
                  </label>
                  <label>Potência (W)<input type="number" min="1" value={equipForm.potenciaW} onChange={(e) => setEquipForm({ ...equipForm, potenciaW: e.target.value })} required /></label>
                  <label>Horas ligada por dia<input type="number" step="0.5" min="0" max="24" value={equipForm.horasDia} onChange={(e) => setEquipForm({ ...equipForm, horasDia: e.target.value })} required /></label>
                  <label>Dias no mês<input type="number" min="0" max="31" value={equipForm.diasMes} onChange={(e) => setEquipForm({ ...equipForm, diasMes: e.target.value })} required /></label>
                  <label>Tarifa (R$/kWh)<input type="number" step="0.01" min="0" value={equipForm.tarifaKwh} onChange={(e) => setEquipForm({ ...equipForm, tarifaKwh: e.target.value })} required /></label>
                </div>
                <p>
                  Conta: {equipForm.potenciaW} W × {equipForm.horasDia}h × {equipForm.diasMes} dias
                  {' = '}<strong>{calcularEnergiaEquipamento(equipForm).kwhMes} kWh/mês</strong>
                  {' = '}<strong>{brl(calcularEnergiaEquipamento(equipForm).custoMes)}/mês</strong>
                </p>
                <div className="acoes"><button className="botao" type="submit">Adicionar equipamento</button></div>
              </form>
            </section>
          )}

          <section className="painel">
            <h2>Se o fornecedor aumentar, qual preço cobrar?</h2>
            <div className="campos" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
              <label>Custo novo de compra (R$)<input type="number" step="0.01" min="0" value={simulador.custoCompra} onChange={(e) => setSimulador({ ...simulador, custoCompra: Number(e.target.value) })} /></label>
              <label>{ling.custoEntregaRotulo}<input type="number" step="0.01" min="0" value={simulador.custoEntregaPorGalao} onChange={(e) => setSimulador({ ...simulador, custoEntregaPorGalao: Number(e.target.value) })} /></label>
              <label>Margem que você quer (%)<input type="number" step="1" min="0" max="90" value={simulador.margemDesejadaPercentual} onChange={(e) => setSimulador({ ...simulador, margemDesejadaPercentual: Number(e.target.value) })} /></label>
            </div>
            <p>Preço sugerido: <strong>{brl(simulacao.precoSugerido)}</strong> (custo total {brl(simulacao.custoPorGalao)}, sobra {brl(simulacao.lucroPorGalao)} por {ling.unidadeSingular}).</p>
          </section>
        </>
      )}

      {aba === 'caderninho' && (
        <section className="painel">
          <h2>Sair do caderninho</h2>
          <p className="sub">
            Cole das suas anotações ou da planilha, um por linha, campos separados por ponto e vírgula.
            Primeiro confira — nada é gravado até você confirmar.
          </p>
          <div className="campos" style={{ display: 'grid', gap: 14 }}>
            <label>Clientes — nome;telefone;bairro;PF ou PJ
              <textarea rows={4} value={caderninho.clientesTexto} onChange={(e) => setCaderninho({ ...caderninho, clientesTexto: e.target.value })}
                placeholder={'Maria Silva;11999990001;Centro;PF'} />
            </label>
            {ling.fiado && <label>Fiado aberto — cliente;valor;vencimento (AAAA-MM-DD)
              <textarea rows={3} value={caderninho.fiadoTexto} onChange={(e) => setCaderninho({ ...caderninho, fiadoTexto: e.target.value })}
                placeholder={'Maria Silva;26,00;2027-01-15'} />
            </label>}
            <label>Estoque inicial — produto;preço;custo;quantidade
              <textarea rows={3} value={caderninho.estoqueTexto} onChange={(e) => setCaderninho({ ...caderninho, estoqueTexto: e.target.value })}
                placeholder={ling.agua ? 'Água mineral 20L;13,00;7,00;48' : 'Produto de exemplo;13,00;7,00;48'} />
            </label>
            <label>Custos fixos — nome;valor por mês
              <textarea rows={3} value={caderninho.custosTexto} onChange={(e) => setCaderninho({ ...caderninho, custosTexto: e.target.value })}
                placeholder={'Aluguel;800,00'} />
            </label>
          </div>
          <div className="acoes">
            <button type="button" className="botao secundario"
              onClick={async () => { const previa = await executar(() => conferirCaderninhoAgua(caderninho)); if (previa) setPreviaCaderninho(previa); }}>
              Conferir antes de gravar
            </button>
            {previaCaderninho && !previaCaderninho.erros.length && (
              <button type="button" className="botao botao-grande"
                onClick={() => executar(() => confirmarCaderninhoAgua(caderninho),
                  (t) => `Caderninho importado: ${t.clientes} cliente(s), ${t.fiados} fiado(s), ${t.produtos} produto(s), ${t.custosFixos} custo(s) fixo(s).`)}>
                Confirmar e gravar
              </button>
            )}
          </div>
          {previaCaderninho && (
            <div style={{ marginTop: 14 }}>
              <p>Conferência: {previaCaderninho.totais.clientes} cliente(s), {previaCaderninho.totais.fiados} fiado(s),
                {' '}{previaCaderninho.totais.produtos} produto(s), {previaCaderninho.totais.custosFixos} custo(s) fixo(s).</p>
              {previaCaderninho.erros.map((e) => <p className="erro" key={e}>{e}</p>)}
            </div>
          )}
        </section>
      )}

      {aba === 'config' && configForm && (
        <section className="painel">
          <h2>Configurações da empresa / MEI</h2>
          <form onSubmit={(e) => {
            e.preventDefault();
            const numericos = ['serieNFe', 'tetoMeiAnual', 'precoPadrao', 'custoEntregaPorGalao', 'valorReposicaoVasilhame', 'percentualProlabore', 'reservaGiroAlvo', 'reservaGiroAtual', 'dasMensal', 'prazoFornecedorDias'];
            const payload = { ...configForm };
            numericos.forEach((c) => { payload[c] = Number(payload[c]) || 0; });
            executar(() => salvarConfigAgua(payload), 'Configurações salvas.');
          }}>
            <div className="campos">
              {[
                ['razaoSocial', 'Razão social / nome do MEI'], ['cnpj', 'CNPJ'],
                ...(ling.fiscal ? [['ie', 'Inscrição estadual']] : []),
                ['logradouro', 'Rua'], ['numeroEndereco', 'Número'], ['bairro', 'Bairro'],
                ['municipio', 'Cidade'], ['codigoMunicipio', 'Código IBGE da cidade'], ['uf', 'UF'], ['cep', 'CEP'],
              ].map(([campo, rotulo]) => (
                <label key={campo}>{rotulo}
                  <input value={configForm[campo] || ''} onChange={(e) => setConfigForm({ ...configForm, [campo]: e.target.value })} />
                </label>
              ))}
              {ling.fiscal && <label>Ambiente fiscal
                <select value={configForm.ambienteFiscal} onChange={(e) => setConfigForm({ ...configForm, ambienteFiscal: e.target.value })}>
                  <option value="homologacao">Homologação (teste, sem valor fiscal)</option>
                  <option value="producao">Produção (nota de verdade)</option>
                </select>
              </label>}
              {[
                ...(ling.fiscal ? [['serieNFe', 'Série da NF-e'], ['tetoMeiAnual', 'Teto do MEI no ano (R$)']] : []),
                ...(ling.agua ? [['precoPadrao', 'Preço padrão do galão (R$)'], ['custoEntregaPorGalao', 'Custo de entrega por galão (R$)'],
                ['valorReposicaoVasilhame', 'Valor de reposição do vasilhame (R$)']] : []),
                ['percentualProlabore', 'Pode tirar: % do que sobra'],
                ['reservaGiroAlvo', 'Reserva de giro que quer juntar (R$)'],
                ['reservaGiroAtual', 'Reserva de giro que já tem (R$)'],
                ['dasMensal', 'DAS mensal (R$)'], ['prazoFornecedorDias', 'Prazo do fornecedor (dias)'],
              ].map(([campo, rotulo]) => (
                <label key={campo}>{rotulo}
                  <input type="number" step="0.01" value={configForm[campo] ?? ''} onChange={(e) => setConfigForm({ ...configForm, [campo]: e.target.value })} />
                </label>
              ))}
            </div>
            <div className="acoes"><button className="botao" type="submit">Salvar configurações</button></div>
          </form>
          <h2 style={{ marginTop: 24 }}>O que entra no seu PDV</h2>
          <p className="sub">
            Quem monta o PDV da sua loja é o Master (Fox Tail), conforme o que você contratou.
            Para colocar ou tirar alguma função, fale com a Fox Tail.
          </p>
          <div className="modulos-lista">
            {CATALOGO_MODULOS.map((modulo) => {
              const ligado = normalizarModulos(config.modulos)[modulo.id];
              return (
                <div className="modulo-linha" key={modulo.id}>
                  <div className="modulo-texto">
                    <strong>{modulo.label}</strong>
                    <span>{modulo.descricao}</span>
                  </div>
                  <span className={ligado ? 'modulo-toggle ligado modulo-selo' : 'modulo-toggle modulo-selo'}>
                    {ligado ? 'Entra' : 'Não entra'}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="sub">
            Marca da loja: <strong>{config.branding?.name || config.razaoSocial || '—'}</strong>
            {config.branding?.themeColor ? ` · cor ${config.branding.themeColor}` : ''}.
            Cada vendedor vê a própria marca no celular, sem aplicativo separado.
          </p>
          {ling.fiscal && <p className="sub" style={{ marginTop: 14 }}>
            O certificado A1 nunca fica nesta tela nem no navegador: ele mora no cofre do servidor.
            Senha do gov.br também nunca é pedida ou guardada aqui.
          </p>}
        </section>
      )}
      {aba === 'master' && aguaDemoMode && (
        <MasterPlataforma
          tenants={masterTenants}
          demo={aguaDemoMode}
          onSalvar={async (tenant, depois) => {
            const salvo = await executar(() => salvarTenantMaster(tenant), `Loja ${tenant.nome} salva pelo Master.`);
            if (salvo && depois) depois(salvo);
          }}
          onAplicar={async (tenant) => {
            await executar(() => aplicarTenantMaster(tenant), `Cara do cliente aplicada: ${tenant.nome}. Veja o menu e as abas.`);
            setAba('dashboard');
          }}
        />
      )}
    </main>
  );
}
