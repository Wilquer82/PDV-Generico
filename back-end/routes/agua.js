'use strict';
/**
 * API da vertical Depósito de Água — /api/agua
 * Reusa auth + tenant do PDV genérico. Fiscal via adaptador SEFAZ-SP
 * (utils/sefazSp); sem certificado/assinador, opera em simulação local
 * rotulada, sem fingir autorização.
 */
const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const {
  AguaProduto, AguaCliente, AguaVenda, AguaFiado,
  AguaFiscalDoc, AguaConfig, AguaCustoFixo, AguaMovimento, AguaEquipamento,
} = require('../models/Agua');
const { resumirEnergia } = require('../utils/custoEnergia');
const {
  aplicarVenda, parseXmlCompra, classificarFiscal, calcularFinanceiro,
  simularPreco, montarXmlNFe, round2, parseCaderninho,
} = require('../utils/aguaCore');
const { moduloAtivo, modulosAtivos, MODULOS } = require('../utils/tenantDb');
const Configuracoes = require('../models/Configuracoes');
const sefaz = require('../utils/sefazSp');

const router = express.Router();
// Dono da loja e equipe do tenant. Admin Fox Tail (admin_plataforma) NÃO
// acessa dados operacionais da loja: ele provisiona em /api/agua-plataforma.
router.use(auth, auth.allowRoles('admin', 'tenant_admin', 'operador', 'gerente'));

function exigirModulo(modulo, rotulo) {
  return (req, res, next) => {
    if (!moduloAtivo(req.tenant, modulo)) {
      return res.status(403).json({ msg: `Módulo ${rotulo} não contratado para esta loja. Fale com a Fox Tail.`, modulo });
    }
    return next();
  };
}

const idValido = (id) => mongoose.isValidObjectId(id);
router.use('/fiado', exigirModulo('fiado', 'fiado'));
router.use('/fiscal', exigirModulo('fiscalNfe', 'fiscal NF-e'));
router.use('/produtos/importar-xml', exigirModulo('comprasXml', 'compras por XML'));
router.use('/financeiro/equipamentos', exigirModulo('auxiliaresCusto', 'auxiliares de custo'));
const erro = (res, status, msg) => res.status(status).json({ msg });

async function obterConfig() {
  let config = await AguaConfig.findOne();
  if (!config) config = await AguaConfig.create({});
  return config;
}

function inicioDoMes(data = new Date()) { return new Date(data.getFullYear(), data.getMonth(), 1); }
function inicioDoDia(data = new Date()) { return new Date(data.getFullYear(), data.getMonth(), data.getDate()); }

// ---------- Dashboard ----------
router.get('/dashboard', async (req, res, next) => {
  try {
    const [config, produtos, vendasMes, vendasDia, fiados, clientes, fiscalPendentes] = await Promise.all([
      obterConfig(),
      AguaProduto.find({ ativo: true }).lean(),
      AguaVenda.find({ entregueEm: { $gte: inicioDoMes() } }).lean(),
      AguaVenda.find({ entregueEm: { $gte: inicioDoDia() } }).lean(),
      AguaFiado.find({ status: { $ne: 'pago' } }).lean(),
      AguaCliente.find({ ativo: true }).lean(),
      AguaFiscalDoc.countDocuments({ status: { $in: ['pendente', 'contingencia', 'rejeitada'] } }),
    ]);
    const vendasAno = await AguaVenda.find({ entregueEm: { $gte: new Date(new Date().getFullYear(), 0, 1) } }).select('total').lean();
    const totalAno = round2(vendasAno.reduce((s, v) => s + v.total, 0));
    const fiadoAberto = round2(fiados.reduce((s, f) => s + (f.valor - f.valorPago), 0));
    const fiadoVencido = fiados.filter((f) => f.vencimento < new Date());
    const cheios = produtos.reduce((s, p) => s + p.estoqueCheios, 0);
    const vazios = produtos.reduce((s, p) => s + p.estoqueVazios, 0);
    const vasilhameNaRua = clientes.reduce((s, c) => s + c.saldoVasilhame, 0);
    const alertas = [];
    const aguaLigada = moduloAtivo(req.tenant, 'aguaVasilhame');
    produtos.filter((p) => p.estoqueCheios <= p.estoqueMinimo)
      .forEach((p) => alertas.push(`Estoque baixo: ${p.nome} com ${p.estoqueCheios}${aguaLigada ? ' cheios' : ' em estoque'} (mínimo ${p.estoqueMinimo}).`));
    if (moduloAtivo(req.tenant, 'fiado') && fiadoVencido.length) alertas.push(`${fiadoVencido.length} fiado(s) vencido(s).`);
    const percentualTeto = config.tetoMeiAnual ? (totalAno / config.tetoMeiAnual) * 100 : 0;
    if (moduloAtivo(req.tenant, 'fiscalNfe') && percentualTeto >= 80) alertas.push(`Faturamento do ano em ${percentualTeto.toFixed(1)}% do teto do MEI.`);
    const competencia = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const consolidado = await AguaFiscalDoc.findOne({ tipo: 'consolidado_mensal_pf', competencia }).lean();
    const pjMes = await AguaFiscalDoc.find({ tipo: 'nfe55', createdAt: { $gte: inicioDoMes() } }).lean();
    res.json({
      vendasDiaValor: round2(vendasDia.reduce((s, v) => s + v.total, 0)),
      vendasMesValor: round2(vendasMes.reduce((s, v) => s + v.total, 0)),
      galoesMes: vendasMes.reduce((s, v) => s + v.quantidade, 0),
      galoesDia: vendasDia.reduce((s, v) => s + v.quantidade, 0),
      estoqueCheios: cheios,
      estoqueVazios: vazios,
      vasilhameNaRua,
      fiadoAberto,
      tetoMei: { anual: config.tetoMeiAnual, faturadoAno: totalAno, percentual: round2(percentualTeto) },
      fechamentoMes: {
        pfConsolidado: consolidado ? { valor: consolidado.valorTotal, vendas: consolidado.quantidadeVendas, status: consolidado.status } : { valor: 0, vendas: 0, status: 'sem_vendas' },
        pjNotas: pjMes.length,
        pjValor: round2(pjMes.reduce((s, d) => s + d.valorTotal, 0)),
      },
      fiscalPendentes,
      alertas,
    });
  } catch (e) { next(e); }
});

// ---------- Produtos ----------
router.get('/produtos', async (req, res, next) => {
  try { res.json(await AguaProduto.find({ ativo: true }).sort({ nome: 1 }).lean()); } catch (e) { next(e); }
});

router.post('/produtos', async (req, res, next) => {
  try {
    const { nome, preco, custo, estoqueCheios, estoqueVazios, ncm, cfopVenda, csosn, estoqueMinimo } = req.body || {};
    if (!nome?.trim()) return erro(res, 400, 'Nome do produto é obrigatório.');
    const produto = await AguaProduto.create({
      nome: nome.trim(), preco: Number(preco) || 0, custo: Number(custo) || 0,
      estoqueCheios: Number(estoqueCheios) || 0, estoqueVazios: Number(estoqueVazios) || 0,
      ncm: ncm || '22011000', cfopVenda: cfopVenda || '5102', csosn: csosn || '102',
      estoqueMinimo: Number(estoqueMinimo) || 10,
    });
    res.status(201).json(produto);
  } catch (e) { next(e); }
});

router.patch('/produtos/:id', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const campos = ['nome', 'preco', 'custo', 'ncm', 'cfopVenda', 'csosn', 'estoqueMinimo', 'perfilFiscalValidadoContador'];
    const update = {};
    campos.forEach((c) => { if (req.body?.[c] !== undefined) update[c] = req.body[c]; });
    const produto = await AguaProduto.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!produto) return erro(res, 404, 'Produto não encontrado.');
    res.json(produto);
  } catch (e) { next(e); }
});

/** Cadastro/entrada por XML da NF-e de compra do fornecedor. */
router.post('/produtos/importar-xml', async (req, res, next) => {
  try {
    const { xml } = req.body || {};
    if (!xml) return erro(res, 400, 'Envie o conteúdo do XML da nota de compra.');
    let nota;
    try { nota = parseXmlCompra(xml); } catch (e) { return erro(res, 422, e.message); }
    const resultados = [];
    for (const item of nota.itens) {
      let produto = null;
      if (item.gtin && item.gtin !== 'SEM GTIN') produto = await AguaProduto.findOne({ gtin: item.gtin });
      if (!produto) produto = await AguaProduto.findOne({ nome: item.nome });
      const entrada = Math.round(item.quantidade);
      if (!produto) {
        produto = await AguaProduto.create({
          codigo: item.codigoFornecedor, gtin: item.gtin === 'SEM GTIN' ? '' : item.gtin,
          nome: item.nome, ncm: item.ncm, unidade: item.unidade,
          custo: item.custoUnitario, estoqueCheios: entrada,
          cfopVenda: item.cfopVendaSugerido, csosn: item.csosnSugerido,
        });
        resultados.push({ produto: produto.nome, acao: 'cadastrado', entrada });
      } else {
        produto.estoqueCheios += entrada;
        produto.custo = item.custoUnitario;
        produto.ncm = item.ncm || produto.ncm;
        if (!produto.perfilFiscalValidadoContador) {
          produto.cfopVenda = item.cfopVendaSugerido;
          produto.csosn = item.csosnSugerido;
        }
        await produto.save();
        resultados.push({ produto: produto.nome, acao: 'entrada_estoque_custo_atualizado', entrada });
      }
      await AguaMovimento.create({
        produtoId: produto._id, tipo: 'entrada_compra', cheiosDelta: entrada,
        motivo: `NF-e de compra ${nota.numero} de ${nota.emitenteNome}`, referencia: nota.chaveAcesso,
      });
    }
    res.json({ nota: { numero: nota.numero, emitente: nota.emitenteNome, valorTotal: nota.valorTotal, chaveAcesso: nota.chaveAcesso }, resultados });
  } catch (e) { next(e); }
});

// ---------- Clientes ----------
router.get('/clientes', async (req, res, next) => {
  try { res.json(await AguaCliente.find({ ativo: true }).sort({ nome: 1 }).lean()); } catch (e) { next(e); }
});

router.post('/clientes', async (req, res, next) => {
  try {
    const { nome, tipoPessoa, documento, ie, telefone, endereco, bairro } = req.body || {};
    if (!nome?.trim()) return erro(res, 400, 'Nome do cliente é obrigatório.');
    const cliente = await AguaCliente.create({
      nome: nome.trim(), tipoPessoa: tipoPessoa === 'PJ' ? 'PJ' : 'PF',
      documento: String(documento || '').replace(/\D/g, ''), ie: ie || '',
      telefone: telefone || '', endereco: endereco || '', bairro: bairro || '',
    });
    res.status(201).json(cliente);
  } catch (e) { next(e); }
});

router.get('/clientes/:id/historico', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const [cliente, vendas, fiados] = await Promise.all([
      AguaCliente.findById(req.params.id).lean(),
      AguaVenda.find({ clienteId: req.params.id }).sort({ entregueEm: -1 }).limit(50).lean(),
      AguaFiado.find({ clienteId: req.params.id }).sort({ vencimento: 1 }).lean(),
    ]);
    if (!cliente) return erro(res, 404, 'Cliente não encontrado.');
    res.json({ cliente, vendas, fiados });
  } catch (e) { next(e); }
});

// ---------- Venda / entrega ----------
router.post('/vendas', async (req, res, next) => {
  try {
    const { clienteId, produtoId, quantidade, vaziosRecolhidos = 0, formaPagamento = 'pix', precoUnitario, statusEntrega = 'entregue' } = req.body || {};
    if (!idValido(clienteId) || !idValido(produtoId)) return erro(res, 400, 'Cliente e produto são obrigatórios.');
    if (!['pix', 'dinheiro', 'cartao', 'fiado'].includes(formaPagamento)) return erro(res, 400, 'Forma de pagamento inválida.');
    const [cliente, produto, config] = await Promise.all([
      AguaCliente.findById(clienteId), AguaProduto.findById(produtoId), obterConfig(),
    ]);
    if (!cliente) return erro(res, 404, 'Cliente não encontrado.');
    if (!produto) return erro(res, 404, 'Produto não encontrado.');
    if (Number(vaziosRecolhidos) > 0 && !moduloAtivo(req.tenant, 'aguaVasilhame')) {
      return erro(res, 422, 'Troca de vasilhame é do módulo água, não contratado para esta loja.');
    }
    let estado;
    try {
      estado = aplicarVenda(
        { estoqueCheios: produto.estoqueCheios, estoqueVazios: produto.estoqueVazios, saldoVasilhameCliente: cliente.saldoVasilhame },
        { quantidade: Number(quantidade), vaziosRecolhidos: Number(vaziosRecolhidos) },
      );
    } catch (e) { return erro(res, 422, e.message); }
    const preco = Number(precoUnitario) > 0 ? Number(precoUnitario) : produto.preco;
    const total = round2(preco * Number(quantidade));
    produto.estoqueCheios = estado.estoqueCheios;
    produto.estoqueVazios = estado.estoqueVazios;
    cliente.saldoVasilhame = estado.saldoVasilhameCliente;
    cliente.ultimaEntregaEm = new Date();
    await Promise.all([produto.save(), cliente.save()]);
    const venda = await AguaVenda.create({
      clienteId, produtoId, quantidade: Number(quantidade),
      vaziosRecolhidos: Number(vaziosRecolhidos), precoUnitario: preco, total, formaPagamento,
      statusEntrega: statusEntrega === 'a_entregar' ? 'a_entregar' : 'entregue',
    });
    await AguaMovimento.create({
      produtoId, tipo: 'venda', cheiosDelta: -Number(quantidade), vaziosDelta: Number(vaziosRecolhidos),
      motivo: `Venda para ${cliente.nome}`, referencia: String(venda._id),
    });
    let fiado = null;
    if (formaPagamento === 'fiado') {
      const vencimento = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
      fiado = await AguaFiado.create({ clienteId, vendaId: venda._id, valor: total, vencimento });
    }
    // Fila fiscal: PJ = NF-e 55 individual; PF = consolidado mensal.
    const classe = classificarFiscal(cliente);
    let fiscalDoc;
    if (classe.tipo === 'nfe55') {
      fiscalDoc = await AguaFiscalDoc.create({
        tipo: 'nfe55', clienteId, vendaIds: [venda._id], quantidadeVendas: 1,
        valorTotal: total, serie: config.serieNFe, ambiente: config.ambienteFiscal,
      });
    } else {
      fiscalDoc = await AguaFiscalDoc.findOneAndUpdate(
        { tipo: 'consolidado_mensal_pf', competencia: classe.competencia, status: 'pendente' },
        { $push: { vendaIds: venda._id }, $inc: { quantidadeVendas: 1, valorTotal: total }, $set: { serie: config.serieNFe, ambiente: config.ambienteFiscal } },
        { new: true, upsert: true },
      );
    }
    res.status(201).json({ venda, fiado, fiscal: { id: fiscalDoc._id, tipo: fiscalDoc.tipo, status: fiscalDoc.status } });
  } catch (e) { next(e); }
});

// Acompanhamento de vendas é NÚCLEO: sempre acessível, sem módulo.
router.get('/vendas', async (req, res, next) => {
  try {
    const filtro = {};
    const periodo = req.query.periodo;
    if (periodo === 'hoje') filtro.entregueEm = { $gte: inicioDoDia() };
    else if (periodo === 'semana') filtro.entregueEm = { $gte: new Date(Date.now() - 7 * 86400000) };
    else if (periodo === 'mes') filtro.entregueEm = { $gte: inicioDoMes() };
    const vendas = await AguaVenda.find(filtro).sort({ entregueEm: -1 }).limit(500)
      .populate('clienteId', 'nome tipoPessoa').populate('produtoId', 'nome').lean();
    res.json(vendas);
  } catch (e) { next(e); }
});

router.patch('/vendas/:id/entregue', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const venda = await AguaVenda.findById(req.params.id);
    if (!venda) return erro(res, 404, 'Venda não encontrada.');
    if (venda.statusEntrega === 'cancelada') return erro(res, 422, 'Venda cancelada não pode ser entregue.');
    venda.statusEntrega = 'entregue';
    venda.entregueEm = new Date();
    await venda.save();
    res.json(venda);
  } catch (e) { next(e); }
});

router.post('/vendas/:id/cancelar', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const venda = await AguaVenda.findById(req.params.id);
    if (!venda) return erro(res, 404, 'Venda não encontrada.');
    if (venda.statusEntrega === 'cancelada') return erro(res, 422, 'Venda já cancelada.');
    const fiado = await AguaFiado.findOne({ vendaId: venda._id });
    if (fiado && fiado.valorPago > 0) return erro(res, 422, 'Fiado desta venda já tem baixa; acerte o fiado antes de cancelar.');
    const [produto, cliente] = await Promise.all([
      AguaProduto.findById(venda.produtoId), AguaCliente.findById(venda.clienteId),
    ]);
    if (produto) {
      produto.estoqueCheios += venda.quantidade;
      produto.estoqueVazios = Math.max(0, produto.estoqueVazios - venda.vaziosRecolhidos);
      await produto.save();
    }
    if (cliente) {
      cliente.saldoVasilhame = Math.max(0, cliente.saldoVasilhame - venda.quantidade + venda.vaziosRecolhidos);
      await cliente.save();
    }
    await AguaMovimento.create({
      produtoId: venda.produtoId, tipo: 'ajuste',
      cheiosDelta: venda.quantidade, vaziosDelta: -venda.vaziosRecolhidos,
      motivo: 'Cancelamento de venda', referencia: String(venda._id),
    });
    if (fiado) await fiado.deleteOne();
    // Fila fiscal pendente acompanha o cancelamento.
    const docs = await AguaFiscalDoc.find({ vendaIds: venda._id, status: 'pendente' });
    for (const doc of docs) {
      doc.vendaIds = doc.vendaIds.filter((id) => String(id) !== String(venda._id));
      doc.quantidadeVendas = Math.max(0, doc.quantidadeVendas - 1);
      doc.valorTotal = round2(doc.valorTotal - venda.total);
      if (doc.tipo === 'nfe55' && doc.vendaIds.length === 0) doc.status = 'cancelada';
      await doc.save();
    }
    venda.statusEntrega = 'cancelada';
    venda.canceladaEm = new Date();
    await venda.save();
    res.json(venda);
  } catch (e) { next(e); }
});

// ---------- Estoque ----------
router.post('/estoque/ajuste', async (req, res, next) => {
  try {
    const { produtoId, cheiosDelta = 0, vaziosDelta = 0, motivo } = req.body || {};
    if (!idValido(produtoId)) return erro(res, 400, 'Produto inválido.');
    if (!motivo?.trim()) return erro(res, 400, 'Motivo do ajuste é obrigatório.');
    const produto = await AguaProduto.findById(produtoId);
    if (!produto) return erro(res, 404, 'Produto não encontrado.');
    produto.estoqueCheios = Math.max(0, produto.estoqueCheios + Number(cheiosDelta));
    produto.estoqueVazios = Math.max(0, produto.estoqueVazios + Number(vaziosDelta));
    await produto.save();
    await AguaMovimento.create({ produtoId, tipo: 'ajuste', cheiosDelta: Number(cheiosDelta), vaziosDelta: Number(vaziosDelta), motivo: motivo.trim() });
    res.json(produto);
  } catch (e) { next(e); }
});

router.get('/estoque/movimentos', async (req, res, next) => {
  try { res.json(await AguaMovimento.find().sort({ createdAt: -1 }).limit(100).lean()); } catch (e) { next(e); }
});

// ---------- Fiado ----------
router.get('/fiado', async (req, res, next) => {
  try {
    res.json(await AguaFiado.find().sort({ vencimento: 1 }).populate('clienteId', 'nome telefone').lean());
  } catch (e) { next(e); }
});

router.post('/fiado/:id/baixa', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const valor = Number(req.body?.valor);
    if (!(valor > 0)) return erro(res, 400, 'Valor da baixa deve ser maior que zero.');
    const fiado = await AguaFiado.findById(req.params.id);
    if (!fiado) return erro(res, 404, 'Fiado não encontrado.');
    fiado.valorPago = round2(Math.min(fiado.valor, fiado.valorPago + valor));
    fiado.status = fiado.valorPago >= fiado.valor ? 'pago' : 'parcial';
    fiado.baixas.push({ valor, formaPagamento: req.body?.formaPagamento || 'pix' });
    await fiado.save();
    res.json(fiado);
  } catch (e) { next(e); }
});

router.get('/fiado/:id/lembrete-whatsapp', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const fiado = await AguaFiado.findById(req.params.id).populate('clienteId', 'nome telefone').lean();
    if (!fiado) return erro(res, 404, 'Fiado não encontrado.');
    const aberto = round2(fiado.valor - fiado.valorPago);
    const texto = `Olá, ${fiado.clienteId.nome}! Passando para lembrar do valor em aberto de R$ ${aberto.toFixed(2).replace('.', ',')} do galão de água, vencimento em ${new Date(fiado.vencimento).toLocaleDateString('pt-BR')}. Pode pagar no Pix ou na próxima entrega. Obrigado!`;
    // Texto pronto para envio MANUAL pelo dono — nada é enviado automaticamente.
    res.json({ texto, telefone: fiado.clienteId.telefone || '', envioAutomatico: false });
  } catch (e) { next(e); }
});

// ---------- Fiscal ----------
router.get('/fiscal/diagnostico', async (req, res, next) => {
  try {
    const config = await obterConfig();
    res.json({
      ...sefaz.diagnostico(),
      ambiente: config.ambienteFiscal,
      serie: config.serieNFe,
      proximoNumero: config.proximoNumeroNFe,
      // Sem repetir o que diagnostico().pendencias já lista (A1, IE,
      // credenciamento): aqui só o que não é pendência de configuração.
      preRequisitos: [
        'Nota Fiscal Fácil é apenas fallback manual, sem API',
      ],
    });
  } catch (e) { next(e); }
});

router.get('/fiscal/fila', async (req, res, next) => {
  try {
    res.json(await AguaFiscalDoc.find().sort({ createdAt: -1 }).limit(100)
      .populate('clienteId', 'nome tipoPessoa documento').lean());
  } catch (e) { next(e); }
});

async function montarXmlDoDoc(doc, config) {
  const vendas = await AguaVenda.find({ _id: { $in: doc.vendaIds } }).lean();
  const itensMap = new Map();
  for (const venda of vendas) {
    const produto = await AguaProduto.findById(venda.produtoId).lean();
    const chave = String(venda.produtoId);
    const atual = itensMap.get(chave) || {
      codigo: produto?.codigo, nome: produto?.nome || 'Agua mineral 20L', ncm: produto?.ncm,
      cfop: produto?.cfopVenda, csosn: produto?.csosn, unidade: produto?.unidade,
      quantidade: 0, precoUnitario: venda.precoUnitario,
    };
    atual.quantidade += venda.quantidade;
    itensMap.set(chave, atual);
  }
  const cliente = doc.clienteId ? await AguaCliente.findById(doc.clienteId).lean() : null;
  const numero = doc.numero || doc.numeroSimulado || config.proximoNumeroNFe;
  return montarXmlNFe({
    ambiente: config.ambienteFiscal === 'producao' ? 1 : 2,
    serie: config.serieNFe,
    numero,
    emitente: {
      cnpj: config.cnpj, ie: config.ie, nome: config.razaoSocial || 'Deposito de Agua (configurar)',
      logradouro: config.logradouro, numero: config.numeroEndereco, bairro: config.bairro,
      municipio: config.municipio, codigoMunicipio: config.codigoMunicipio, uf: config.uf, cep: config.cep,
    },
    destinatario: cliente
      ? { tipoPessoa: cliente.tipoPessoa, documento: cliente.documento, nome: cliente.nome, ie: cliente.ie, uf: 'SP' }
      : { tipoPessoa: 'PF', documento: '', nome: 'Consumidor final - consolidado mensal', uf: 'SP' },
    itens: [...itensMap.values()],
    formaPagamento: vendas[0]?.formaPagamento || 'pix',
  });
}

/**
 * Processa a fila em lote, sequencialmente, com autorização síncrona por nota.
 * Sem certificado/assinador: monta e guarda o XML, marca simulação local e
 * NÃO queima numeração real (numeroSimulado separado).
 */
router.post('/fiscal/processar-lote', async (req, res, next) => {
  try {
    const config = await obterConfig();
    const pendentes = await AguaFiscalDoc.find({ status: { $in: ['pendente', 'contingencia', 'rejeitada'] } })
      .sort({ createdAt: 1 }).limit(50);
    const resultados = [];
    for (const doc of pendentes) {
      doc.tentativas += 1;
      doc.xml = await montarXmlDoDoc(doc, config);
      const diag = sefaz.diagnostico();
      if (diag.modo !== 'emissao_real') {
        if (!doc.numeroSimulado) {
          const ultimo = await AguaFiscalDoc.findOne({ numeroSimulado: { $ne: null } }).sort({ numeroSimulado: -1 }).select('numeroSimulado').lean();
          doc.numeroSimulado = (ultimo?.numeroSimulado || 0) + 1;
          doc.xml = await montarXmlDoDoc(doc, config);
        }
        doc.mensagem = 'Simulação local/homologação pendente: XML montado e guardado. Nenhuma autorização da SEFAZ foi simulada. Falta: '
          + diag.pendencias.join('; ');
        await doc.save();
        resultados.push({ id: doc._id, tipo: doc.tipo, status: doc.status, modo: diag.modo, mensagem: doc.mensagem });
        continue;
      }
      // Emissão real: aloca número somente no envio (inutilização desligada em SP).
      if (!doc.numero) {
        doc.numero = config.proximoNumeroNFe;
        config.proximoNumeroNFe += 1;
        await config.save();
        doc.xml = await montarXmlDoDoc(doc, config);
      }
      try {
        const retorno = await sefaz.autorizarNFe(doc.xml, config.ambienteFiscal);
        doc.xmlRetorno = retorno.xmlRetorno;
        doc.mensagem = `${retorno.cStat} - ${retorno.xMotivo}`;
        if (retorno.autorizada) {
          doc.status = 'autorizada';
          doc.protocolo = retorno.protocolo;
          const chave = doc.xml.match(/Id="NFe(\d{44})"/);
          doc.chaveAcesso = chave ? chave[1] : '';
        } else {
          doc.status = 'rejeitada';
        }
      } catch (e) {
        doc.status = e.code === 'REDE_SEFAZ' ? 'contingencia' : 'pendente';
        doc.mensagem = e.message;
      }
      await doc.save();
      resultados.push({ id: doc._id, tipo: doc.tipo, status: doc.status, mensagem: doc.mensagem });
    }
    res.json({ processados: resultados.length, resultados });
  } catch (e) { next(e); }
});

router.post('/fiscal/:id/cancelar', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const doc = await AguaFiscalDoc.findById(req.params.id);
    if (!doc) return erro(res, 404, 'Documento fiscal não encontrado.');
    if (doc.status !== 'autorizada') {
      doc.status = 'cancelada';
      doc.mensagem = 'Cancelado localmente antes de autorização na SEFAZ.';
      await doc.save();
      return res.json(doc);
    }
    const config = await obterConfig();
    const retorno = await sefaz.cancelarNFe({
      chaveAcesso: doc.chaveAcesso, protocolo: doc.protocolo,
      justificativa: req.body?.justificativa, cnpj: config.cnpj, ambiente: config.ambienteFiscal,
    });
    doc.xmlRetorno = retorno.xmlRetorno;
    doc.mensagem = `${retorno.cStat} - ${retorno.xMotivo}`;
    if (['135', '155'].includes(retorno.cStat)) doc.status = 'cancelada';
    await doc.save();
    res.json(doc);
  } catch (e) {
    if (e.code) return erro(res, 409, e.message);
    next(e);
  }
});

router.get('/fiscal/:id/xml', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const doc = await AguaFiscalDoc.findById(req.params.id).lean();
    if (!doc) return erro(res, 404, 'Documento fiscal não encontrado.');
    if (!doc.xml) return erro(res, 409, 'XML ainda não montado. Processe o lote fiscal primeiro.');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="nfe-${doc.numero || doc.numeroSimulado || doc._id}.xml"`);
    res.send(doc.xml);
  } catch (e) { next(e); }
});

router.get('/fiscal/status-sefaz', async (req, res, next) => {
  try {
    const config = await obterConfig();
    const retorno = await sefaz.statusServico(config.ambienteFiscal);
    res.json(retorno);
  } catch (e) {
    if (e.code) return erro(res, 409, e.message);
    next(e);
  }
});

router.post('/fiscal/consultar-cadastro', async (req, res, next) => {
  try {
    const config = await obterConfig();
    const retorno = await sefaz.consultarCadastro({ documento: req.body?.documento, ambiente: config.ambienteFiscal });
    res.json(retorno);
  } catch (e) {
    if (e.code) return erro(res, 409, e.message);
    next(e);
  }
});

router.post('/fiscal/distdfe/sincronizar', async (req, res, next) => {
  try {
    const config = await obterConfig();
    const retorno = await sefaz.distribuicaoDfe({
      cnpj: config.cnpj, ultimoNsu: config.ultimoNsuDistDfe, ambiente: config.ambienteFiscal,
    });
    if (retorno.ultNSU) { config.ultimoNsuDistDfe = retorno.ultNSU; await config.save(); }
    res.json({
      ...retorno,
      aviso: 'XML completo de compra só após manifestação do destinatário (ciência/confirmação). Resumos chegam primeiro.',
    });
  } catch (e) {
    if (e.code) return erro(res, 409, e.message);
    next(e);
  }
});

// ---------- Financeiro simples (sem DRE) ----------
router.get('/financeiro/custos-fixos', async (req, res, next) => {
  try { res.json(await AguaCustoFixo.find({ ativo: true }).sort({ nome: 1 }).lean()); } catch (e) { next(e); }
});

router.post('/financeiro/custos-fixos', async (req, res, next) => {
  try {
    const { nome, valorMensal } = req.body || {};
    if (!nome?.trim() || !(Number(valorMensal) >= 0)) return erro(res, 400, 'Nome e valor mensal são obrigatórios.');
    res.status(201).json(await AguaCustoFixo.create({ nome: nome.trim(), valorMensal: Number(valorMensal) }));
  } catch (e) { next(e); }
});

router.delete('/financeiro/custos-fixos/:id', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    await AguaCustoFixo.findByIdAndUpdate(req.params.id, { ativo: false });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.get('/financeiro/resumo', async (req, res, next) => {
  try {
    const config = await obterConfig();
    const [custos, produtos, vendasMes, fiados, clientes, movimentosCompra, equipamentos] = await Promise.all([
      AguaCustoFixo.find({ ativo: true }).lean(),
      AguaProduto.find({ ativo: true }).lean(),
      AguaVenda.find({ entregueEm: { $gte: inicioDoMes() } }).lean(),
      AguaFiado.find({ status: { $ne: 'pago' } }).lean(),
      AguaCliente.find({ ativo: true }).lean(),
      AguaMovimento.find({ tipo: 'entrada_compra', createdAt: { $gte: inicioDoMes() } }).lean(),
      moduloAtivo(req.tenant, 'auxiliaresCusto') && config.widgetsAuxiliares?.energia !== false
        ? AguaEquipamento.find({ ativo: true }).lean() : Promise.resolve([]),
    ]);
    const produtoPrincipal = produtos[0] || { preco: config.precoPadrao, custo: 0, estoqueCheios: 0 };
    const energia = resumirEnergia(equipamentos, vendasMes.filter((v) => v.statusEntrega !== 'cancelada').length);
    const custosFixosMes = round2(custos.reduce((s, c) => s + c.valorMensal, 0) + energia.custoMes);
    const recebimentosMes = round2(vendasMes.filter((v) => v.formaPagamento !== 'fiado').reduce((s, v) => s + v.total, 0));
    const comprasMes = round2(movimentosCompra.reduce((s, m) => s + m.cheiosDelta * (produtoPrincipal.custo || 0), 0));
    const galoesMes = vendasMes.reduce((s, v) => s + v.quantidade, 0);
    const diasMes = Math.max(1, new Date().getDate());
    const resumo = calcularFinanceiro({
      preco: produtoPrincipal.preco, custoCompra: produtoPrincipal.custo,
      custoEntregaPorGalao: config.custoEntregaPorGalao,
      perdaVasilhamePorGalao: 0, custosFixosMes, galoesMes,
      recebimentosMes, comprasMes, dasMes: config.dasMensal,
      vendasMesValor: round2(vendasMes.reduce((s, v) => s + v.total, 0)),
      reservaGiroAlvo: config.reservaGiroAlvo, reservaGiroAtual: config.reservaGiroAtual,
      percentualProlabore: config.percentualProlabore,
      estoqueCheios: produtos.reduce((s, p) => s + p.estoqueCheios, 0),
      fiadoAberto: round2(fiados.reduce((s, f) => s + (f.valor - f.valorPago), 0)),
      vasilhamesNaRua: clientes.reduce((s, c) => s + c.saldoVasilhame, 0),
      valorReposicaoVasilhame: config.valorReposicaoVasilhame,
      prazoFornecedorDias: config.prazoFornecedorDias,
      vendasDiaValor: round2(vendasMes.reduce((s, v) => s + v.total, 0) / diasMes),
    });
    res.json({ custosFixosMes, recebimentosMes, comprasMes, galoesMes, energia, ...resumo });
  } catch (e) { next(e); }
});

// Auxiliar de energia (módulo auxiliaresCusto, liberado pelo Master).
router.get('/financeiro/equipamentos', async (req, res, next) => {
  try { res.json(await AguaEquipamento.find({ ativo: true }).sort({ nome: 1 }).lean()); } catch (e) { next(e); }
});

router.post('/financeiro/equipamentos', async (req, res, next) => {
  try {
    const { nome, potenciaW, horasDia, diasMes, tarifaKwh } = req.body || {};
    if (!nome?.trim() || !(Number(potenciaW) > 0) || !(Number(horasDia) > 0) || !(Number(diasMes) > 0)) {
      return erro(res, 400, 'Nome, potência, horas por dia e dias no mês são obrigatórios.');
    }
    const config = await obterConfig();
    res.status(201).json(await AguaEquipamento.create({
      nome: nome.trim(), potenciaW: Number(potenciaW), horasDia: Number(horasDia),
      diasMes: Number(diasMes), tarifaKwh: Number(tarifaKwh) > 0 ? Number(tarifaKwh) : config.tarifaKwh,
    }));
  } catch (e) { next(e); }
});

router.patch('/financeiro/equipamentos/:id', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    const equipamento = await AguaEquipamento.findById(req.params.id);
    if (!equipamento) return erro(res, 404, 'Equipamento não encontrado.');
    ['nome', 'potenciaW', 'horasDia', 'diasMes', 'tarifaKwh', 'ativo'].forEach((campo) => {
      if (req.body?.[campo] !== undefined) equipamento[campo] = req.body[campo];
    });
    await equipamento.save();
    res.json(equipamento);
  } catch (e) { next(e); }
});

router.delete('/financeiro/equipamentos/:id', async (req, res, next) => {
  try {
    if (!idValido(req.params.id)) return erro(res, 400, 'ID inválido.');
    await AguaEquipamento.findByIdAndUpdate(req.params.id, { ativo: false });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/financeiro/simular-preco', (req, res) => {
  res.json(simularPreco(req.body || {}));
});

// ---------- Configurações ----------
router.get('/config', async (req, res, next) => {
  try {
    const [config, configuracoes] = await Promise.all([obterConfig(), Configuracoes.findOne({}).lean()]);
    const b = configuracoes?.branding || {};
    res.json({
      ...config.toObject(),
      ramo: req.tenant?.ramo || config.ramo,
      modulos: modulosAtivos(req.tenant),
      branding: {
        name: b.name || req.tenant?.appName || req.tenant?.nome || '',
        logoUrl: b.logoUrl || req.tenant?.logoUrl || '',
        themeColor: b.themeColor || req.tenant?.corPrimaria || '',
        tagline: b.tagline || '',
      },
      loja: req.tenant ? { nome: req.tenant.nome, slug: req.tenant.slug } : null,
    });
  } catch (e) { next(e); }
});

router.patch('/config', async (req, res, next) => {
  try {
    const config = await obterConfig();
    const campos = [
      'razaoSocial', 'cnpj', 'ie', 'logradouro', 'numeroEndereco', 'bairro', 'municipio',
      'codigoMunicipio', 'uf', 'cep', 'serieNFe', 'ambienteFiscal', 'tetoMeiAnual',
      'precoPadrao', 'custoEntregaPorGalao', 'valorReposicaoVasilhame', 'percentualProlabore',
      'reservaGiroAlvo', 'reservaGiroAtual', 'dasMensal', 'prazoFornecedorDias', 'ramo',
    ];
    campos.forEach((c) => { if (req.body?.[c] !== undefined) config[c] = req.body[c]; });
    await config.save();
    // Módulo quem monta é o Master: tenant não liga/desliga módulo.
    if (req.body?.modulos) {
      return erro(res, 403, 'Módulos são configurados pelo Master (Fox Tail). Fale com a Fox Tail para mudar o plano da loja.');
    }
    // Widget auxiliar já liberado pelo Master: o dono liga/desliga o uso.
    if (req.body?.widgetsAuxiliares) {
      if (!moduloAtivo(req.tenant, 'auxiliaresCusto')) {
        return erro(res, 403, 'Módulo auxiliares de custo não contratado para esta loja. Fale com a Fox Tail.');
      }
      config.widgetsAuxiliares = {
        energia: req.body.widgetsAuxiliares.energia !== undefined
          ? Boolean(req.body.widgetsAuxiliares.energia)
          : config.widgetsAuxiliares?.energia !== false,
      };
      await config.save();
    }
    if (req.body?.tarifaKwh !== undefined) { config.tarifaKwh = Number(req.body.tarifaKwh) || 0; await config.save(); }
    res.json({ ...config.toObject(), modulos: modulosAtivos(req.tenant) });
  } catch (e) { next(e); }
});

// ---------- Sair do caderninho: importação inicial assistida ----------
router.post('/importacao/conferir', (req, res) => {
  const previa = parseCaderninho(req.body || {});
  res.json({ ...previa, totais: {
    clientes: previa.clientes.length, fiados: previa.fiados.length,
    produtos: previa.produtos.length, custosFixos: previa.custosFixos.length,
  } });
});

router.post('/importacao/confirmar', async (req, res, next) => {
  try {
    const previa = parseCaderninho(req.body || {});
    if (previa.erros.length) {
      return res.status(422).json({ msg: 'Corrija os erros de conferência antes de gravar.', erros: previa.erros });
    }
    const clientesPorNome = new Map();
    for (const c of previa.clientes) {
      let cliente = await AguaCliente.findOne({ nome: c.nome });
      if (!cliente) cliente = await AguaCliente.create(c);
      clientesPorNome.set(c.nome.toLowerCase(), cliente);
    }
    let fiadosCriados = 0;
    for (const f of previa.fiados) {
      let cliente = clientesPorNome.get(f.clienteNome.toLowerCase())
        || await AguaCliente.findOne({ nome: f.clienteNome });
      if (!cliente) cliente = await AguaCliente.create({ nome: f.clienteNome });
      await AguaFiado.create({
        clienteId: cliente._id, valor: f.valor,
        vencimento: f.vencimento ? new Date(f.vencimento) : new Date(Date.now() + 15 * 86400000),
      });
      fiadosCriados += 1;
    }
    for (const p of previa.produtos) {
      const existente = await AguaProduto.findOne({ nome: p.nome });
      if (existente) {
        existente.preco = p.preco; existente.custo = p.custo;
        existente.estoqueCheios = p.estoqueCheios;
        await existente.save();
      } else {
        await AguaProduto.create(p);
      }
    }
    for (const c of previa.custosFixos) await AguaCustoFixo.create(c);
    res.status(201).json({
      clientes: previa.clientes.length, fiados: fiadosCriados,
      produtos: previa.produtos.length, custosFixos: previa.custosFixos.length,
    });
  } catch (e) { next(e); }
});

module.exports = router;
