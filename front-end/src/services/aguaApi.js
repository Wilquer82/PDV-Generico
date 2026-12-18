import api from './api.jsx';
import { gerarEstadoDemo, montarDashboardDemo, montarFinanceiroDemo } from './aguaDemoSeed.js';
import { resolverDependencias } from '../config/modulosComercio.js';

/**
 * Serviço da vertical Depósito de Água.
 * - Modo demonstração (VITE_DEMO_MODE=true): motor local em sessionStorage,
 *   dados fictícios rotulados, sem backend — para Wilquer verificar as telas.
 * - Fora da demo: API real /api/agua (auth + tenant do PDV genérico).
 */
export const aguaDemoMode = import.meta.env?.VITE_DEMO_MODE === 'true';
const CHAVE = 'pdv:agua-demo:v5';
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
let seq = 100;
const novoId = (p) => `${p}-${Date.now()}-${seq += 1}`;


function lerEstado() {
  try {
    const bruto = sessionStorage.getItem(CHAVE);
    if (bruto) return JSON.parse(bruto);
  } catch { /* sessão nova */ }
  const estado = gerarEstadoDemo();
  sessionStorage.setItem(CHAVE, JSON.stringify(estado));
  return estado;
}
function salvarEstado(estado) { sessionStorage.setItem(CHAVE, JSON.stringify(estado)); }

function nomeCliente(estado, id) { return estado.clientes.find((c) => c._id === id); }
function nomeProduto(estado, id) { return estado.produtos.find((p) => p._id === id); }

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
    dashboard: montarDashboardDemo(estado),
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
    equipamentos: estado.equipamentos || [],
    masterTenants: estado.masterTenants || [],
    financeiro: montarFinanceiroDemo(estado),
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
  if (quantidade > produto.estoqueCheios) throw new Error(estado.config.modulos?.aguaVasilhame ? 'Estoque de galões cheios insuficiente para esta venda.' : 'Estoque insuficiente para esta venda.');
  produto.estoqueCheios -= quantidade;
  produto.estoqueVazios += vazios;
  if (estado.config.modulos?.aguaVasilhame) cliente.saldoVasilhame = Math.max(0, cliente.saldoVasilhame + quantidade - vazios);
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
  if (!estado.config.modulos?.fiscalNfe) {
    // Sem módulo fiscal, a venda não gera documento nenhum.
  } else if (cliente.tipoPessoa === 'PJ') {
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
  // Módulo quem monta é o Master; tenant só usa widget já liberado.
  if (dados?.modulos) throw new Error('Módulos são configurados pelo Master (Fox Tail).');
  if (!aguaDemoMode) return (await api.patch('/agua/config', dados)).data;
  const estado = lerEstado();
  if (dados?.widgetsAuxiliares && !estado.config.modulos?.auxiliaresCusto) {
    throw new Error('Módulo auxiliares de custo não contratado para esta loja.');
  }
  estado.config = { ...estado.config, ...dados };
  salvarEstado(estado);
  return estado.config;
}

// ---------- Acompanhamento de vendas (núcleo) ----------
export async function marcarVendaEntregueAgua(id) {
  if (!aguaDemoMode) return (await api.patch(`/agua/vendas/${id}/entregue`)).data;
  const estado = lerEstado();
  const venda = estado.vendas.find((v) => v._id === id);
  if (!venda) throw new Error('Venda não encontrada.');
  if (venda.statusEntrega === 'cancelada') throw new Error('Venda cancelada não pode ser entregue.');
  venda.statusEntrega = 'entregue';
  venda.entregueEm = new Date().toISOString();
  salvarEstado(estado);
  return venda;
}

export async function cancelarVendaAgua(id) {
  if (!aguaDemoMode) return (await api.post(`/agua/vendas/${id}/cancelar`)).data;
  const estado = lerEstado();
  const venda = estado.vendas.find((v) => v._id === id);
  if (!venda) throw new Error('Venda não encontrada.');
  if (venda.statusEntrega === 'cancelada') throw new Error('Venda já cancelada.');
  const fiado = estado.fiados.find((f) => f.vendaId === id);
  if (fiado && fiado.valorPago > 0) throw new Error('Fiado desta venda já tem baixa; acerte o fiado antes de cancelar.');
  const produto = nomeProduto(estado, venda.produtoId);
  const cliente = nomeCliente(estado, venda.clienteId);
  if (produto) {
    produto.estoqueCheios += venda.quantidade;
    produto.estoqueVazios = Math.max(0, produto.estoqueVazios - venda.vaziosRecolhidos);
  }
  if (cliente) cliente.saldoVasilhame = Math.max(0, cliente.saldoVasilhame - venda.quantidade + venda.vaziosRecolhidos);
  if (fiado) estado.fiados = estado.fiados.filter((f) => f._id !== fiado._id);
  estado.fiscal.forEach((doc) => {
    if (doc.status === 'pendente' && doc.vendaIds?.includes(id)) {
      doc.vendaIds = doc.vendaIds.filter((v) => v !== id);
      doc.quantidadeVendas = Math.max(0, doc.quantidadeVendas - 1);
      doc.valorTotal = round2(doc.valorTotal - venda.total);
      if (doc.tipo === 'nfe55' && doc.vendaIds.length === 0) doc.status = 'cancelada';
    }
  });
  venda.statusEntrega = 'cancelada';
  salvarEstado(estado);
  return venda;
}

// ---------- Auxiliar de energia ----------
export async function salvarEquipamentoAgua(dados) {
  if (!aguaDemoMode) {
    return dados._id
      ? (await api.patch(`/agua/financeiro/equipamentos/${dados._id}`, dados)).data
      : (await api.post('/agua/financeiro/equipamentos', dados)).data;
  }
  const estado = lerEstado();
  if (!estado.config.modulos?.auxiliaresCusto) throw new Error('Módulo auxiliares de custo não contratado para esta loja.');
  estado.equipamentos = estado.equipamentos || [];
  if (dados._id) {
    const atual = estado.equipamentos.find((e) => e._id === dados._id);
    if (atual) Object.assign(atual, dados);
  } else {
    estado.equipamentos.push({ _id: novoId('eq'), ativo: true, ...dados });
  }
  salvarEstado(estado);
  return estado.equipamentos;
}

export async function removerEquipamentoAgua(id) {
  if (!aguaDemoMode) return (await api.delete(`/agua/financeiro/equipamentos/${id}`)).data;
  const estado = lerEstado();
  estado.equipamentos = (estado.equipamentos || []).filter((e) => e._id !== id);
  salvarEstado(estado);
  return { ok: true };
}

// ---------- Master (demonstração nesta sessão; real via /agua-plataforma) ----------
export async function salvarTenantMaster(tenant) {
  if (!aguaDemoMode) {
    // Real: admin_plataforma provisiona/atualiza; senha master é a do login
    // da plataforma (variável de ambiente no servidor), nunca desta tela.
    if (tenant.id && !String(tenant.id).startsWith('tenant-')) {
      return (await api.patch(`/agua-plataforma/tenants/${tenant.id}/modulos`, {
        modulos: tenant.modulos, modelo: tenant.modelo,
        branding: { name: tenant.nome, themeColor: tenant.cor },
      })).data;
    }
    return (await api.post('/agua-plataforma/tenants', {
      nome: tenant.nome, slug: tenant.slug, telefone: tenant.telefone, endereco: tenant.endereco,
      modelo: tenant.modelo, modulos: tenant.modulos,
      branding: { name: tenant.nome, themeColor: tenant.cor },
      dono: { username: tenant.donoUsername, password: tenant.donoSenha },
    })).data;
  }
  const estado = lerEstado();
  estado.masterTenants = estado.masterTenants || [];
  const salvo = { ...tenant, id: tenant.id || novoId('tenant') };
  const indice = estado.masterTenants.findIndex((t) => t.id === salvo.id);
  if (indice >= 0) estado.masterTenants[indice] = salvo;
  else estado.masterTenants.push(salvo);
  salvarEstado(estado);
  return salvo;
}

/** Aplica a cara montada pelo Master na loja da demonstração. */
export async function aplicarTenantMaster(tenant) {
  if (!aguaDemoMode) throw new Error('Aplicar é salvar no Master; o cliente vê ao entrar na loja dele.');
  const anterior = lerEstado();
  // A cara aplicada troca também os dados fictícios pelo modelo do tenant:
  // espetaria não abre vendendo água mineral nem falando de vasilhame.
  const estado = gerarEstadoDemo(new Date(), tenant.modelo);
  estado.masterTenants = anterior.masterTenants || estado.masterTenants;
  estado.config = {
    ...estado.config,
    razaoSocial: tenant.nome,
    modelo: tenant.modelo,
    ramo: tenant.modelo,
    // Módulos explícitos (ligado/desligado), sem padrão escondido.
    modulos: resolverDependencias(tenant.modulos).modulos,
    branding: { ...estado.config.branding, name: tenant.nome, themeColor: tenant.cor || estado.config.branding.themeColor },
  };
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
