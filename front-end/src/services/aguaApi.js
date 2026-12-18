import api from './api.jsx';

/**
 * Serviço da vertical Depósito de Água.
 * - Modo demonstração (VITE_DEMO_MODE=true): motor local em sessionStorage,
 *   dados fictícios rotulados, sem backend — para Wilquer verificar as telas.
 * - Fora da demo: API real /api/agua (auth + tenant do PDV genérico).
 */
export const aguaDemoMode = import.meta.env?.VITE_DEMO_MODE === 'true';
const CHAVE = 'pdv:agua-demo:v2';
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
let seq = 100;
const novoId = (p) => `${p}-${Date.now()}-${seq += 1}`;

function seed() {
  const hoje = new Date();
  const diasAtras = (d) => new Date(hoje.getTime() - d * 86400000).toISOString();
  return {
    config: {
      razaoSocial: 'Depósito Exemplo de Águas (demonstração)', cnpj: '', ie: '',
      logradouro: 'Rua das Fontes', numeroEndereco: '100', bairro: 'Centro',
      municipio: 'Lindóia', codigoMunicipio: '3527302', uf: 'SP', cep: '13950000',
      serieNFe: 1, proximoNumeroNFe: 1, ambienteFiscal: 'homologacao',
      tetoMeiAnual: 110000, precoPadrao: 13, custoEntregaPorGalao: 1,
      valorReposicaoVasilhame: 25, percentualProlabore: 50,
      reservaGiroAlvo: 2000, reservaGiroAtual: 500, dasMensal: 80, prazoFornecedorDias: 7,
      ramo: 'deposito_agua',
      modulos: { aguaVasilhame: true, fiscalNfe: true, fiado: true, entrega: true, comandas: false, mesas: false, delivery: false, cardapio: false, cozinha: false, producao: false, reservas: false, gestaoAvancada: false },
      branding: { name: 'Águas Exemplo (demonstração)', logoUrl: '', themeColor: '#14666b', tagline: 'Sair do caderninho' },
    },
    produtos: [
      { _id: 'prod-20', codigo: 'AG20', gtin: '', nome: 'Água mineral 20L retornável', ncm: '22011000', unidade: 'UN', preco: 13, custo: 7, estoqueCheios: 48, estoqueVazios: 22, estoqueMinimo: 15, cfopVenda: '5405', csosn: '500', perfilFiscalValidadoContador: false },
      { _id: 'prod-10', codigo: 'AG10', gtin: '', nome: 'Água mineral 10L', ncm: '22011000', unidade: 'UN', preco: 9, custo: 5.5, estoqueCheios: 12, estoqueVazios: 4, estoqueMinimo: 5, cfopVenda: '5102', csosn: '102', perfilFiscalValidadoContador: false },
    ],
    clientes: [
      { _id: 'cli-1', nome: 'Maria Silva (exemplo)', tipoPessoa: 'PF', documento: '', ie: '', telefone: '19999990001', endereco: 'Rua A, 10', bairro: 'Centro', saldoVasilhame: 2, ultimaEntregaEm: diasAtras(2) },
      { _id: 'cli-2', nome: 'Mercado Bom Preço (exemplo)', tipoPessoa: 'PJ', documento: '12345678000195', ie: '', telefone: '19999990002', endereco: 'Av. B, 200', bairro: 'Jardim', saldoVasilhame: 6, ultimaEntregaEm: diasAtras(1) },
      { _id: 'cli-3', nome: 'João Santos (exemplo)', tipoPessoa: 'PF', documento: '', ie: '', telefone: '19999990003', endereco: 'Rua C, 30', bairro: 'Vila Nova', saldoVasilhame: 1, ultimaEntregaEm: diasAtras(5) },
    ],
    vendas: [
      { _id: 'v-1', clienteId: 'cli-2', produtoId: 'prod-20', quantidade: 6, vaziosRecolhidos: 5, precoUnitario: 13, total: 78, formaPagamento: 'pix', entregueEm: diasAtras(1) },
      { _id: 'v-2', clienteId: 'cli-1', produtoId: 'prod-20', quantidade: 1, vaziosRecolhidos: 1, precoUnitario: 13, total: 13, formaPagamento: 'fiado', entregueEm: diasAtras(2) },
      { _id: 'v-3', clienteId: 'cli-3', produtoId: 'prod-20', quantidade: 2, vaziosRecolhidos: 1, precoUnitario: 13, total: 26, formaPagamento: 'dinheiro', entregueEm: hoje.toISOString() },
    ],
    fiados: [
      { _id: 'f-1', clienteId: 'cli-1', vendaId: 'v-2', valor: 13, valorPago: 0, vencimento: diasAtras(-13), status: 'aberto', baixas: [] },
    ],
    fiscal: [
      { _id: 'doc-1', tipo: 'nfe55', competencia: null, clienteId: 'cli-2', vendaIds: ['v-1'], quantidadeVendas: 1, valorTotal: 78, status: 'pendente', serie: 1, numero: null, numeroSimulado: null, chaveAcesso: '', protocolo: '', xml: '', mensagem: '', tentativas: 0, ambiente: 'homologacao', createdAt: diasAtras(1) },
      { _id: 'doc-2', tipo: 'consolidado_mensal_pf', competencia: `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`, clienteId: null, vendaIds: ['v-2', 'v-3'], quantidadeVendas: 2, valorTotal: 39, status: 'pendente', serie: 1, numero: null, numeroSimulado: null, chaveAcesso: '', protocolo: '', xml: '', mensagem: '', tentativas: 0, ambiente: 'homologacao', createdAt: diasAtras(2) },
    ],
    custosFixos: [
      { _id: 'cf-1', nome: 'Aluguel do depósito', valorMensal: 800 },
      { _id: 'cf-2', nome: 'Internet e telefone', valorMensal: 120 },
      { _id: 'cf-3', nome: 'Seguro e manutenção do veículo', valorMensal: 240 },
    ],
    movimentos: [
      { _id: 'm-compra-mes', produtoId: 'prod-20', tipo: 'entrada_compra', cheiosDelta: 520, vaziosDelta: 0, motivo: 'NF-e de compra do fornecedor (demonstração)', createdAt: diasAtras(3) },
    ],
  };
}

// Mês fictício de depósito pequeno: ~20 galões/dia a R$ 13, para a leitura
// "entrou / custo / imposto-reserva / pode tirar" fechar positiva na demo.
function completarMesDemo(estado) {
  const hoje = new Date();
  for (let i = 0; i < 26; i += 1) {
    const dia = new Date(hoje.getFullYear(), hoje.getMonth(), Math.min(hoje.getDate(), i + 1), 10);
    estado.vendas.push({
      _id: `v-mes-${i}`, clienteId: i % 3 === 0 ? 'cli-2' : 'cli-1', produtoId: 'prod-20',
      quantidade: 20, vaziosRecolhidos: 19, precoUnitario: 13, total: 260,
      formaPagamento: i % 4 === 0 ? 'dinheiro' : 'pix', entregueEm: dia.toISOString(),
    });
  }
  return estado;
}

function lerEstado() {
  try {
    const bruto = sessionStorage.getItem(CHAVE);
    if (bruto) return JSON.parse(bruto);
  } catch { /* sessão nova */ }
  const estado = completarMesDemo(seed());
  sessionStorage.setItem(CHAVE, JSON.stringify(estado));
  return estado;
}
function salvarEstado(estado) { sessionStorage.setItem(CHAVE, JSON.stringify(estado)); }

function nomeCliente(estado, id) { return estado.clientes.find((c) => c._id === id); }
function nomeProduto(estado, id) { return estado.produtos.find((p) => p._id === id); }

function montarDashboard(estado) {
  const agora = new Date();
  const mesmoMes = (iso) => { const d = new Date(iso); return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear(); };
  const mesmoDia = (iso) => new Date(iso).toDateString() === agora.toDateString();
  const vendasMes = estado.vendas.filter((v) => mesmoMes(v.entregueEm));
  const vendasDia = estado.vendas.filter((v) => mesmoDia(v.entregueEm));
  const totalAno = round2(estado.vendas.filter((v) => new Date(v.entregueEm).getFullYear() === agora.getFullYear()).reduce((s, v) => s + v.total, 0));
  const fiadosAbertos = estado.fiados.filter((f) => f.status !== 'pago');
  const alertas = [];
  estado.produtos.filter((p) => p.estoqueCheios <= p.estoqueMinimo)
    .forEach((p) => alertas.push(`Estoque baixo: ${p.nome} com ${p.estoqueCheios} cheios (mínimo ${p.estoqueMinimo}).`));
  const vencidos = fiadosAbertos.filter((f) => new Date(f.vencimento) < agora);
  if (vencidos.length) alertas.push(`${vencidos.length} fiado(s) vencido(s).`);
  const percentual = estado.config.tetoMeiAnual ? round2((totalAno / estado.config.tetoMeiAnual) * 100) : 0;
  if (percentual >= 80) alertas.push(`Faturamento do ano em ${percentual}% do teto do MEI.`);
  const competencia = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const consolidado = estado.fiscal.find((d) => d.tipo === 'consolidado_mensal_pf' && d.competencia === competencia);
  const pjMes = estado.fiscal.filter((d) => d.tipo === 'nfe55' && mesmoMes(d.createdAt));
  return {
    vendasDiaValor: round2(vendasDia.reduce((s, v) => s + v.total, 0)),
    vendasMesValor: round2(vendasMes.reduce((s, v) => s + v.total, 0)),
    galoesMes: vendasMes.reduce((s, v) => s + v.quantidade, 0),
    galoesDia: vendasDia.reduce((s, v) => s + v.quantidade, 0),
    estoqueCheios: estado.produtos.reduce((s, p) => s + p.estoqueCheios, 0),
    estoqueVazios: estado.produtos.reduce((s, p) => s + p.estoqueVazios, 0),
    vasilhameNaRua: estado.clientes.reduce((s, c) => s + c.saldoVasilhame, 0),
    fiadoAberto: round2(fiadosAbertos.reduce((s, f) => s + (f.valor - f.valorPago), 0)),
    tetoMei: { anual: estado.config.tetoMeiAnual, faturadoAno: totalAno, percentual },
    fechamentoMes: {
      pfConsolidado: consolidado ? { valor: consolidado.valorTotal, vendas: consolidado.quantidadeVendas, status: consolidado.status } : { valor: 0, vendas: 0, status: 'sem_vendas' },
      pjNotas: pjMes.length,
      pjValor: round2(pjMes.reduce((s, d) => s + d.valorTotal, 0)),
    },
    fiscalPendentes: estado.fiscal.filter((d) => ['pendente', 'contingencia', 'rejeitada'].includes(d.status)).length,
    alertas,
  };
}

function montarFinanceiro(estado) {
  const produto = estado.produtos[0] || { preco: estado.config.precoPadrao, custo: 0 };
  const custosFixosMes = round2(estado.custosFixos.reduce((s, c) => s + c.valorMensal, 0));
  const agora = new Date();
  const vendasMes = estado.vendas.filter((v) => {
    const d = new Date(v.entregueEm);
    return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
  });
  const recebimentosMes = round2(vendasMes.filter((v) => v.formaPagamento !== 'fiado').reduce((s, v) => s + v.total, 0));
  const comprasMes = round2(estado.movimentos.filter((m) => m.tipo === 'entrada_compra').reduce((s, m) => s + m.cheiosDelta * (produto.custo || 0), 0));
  const galoesMes = vendasMes.reduce((s, v) => s + v.quantidade, 0);
  const custoVariavel = round2((produto.custo || 0) + estado.config.custoEntregaPorGalao);
  const margem = round2(produto.preco - custoVariavel);
  const caixaLivre = round2(recebimentosMes - comprasMes - custosFixosMes - estado.config.dasMensal);
  const faltaReserva = Math.max(0, estado.config.reservaGiroAlvo - estado.config.reservaGiroAtual);
  const fiadoAberto = round2(estado.fiados.filter((f) => f.status !== 'pago').reduce((s, f) => s + (f.valor - f.valorPago), 0));
  const vasilhamesNaRua = estado.clientes.reduce((s, c) => s + c.saldoVasilhame, 0);
  const vendasDiaValor = round2(vendasMes.reduce((s, v) => s + v.total, 0) / Math.max(1, agora.getDate()));
  const capitalGiro = Math.max(0, round2(
    estado.produtos.reduce((s, p) => s + p.estoqueCheios, 0) * (produto.custo || 0)
    + fiadoAberto + vasilhamesNaRua * estado.config.valorReposicaoVasilhame
    - estado.config.prazoFornecedorDias * vendasDiaValor,
  ));
  const prolabore = round2(Math.max(0, caixaLivre - faltaReserva) * (estado.config.percentualProlabore / 100));
  // Fonte única da "conta do mês" (Início e Dinheiro do mês leem daqui):
  // "sobraDoMes" é o resíduo da conta; "precisaFicarNoCaixa" é só o giro
  // que deve permanecer — nomes distintos para conceitos distintos.
  const contaDoMes = {
    entrou: round2(vendasMes.reduce((s, v) => s + v.total, 0)),
    custos: round2(comprasMes + custosFixosMes),
    impostoReserva: round2(estado.config.dasMensal + faltaReserva),
    podeTirar: prolabore,
    precisaFicarNoCaixa: capitalGiro,
  };
  contaDoMes.sobraDoMes = Math.max(0, round2(
    contaDoMes.entrou - contaDoMes.custos - contaDoMes.impostoReserva - contaDoMes.podeTirar,
  ));
  return {
    contaDoMes,
    custosFixosMes, recebimentosMes, comprasMes, galoesMes,
    custoVariavelPorGalao: custoVariavel,
    margemContribuicaoPorGalao: margem,
    margemPercentual: produto.preco ? round2((margem / produto.preco) * 100) : 0,
    pontoEquilibrioGaloes: margem > 0 ? Math.ceil(custosFixosMes / margem) : null,
    caixaLivreMes: caixaLivre,
    faltaReservaGiro: faltaReserva,
    prolaboreMaximoSeguro: prolabore,
    capitalGiroNecessario: capitalGiro,
    resultadoOperacionalMes: round2(margem * galoesMes - custosFixosMes - estado.config.dasMensal),
  };
}

const diagnosticoDemo = {
  certificadoConfigurado: false,
  assinadorConfigurado: false,
  modo: 'simulacao_local_homologacao_pendente',
  pendencias: [
    'Certificado A1 do CNPJ em cofre do servidor (env AGUA_A1_*)',
    'Biblioteca de assinatura XMLDSig auditada/aprovada',
    'IE ativa no Cadesp e credenciamento voluntário MEI na SEFAZ-SP (conta do cliente)',
  ],
  // Sem repetir pendencias (A1, IE, credenciamento já estão lá).
  preRequisitos: [
    'Nota Fiscal Fácil é apenas fallback manual, sem API',
  ],
};

function dadosDemo(estado) {
  return {
    dashboard: montarDashboard(estado),
    produtos: estado.produtos,
    clientes: estado.clientes,
    vendas: estado.vendas.map((v) => ({
      ...v,
      clienteNome: nomeCliente(estado, v.clienteId)?.nome || '',
      produtoNome: nomeProduto(estado, v.produtoId)?.nome || '',
    })).sort((a, b) => new Date(b.entregueEm) - new Date(a.entregueEm)),
    fiados: estado.fiados.map((f) => ({ ...f, clienteNome: nomeCliente(estado, f.clienteId)?.nome || '', telefone: nomeCliente(estado, f.clienteId)?.telefone || '' })),
    fiscal: estado.fiscal.map((d) => ({ ...d, clienteNome: d.clienteId ? nomeCliente(estado, d.clienteId)?.nome || '' : 'Consumidor final (PF)' })),
    custosFixos: estado.custosFixos,
    financeiro: montarFinanceiro(estado),
    config: estado.config,
    diagnostico: { ...diagnosticoDemo, ambiente: estado.config.ambienteFiscal, serie: estado.config.serieNFe, proximoNumero: estado.config.proximoNumeroNFe },
    movimentos: estado.movimentos,
  };
}

// Parser mínimo de XML de compra para a demonstração (mesma regra do backend).
function parseXmlCompraDemo(xml) {
  if (/<!DOCTYPE/i.test(xml)) throw new Error('XML inválido: DOCTYPE não é aceito.');
  const tag = (bloco, nome) => {
    const m = bloco.match(new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`));
    return m ? m[1].trim() : '';
  };
  const dets = [...xml.matchAll(/<det\b[^>]*>([\s\S]*?)<\/det>/g)].map((m) => m[1]);
  if (!dets.length) throw new Error('XML sem itens de nota fiscal de compra.');
  const emit = tag(xml, 'emit');
  const ide = tag(xml, 'ide');
  return {
    numero: tag(ide, 'nNF'),
    emitenteNome: tag(emit, 'xNome'),
    chaveAcesso: (xml.match(/Id="NFe(\d{44})"/) || [])[1] || '',
    valorTotal: Number(tag(tag(xml, 'ICMSTot'), 'vNF')) || 0,
    itens: dets.map((det) => {
      const prod = tag(det, 'prod');
      const cfopCompra = tag(prod, 'CFOP');
      const cst = tag(det, 'CST');
      const csosn = tag(det, 'CSOSN');
      const comSt = cfopCompra.endsWith('405') || cst === '60' || csosn === '500';
      return {
        codigoFornecedor: tag(prod, 'cProd'), gtin: tag(prod, 'cEAN'), nome: tag(prod, 'xProd'),
        ncm: tag(prod, 'NCM'), unidade: tag(prod, 'uCom') || 'UN',
        quantidade: Math.round(Number(tag(prod, 'qCom')) || 0),
        custoUnitario: round2(Number(tag(prod, 'vUnCom')) || 0),
        cfopVendaSugerido: comSt ? '5405' : '5102', csosnSugerido: comSt ? '500' : '102',
      };
    }),
  };
}

export async function carregarAgua() {
  if (aguaDemoMode) return dadosDemo(lerEstado());
  const [dashboard, produtos, clientes, vendas, fiados, fiscal, custosFixos, financeiro, config, diagnostico, movimentos] = await Promise.all([
    api.get('/agua/dashboard'), api.get('/agua/produtos'), api.get('/agua/clientes'),
    api.get('/agua/vendas'), api.get('/agua/fiado'), api.get('/agua/fiscal/fila'),
    api.get('/agua/financeiro/custos-fixos'), api.get('/agua/financeiro/resumo'),
    api.get('/agua/config'), api.get('/agua/fiscal/diagnostico'), api.get('/agua/estoque/movimentos'),
  ]);
  return {
    dashboard: dashboard.data, produtos: produtos.data, clientes: clientes.data,
    vendas: vendas.data.map((v) => ({ ...v, clienteNome: v.clienteId?.nome || '', produtoNome: v.produtoId?.nome || '' })),
    fiados: fiados.data.map((f) => ({ ...f, clienteNome: f.clienteId?.nome || '', telefone: f.clienteId?.telefone || '' })),
    fiscal: fiscal.data.map((d) => ({ ...d, clienteNome: d.clienteId?.nome || 'Consumidor final (PF)' })),
    custosFixos: custosFixos.data, financeiro: financeiro.data, config: config.data,
    diagnostico: diagnostico.data, movimentos: movimentos.data,
  };
}

export async function registrarVendaAgua(dados) {
  if (!aguaDemoMode) return (await api.post('/agua/vendas', dados)).data;
  const estado = lerEstado();
  const cliente = nomeCliente(estado, dados.clienteId);
  const produto = nomeProduto(estado, dados.produtoId);
  if (!cliente || !produto) throw new Error('Cliente e produto são obrigatórios.');
  const quantidade = Number(dados.quantidade);
  const vazios = Number(dados.vaziosRecolhidos || 0);
  if (quantidade > produto.estoqueCheios) throw new Error('Estoque de galões cheios insuficiente para esta venda.');
  produto.estoqueCheios -= quantidade;
  produto.estoqueVazios += vazios;
  cliente.saldoVasilhame = Math.max(0, cliente.saldoVasilhame + quantidade - vazios);
  cliente.ultimaEntregaEm = new Date().toISOString();
  const preco = Number(dados.precoUnitario) > 0 ? Number(dados.precoUnitario) : produto.preco;
  const venda = {
    _id: novoId('v'), clienteId: cliente._id, produtoId: produto._id, quantidade,
    vaziosRecolhidos: vazios, precoUnitario: preco, total: round2(preco * quantidade),
    formaPagamento: dados.formaPagamento, entregueEm: new Date().toISOString(),
  };
  estado.vendas.push(venda);
  estado.movimentos.push({ _id: novoId('m'), produtoId: produto._id, tipo: 'venda', cheiosDelta: -quantidade, vaziosDelta: vazios, motivo: `Venda para ${cliente.nome}`, createdAt: venda.entregueEm });
  if (dados.formaPagamento === 'fiado') {
    estado.fiados.push({
      _id: novoId('f'), clienteId: cliente._id, vendaId: venda._id, valor: venda.total, valorPago: 0,
      vencimento: new Date(Date.now() + 15 * 86400000).toISOString(), status: 'aberto', baixas: [],
    });
  }
  if (cliente.tipoPessoa === 'PJ') {
    estado.fiscal.push({
      _id: novoId('doc'), tipo: 'nfe55', competencia: null, clienteId: cliente._id, vendaIds: [venda._id],
      quantidadeVendas: 1, valorTotal: venda.total, status: 'pendente', serie: estado.config.serieNFe,
      numero: null, numeroSimulado: null, chaveAcesso: '', protocolo: '', xml: '', mensagem: '', tentativas: 0,
      ambiente: estado.config.ambienteFiscal, createdAt: venda.entregueEm,
    });
  } else {
    const agora = new Date();
    const competencia = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
    let doc = estado.fiscal.find((d) => d.tipo === 'consolidado_mensal_pf' && d.competencia === competencia && d.status === 'pendente');
    if (!doc) {
      doc = {
        _id: novoId('doc'), tipo: 'consolidado_mensal_pf', competencia, clienteId: null, vendaIds: [],
        quantidadeVendas: 0, valorTotal: 0, status: 'pendente', serie: estado.config.serieNFe,
        numero: null, numeroSimulado: null, chaveAcesso: '', protocolo: '', xml: '', mensagem: '', tentativas: 0,
        ambiente: estado.config.ambienteFiscal, createdAt: venda.entregueEm,
      };
      estado.fiscal.push(doc);
    }
    doc.vendaIds.push(venda._id);
    doc.quantidadeVendas += 1;
    doc.valorTotal = round2(doc.valorTotal + venda.total);
  }
  salvarEstado(estado);
  return { venda };
}

export async function salvarProdutoAgua(dados) {
  if (!aguaDemoMode) return (await api.post('/agua/produtos', dados)).data;
  const estado = lerEstado();
  const produto = {
    _id: novoId('prod'), codigo: '', gtin: '', unidade: 'UN', estoqueVazios: 0,
    perfilFiscalValidadoContador: false, ...dados,
    preco: Number(dados.preco) || 0, custo: Number(dados.custo) || 0,
    estoqueCheios: Number(dados.estoqueCheios) || 0, estoqueMinimo: Number(dados.estoqueMinimo) || 10,
  };
  estado.produtos.push(produto);
  salvarEstado(estado);
  return produto;
}

export async function importarXmlCompraAgua(xml) {
  if (!aguaDemoMode) return (await api.post('/agua/produtos/importar-xml', { xml })).data;
  const estado = lerEstado();
  const nota = parseXmlCompraDemo(xml);
  const resultados = [];
  nota.itens.forEach((item) => {
    let produto = estado.produtos.find((p) => (item.gtin && item.gtin !== 'SEM GTIN' && p.gtin === item.gtin) || p.nome === item.nome);
    if (!produto) {
      produto = {
        _id: novoId('prod'), codigo: item.codigoFornecedor, gtin: item.gtin === 'SEM GTIN' ? '' : item.gtin,
        nome: item.nome, ncm: item.ncm, unidade: item.unidade, preco: estado.config.precoPadrao,
        custo: item.custoUnitario, estoqueCheios: item.quantidade, estoqueVazios: 0, estoqueMinimo: 10,
        cfopVenda: item.cfopVendaSugerido, csosn: item.csosnSugerido, perfilFiscalValidadoContador: false,
      };
      estado.produtos.push(produto);
      resultados.push({ produto: produto.nome, acao: 'cadastrado', entrada: item.quantidade });
    } else {
      produto.estoqueCheios += item.quantidade;
      produto.custo = item.custoUnitario;
      if (!produto.perfilFiscalValidadoContador) {
        produto.cfopVenda = item.cfopVendaSugerido;
        produto.csosn = item.csosnSugerido;
      }
      resultados.push({ produto: produto.nome, acao: 'entrada_estoque_custo_atualizado', entrada: item.quantidade });
    }
    estado.movimentos.push({
      _id: novoId('m'), produtoId: produto._id, tipo: 'entrada_compra', cheiosDelta: item.quantidade,
      vaziosDelta: 0, motivo: `NF-e de compra ${nota.numero} de ${nota.emitenteNome}`, createdAt: new Date().toISOString(),
    });
  });
  salvarEstado(estado);
  return { nota: { numero: nota.numero, emitente: nota.emitenteNome, valorTotal: nota.valorTotal }, resultados };
}

export async function salvarClienteAgua(dados) {
  if (!aguaDemoMode) return (await api.post('/agua/clientes', dados)).data;
  const estado = lerEstado();
  const cliente = { _id: novoId('cli'), saldoVasilhame: 0, ultimaEntregaEm: null, ...dados };
  estado.clientes.push(cliente);
  salvarEstado(estado);
  return cliente;
}

export async function ajustarEstoqueAgua(dados) {
  if (!aguaDemoMode) return (await api.post('/agua/estoque/ajuste', dados)).data;
  const estado = lerEstado();
  const produto = nomeProduto(estado, dados.produtoId);
  if (!produto) throw new Error('Produto não encontrado.');
  if (!dados.motivo?.trim()) throw new Error('Motivo do ajuste é obrigatório.');
  produto.estoqueCheios = Math.max(0, produto.estoqueCheios + Number(dados.cheiosDelta || 0));
  produto.estoqueVazios = Math.max(0, produto.estoqueVazios + Number(dados.vaziosDelta || 0));
  estado.movimentos.push({
    _id: novoId('m'), produtoId: produto._id, tipo: 'ajuste',
    cheiosDelta: Number(dados.cheiosDelta || 0), vaziosDelta: Number(dados.vaziosDelta || 0),
    motivo: dados.motivo, createdAt: new Date().toISOString(),
  });
  salvarEstado(estado);
  return produto;
}

export async function baixarFiadoAgua(id, valor, formaPagamento = 'pix') {
  if (!aguaDemoMode) return (await api.post(`/agua/fiado/${id}/baixa`, { valor, formaPagamento })).data;
  const estado = lerEstado();
  const fiado = estado.fiados.find((f) => f._id === id);
  if (!fiado) throw new Error('Fiado não encontrado.');
  fiado.valorPago = round2(Math.min(fiado.valor, fiado.valorPago + Number(valor)));
  fiado.status = fiado.valorPago >= fiado.valor ? 'pago' : 'parcial';
  fiado.baixas.push({ valor: Number(valor), formaPagamento, em: new Date().toISOString() });
  salvarEstado(estado);
  return fiado;
}

export function textoLembreteFiado(fiado) {
  const aberto = round2(fiado.valor - fiado.valorPago);
  return `Olá, ${fiado.clienteNome}! Passando para lembrar do valor em aberto de R$ ${aberto.toFixed(2).replace('.', ',')} do galão de água, vencimento em ${new Date(fiado.vencimento).toLocaleDateString('pt-BR')}. Pode pagar no Pix ou na próxima entrega. Obrigado!`;
}

function xmlSimuladoDemo(estado, doc) {
  const numero = doc.numeroSimulado || 1;
  const cliente = doc.clienteId ? nomeCliente(estado, doc.clienteId) : null;
  const itens = doc.vendaIds.map((vid) => estado.vendas.find((v) => v._id === vid)).filter(Boolean)
    .map((v, i) => {
      const p = nomeProduto(estado, v.produtoId);
      return `<det nItem="${i + 1}"><prod><cProd>${p?.codigo || 'AG'}</cProd><xProd>${p?.nome || 'Agua mineral'}</xProd><NCM>${p?.ncm || '22011000'}</NCM><CFOP>${p?.cfopVenda || '5102'}</CFOP><qCom>${v.quantidade}</qCom><vUnCom>${v.precoUnitario.toFixed(2)}</vUnCom><vProd>${v.total.toFixed(2)}</vProd></prod><imposto><ICMS><ICMSSN${p?.csosn || '102'}><orig>0</orig><CSOSN>${p?.csosn || '102'}</CSOSN></ICMSSN${p?.csosn || '102'}></ICMS></imposto></det>`;
    }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- SIMULACAO LOCAL - sem valor fiscal, nenhuma autorizacao da SEFAZ -->\n<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe versao="4.00"><ide><cUF>35</cUF><mod>55</mod><serie>${doc.serie}</serie><nNF>${numero}</nNF><tpAmb>2</tpAmb></ide><emit><xNome>${estado.config.razaoSocial}</xNome><CRT>4</CRT></emit><dest><xNome>${cliente?.nome || 'Consumidor final - consolidado mensal'}</xNome></dest>${itens}<total><ICMSTot><vNF>${doc.valorTotal.toFixed(2)}</vNF></ICMSTot></total></infNFe></NFe>`;
}

export async function processarLoteFiscalAgua() {
  if (!aguaDemoMode) return (await api.post('/agua/fiscal/processar-lote')).data;
  const estado = lerEstado();
  const pendentes = estado.fiscal.filter((d) => ['pendente', 'contingencia', 'rejeitada'].includes(d.status));
  let proximoSimulado = Math.max(0, ...estado.fiscal.map((d) => d.numeroSimulado || 0)) + 1;
  pendentes.forEach((doc) => {
    doc.tentativas += 1;
    if (!doc.numeroSimulado) { doc.numeroSimulado = proximoSimulado; proximoSimulado += 1; }
    doc.xml = xmlSimuladoDemo(estado, doc);
    doc.mensagem = 'Simulação local/homologação pendente: XML montado e guardado. Nenhuma autorização da SEFAZ foi simulada.';
  });
  salvarEstado(estado);
  return { processados: pendentes.length };
}

export async function cancelarFiscalAgua(id, justificativa) {
  if (!aguaDemoMode) return (await api.post(`/agua/fiscal/${id}/cancelar`, { justificativa })).data;
  const estado = lerEstado();
  const doc = estado.fiscal.find((d) => d._id === id);
  if (!doc) throw new Error('Documento fiscal não encontrado.');
  if (doc.status === 'autorizada') throw new Error('Cancelamento de nota autorizada exige certificado e evento na SEFAZ.');
  doc.status = 'cancelada';
  doc.mensagem = 'Cancelado localmente antes de autorização na SEFAZ.';
  salvarEstado(estado);
  return doc;
}

export async function salvarCustoFixoAgua(dados) {
  if (!aguaDemoMode) return (await api.post('/agua/financeiro/custos-fixos', dados)).data;
  const estado = lerEstado();
  const custo = { _id: novoId('cf'), nome: dados.nome, valorMensal: Number(dados.valorMensal) || 0 };
  estado.custosFixos.push(custo);
  salvarEstado(estado);
  return custo;
}

export async function removerCustoFixoAgua(id) {
  if (!aguaDemoMode) return (await api.delete(`/agua/financeiro/custos-fixos/${id}`)).data;
  const estado = lerEstado();
  estado.custosFixos = estado.custosFixos.filter((c) => c._id !== id);
  salvarEstado(estado);
  return { ok: true };
}

export function simularPrecoAgua({ custoCompra = 0, custoEntregaPorGalao = 0, margemDesejadaPercentual = 30 }) {
  const custo = Number(custoCompra) + Number(custoEntregaPorGalao);
  const margem = Math.min(90, Math.max(0, Number(margemDesejadaPercentual))) / 100;
  const precoSugerido = round2(custo / (1 - margem));
  return { custoPorGalao: round2(custo), precoSugerido, lucroPorGalao: round2(precoSugerido - custo) };
}

export async function salvarConfigAgua(dados) {
  if (!aguaDemoMode) return (await api.patch('/agua/config', dados)).data;
  const estado = lerEstado();
  estado.config = { ...estado.config, ...dados };
  salvarEstado(estado);
  return estado.config;
}

// ---------- Sair do caderninho (importação inicial assistida) ----------
function numeroBrDemo(valor) {
  const n = Number(String(valor ?? '').trim().replace(/R\$/g, '').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}
export function parseCaderninhoDemo({ clientesTexto = '', fiadoTexto = '', estoqueTexto = '', custosTexto = '' } = {}) {
  const erros = [];
  const linhas = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const clientes = []; const fiados = []; const produtos = []; const custosFixos = [];
  linhas(clientesTexto).forEach((linha, i) => {
    const [nome, telefone = '', bairro = '', tipo = 'PF'] = linha.split(';').map((c) => c.trim());
    if (!nome) { erros.push(`Clientes, linha ${i + 1}: nome vazio.`); return; }
    clientes.push({ nome, telefone, bairro, tipoPessoa: tipo.toUpperCase() === 'PJ' ? 'PJ' : 'PF' });
  });
  linhas(fiadoTexto).forEach((linha, i) => {
    const [clienteNome, valorTexto, vencimento = ''] = linha.split(';').map((c) => c.trim());
    const valor = numeroBrDemo(valorTexto);
    if (!clienteNome || !(valor > 0)) { erros.push(`Fiado, linha ${i + 1}: informe cliente e valor maior que zero.`); return; }
    fiados.push({ clienteNome, valor: round2(valor), vencimento });
  });
  linhas(estoqueTexto).forEach((linha, i) => {
    const [nome, precoTexto, custoTexto, qtdTexto] = linha.split(';').map((c) => c.trim());
    const preco = numeroBrDemo(precoTexto); const custo = numeroBrDemo(custoTexto); const quantidade = Number(qtdTexto);
    if (!nome || !(preco >= 0) || !(quantidade >= 0)) { erros.push(`Estoque, linha ${i + 1}: informe produto, preço e quantidade.`); return; }
    produtos.push({ nome, preco: round2(preco), custo: round2(custo || 0), estoqueCheios: Math.round(quantidade) });
  });
  linhas(custosTexto).forEach((linha, i) => {
    const [nome, valorTexto] = linha.split(';').map((c) => c.trim());
    const valor = numeroBrDemo(valorTexto);
    if (!nome || !(valor >= 0)) { erros.push(`Custos fixos, linha ${i + 1}: informe nome e valor.`); return; }
    custosFixos.push({ nome, valorMensal: round2(valor) });
  });
  return { clientes, fiados, produtos, custosFixos, erros,
    totais: { clientes: clientes.length, fiados: fiados.length, produtos: produtos.length, custosFixos: custosFixos.length } };
}

export async function conferirCaderninhoAgua(payload) {
  if (!aguaDemoMode) return (await api.post('/agua/importacao/conferir', payload)).data;
  return parseCaderninhoDemo(payload);
}

export async function confirmarCaderninhoAgua(payload) {
  if (!aguaDemoMode) return (await api.post('/agua/importacao/confirmar', payload)).data;
  const previa = parseCaderninhoDemo(payload);
  if (previa.erros.length) throw new Error(`Corrija os erros de conferência antes de gravar: ${previa.erros.join(' ')}`);
  const estado = lerEstado();
  const porNome = new Map();
  previa.clientes.forEach((c) => {
    let cliente = estado.clientes.find((x) => x.nome === c.nome);
    if (!cliente) {
      cliente = { _id: novoId('cli'), documento: '', ie: '', endereco: '', saldoVasilhame: 0, ultimaEntregaEm: null, ...c };
      estado.clientes.push(cliente);
    }
    porNome.set(c.nome.toLowerCase(), cliente);
  });
  previa.fiados.forEach((f) => {
    let cliente = porNome.get(f.clienteNome.toLowerCase()) || estado.clientes.find((x) => x.nome === f.clienteNome);
    if (!cliente) {
      cliente = { _id: novoId('cli'), nome: f.clienteNome, tipoPessoa: 'PF', documento: '', ie: '', telefone: '', endereco: '', bairro: '', saldoVasilhame: 0, ultimaEntregaEm: null };
      estado.clientes.push(cliente);
    }
    estado.fiados.push({
      _id: novoId('f'), clienteId: cliente._id, vendaId: null, valor: f.valor, valorPago: 0,
      vencimento: f.vencimento ? new Date(f.vencimento).toISOString() : new Date(Date.now() + 15 * 86400000).toISOString(),
      status: 'aberto', baixas: [],
    });
  });
  previa.produtos.forEach((p) => {
    const existente = estado.produtos.find((x) => x.nome === p.nome);
    if (existente) { existente.preco = p.preco; existente.custo = p.custo; existente.estoqueCheios = p.estoqueCheios; }
    else estado.produtos.push({
      _id: novoId('prod'), codigo: '', gtin: '', ncm: '22011000', unidade: 'UN', estoqueVazios: 0,
      estoqueMinimo: 10, cfopVenda: '5102', csosn: '102', perfilFiscalValidadoContador: false, ...p,
    });
  });
  previa.custosFixos.forEach((c) => estado.custosFixos.push({ _id: novoId('cf'), ...c }));
  salvarEstado(estado);
  return previa.totais;
}
