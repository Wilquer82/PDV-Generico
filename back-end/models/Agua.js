'use strict';
/**
 * Modelos da vertical Depósito de Água. Todos tenant-scoped como o restante
 * do PDV genérico (utils/tenantSchema). Valores monetários em reais (Number),
 * quantidades de galões inteiras.
 */
const mongoose = require('mongoose');
const tenantSchema = require('../utils/tenantSchema');

function modelo(nome, definicao, opcoes = {}) {
  const schema = new mongoose.Schema(definicao, { timestamps: true, ...opcoes });
  tenantSchema(schema);
  return mongoose.models[nome] || mongoose.model(nome, schema);
}

const AguaProduto = modelo('AguaProduto', {
  codigo: { type: String, trim: true, default: '' },
  gtin: { type: String, trim: true, default: '' },
  nome: { type: String, required: true, trim: true },
  ncm: { type: String, trim: true, default: '22011000' },
  unidade: { type: String, trim: true, default: 'UN' },
  preco: { type: Number, min: 0, default: 13 },
  custo: { type: Number, min: 0, default: 0 },
  estoqueCheios: { type: Number, min: 0, default: 0 },
  estoqueVazios: { type: Number, min: 0, default: 0 },
  estoqueMinimo: { type: Number, min: 0, default: 10 },
  // Perfil fiscal lido da nota de compra, validável por contador (sem hardcode cego).
  cfopVenda: { type: String, trim: true, default: '5102' },
  csosn: { type: String, trim: true, default: '102' },
  perfilFiscalValidadoContador: { type: Boolean, default: false },
  ativo: { type: Boolean, default: true },
});

const AguaCliente = modelo('AguaCliente', {
  nome: { type: String, required: true, trim: true },
  tipoPessoa: { type: String, enum: ['PF', 'PJ'], default: 'PF' },
  documento: { type: String, trim: true, default: '' }, // CPF ou CNPJ, só dígitos
  ie: { type: String, trim: true, default: '' },
  telefone: { type: String, trim: true, default: '' },
  endereco: { type: String, trim: true, default: '' },
  bairro: { type: String, trim: true, default: '' },
  saldoVasilhame: { type: Number, min: 0, default: 0 },
  ultimaEntregaEm: { type: Date, default: null },
  ativo: { type: Boolean, default: true },
});

const AguaVenda = modelo('AguaVenda', {
  clienteId: { type: mongoose.Schema.Types.ObjectId, ref: 'AguaCliente', required: true },
  produtoId: { type: mongoose.Schema.Types.ObjectId, ref: 'AguaProduto', required: true },
  quantidade: { type: Number, required: true, min: 1 },
  vaziosRecolhidos: { type: Number, min: 0, default: 0 },
  precoUnitario: { type: Number, min: 0, required: true },
  total: { type: Number, min: 0, required: true },
  formaPagamento: { type: String, enum: ['pix', 'dinheiro', 'cartao', 'fiado'], default: 'pix' },
  entregueEm: { type: Date, default: Date.now },
  // Acompanhamento de vendas (núcleo): pendente de entrega e cancelamento.
  statusEntrega: { type: String, enum: ['entregue', 'a_entregar', 'cancelada'], default: 'entregue' },
  canceladaEm: { type: Date, default: null },
});

const AguaFiado = modelo('AguaFiado', {
  clienteId: { type: mongoose.Schema.Types.ObjectId, ref: 'AguaCliente', required: true },
  vendaId: { type: mongoose.Schema.Types.ObjectId, ref: 'AguaVenda', default: null },
  valor: { type: Number, required: true, min: 0 },
  valorPago: { type: Number, min: 0, default: 0 },
  vencimento: { type: Date, required: true },
  status: { type: String, enum: ['aberto', 'parcial', 'pago'], default: 'aberto' },
  baixas: [{
    valor: Number, formaPagamento: String, em: { type: Date, default: Date.now }, _id: false,
  }],
});

const AguaFiscalDoc = modelo('AguaFiscalDoc', {
  tipo: { type: String, enum: ['nfe55', 'consolidado_mensal_pf'], required: true },
  competencia: { type: String, default: null }, // AAAA-MM, só consolidado PF
  clienteId: { type: mongoose.Schema.Types.ObjectId, ref: 'AguaCliente', default: null },
  vendaIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'AguaVenda' }],
  quantidadeVendas: { type: Number, default: 0 },
  valorTotal: { type: Number, min: 0, default: 0 },
  status: {
    type: String,
    enum: ['pendente', 'autorizada', 'rejeitada', 'contingencia', 'cancelada'],
    default: 'pendente',
    index: true,
  },
  serie: { type: Number, default: 1 },
  numero: { type: Number, default: null }, // número real só ao enviar à SEFAZ
  numeroSimulado: { type: Number, default: null },
  chaveAcesso: { type: String, default: '' },
  protocolo: { type: String, default: '' },
  xml: { type: String, default: '' },
  xmlRetorno: { type: String, default: '' },
  mensagem: { type: String, default: '' },
  tentativas: { type: Number, default: 0 },
  ambiente: { type: String, enum: ['homologacao', 'producao'], default: 'homologacao' },
});

const AguaConfig = modelo('AguaConfig', {
  razaoSocial: { type: String, trim: true, default: '' },
  cnpj: { type: String, trim: true, default: '' },
  ie: { type: String, trim: true, default: '' },
  logradouro: { type: String, trim: true, default: '' },
  numeroEndereco: { type: String, trim: true, default: '' },
  bairro: { type: String, trim: true, default: '' },
  municipio: { type: String, trim: true, default: '' },
  codigoMunicipio: { type: String, trim: true, default: '' },
  uf: { type: String, trim: true, default: 'SP' },
  cep: { type: String, trim: true, default: '' },
  serieNFe: { type: Number, default: 1 },
  proximoNumeroNFe: { type: Number, default: 1 },
  ambienteFiscal: { type: String, enum: ['homologacao', 'producao'], default: 'homologacao' },
  tetoMeiAnual: { type: Number, default: 110000 },
  precoPadrao: { type: Number, default: 13 },
  custoEntregaPorGalao: { type: Number, default: 1 },
  valorReposicaoVasilhame: { type: Number, default: 25 },
  percentualProlabore: { type: Number, default: 50, min: 0, max: 100 },
  reservaGiroAlvo: { type: Number, default: 2000 },
  reservaGiroAtual: { type: Number, default: 0 },
  dasMensal: { type: Number, default: 80 },
  prazoFornecedorDias: { type: Number, default: 7 },
  ultimoNsuDistDfe: { type: String, default: '0' },
  // Núcleo genérico + módulo vertical: água/vasilhame é módulo, não núcleo.
  ramo: { type: String, enum: ['comercio_geral', 'deposito_agua'], default: 'deposito_agua' },
  // Auxiliares de custo: tarifa da conta de luz e widgets que o dono ligou
  // (só valem se o Master liberou o módulo auxiliaresCusto).
  tarifaKwh: { type: Number, min: 0, default: 0.85 },
  widgetsAuxiliares: {
    energia: { type: Boolean, default: true },
  },
});

const AguaCustoFixo = modelo('AguaCustoFixo', {
  nome: { type: String, required: true, trim: true },
  valorMensal: { type: Number, required: true, min: 0 },
  ativo: { type: Boolean, default: true },
});

const AguaMovimento = modelo('AguaMovimento', {
  produtoId: { type: mongoose.Schema.Types.ObjectId, ref: 'AguaProduto', required: true },
  tipo: { type: String, enum: ['entrada_compra', 'venda', 'ajuste', 'recolhimento_vazios'], required: true },
  cheiosDelta: { type: Number, default: 0 },
  vaziosDelta: { type: Number, default: 0 },
  motivo: { type: String, trim: true, default: '' },
  referencia: { type: String, trim: true, default: '' },
});

// Equipamento do auxiliar de energia (fritadeira, geladeira, estufa...).
const AguaEquipamento = modelo('AguaEquipamento', {
  nome: { type: String, required: true, trim: true },
  potenciaW: { type: Number, required: true, min: 0 },
  horasDia: { type: Number, required: true, min: 0, max: 24 },
  diasMes: { type: Number, required: true, min: 0, max: 31 },
  tarifaKwh: { type: Number, min: 0, default: 0.85 },
  ativo: { type: Boolean, default: true },
});

module.exports = {
  AguaProduto, AguaCliente, AguaVenda, AguaFiado,
  AguaFiscalDoc, AguaConfig, AguaCustoFixo, AguaMovimento, AguaEquipamento,
};
