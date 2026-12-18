/**
 * Dados fictícios da demonstração do comércio simples/MEI.
 *
 * Regra de coerência: as vendas só existem nos dias já passados do mês
 * corrente (hoje incluído), em volume de depósito pequeno (~20 galões/dia),
 * e a fila fiscal nasce das próprias vendas — PF no consolidado mensal e PJ
 * em NF-e individual. Assim vendas de hoje, fechamento PF/PJ, faturado do
 * mês e a conta do mês fecham entre si em qualquer dia (1, 18 ou 31).
 */
import { resumirEnergia } from './custoEnergia.js';
import { modulosDoModelo } from '../config/modulosComercio.js';

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

// Galões por dia de um depósito pequeno, com variação plausível.
const GALOES_POR_DIA = [18, 21, 19, 22, 20, 17, 23];

function gerarVendasDoMes(hoje, preco = 13, agua = true) {
  const vendas = [];
  const fiados = [];
  const fiscal = [];
  const competencia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
  const consolidadoPf = {
    _id: 'doc-consolidado-pf', tipo: 'consolidado_mensal_pf', competencia,
    clienteId: null, vendaIds: [], quantidadeVendas: 0, valorTotal: 0,
    status: 'pendente', serie: 1, numero: null, numeroSimulado: null,
    chaveAcesso: '', protocolo: '', xml: '', mensagem: '', tentativas: 0,
    ambiente: 'homologacao',
    createdAt: new Date(hoje.getFullYear(), hoje.getMonth(), 1, 10).toISOString(),
  };

  for (let dia = 1; dia <= hoje.getDate(); dia += 1) {
    const data = new Date(hoje.getFullYear(), hoje.getMonth(), dia, 9);
    const totalDia = GALOES_POR_DIA[(dia - 1) % GALOES_POR_DIA.length];
    // Empresa compra a cada 3 dias; o restante é consumidor final (PF).
    const galoesPj = dia % 3 === 0 ? 6 : 0;
    const galoesPf = totalDia - galoesPj;

    if (galoesPj > 0) {
      const venda = {
        _id: `v-dia-${dia}-pj`, clienteId: 'cli-2', produtoId: 'prod-20',
        quantidade: galoesPj, vaziosRecolhidos: agua ? galoesPj - 1 : 0, precoUnitario: preco,
        total: round2(galoesPj * preco), formaPagamento: 'pix', entregueEm: data.toISOString(),
        statusEntrega: 'entregue',
      };
      vendas.push(venda);
      fiscal.push({
        _id: `doc-pj-dia-${dia}`, tipo: 'nfe55', competencia: null, clienteId: 'cli-2',
        vendaIds: [venda._id], quantidadeVendas: 1, valorTotal: venda.total,
        status: 'pendente', serie: 1, numero: null, numeroSimulado: null,
        chaveAcesso: '', protocolo: '', xml: '', mensagem: '', tentativas: 0,
        ambiente: 'homologacao', createdAt: data.toISOString(),
      });
    }

    // PF em duas entregas por dia; no dia de hoje, 1 galão fica no fiado.
    const primeira = Math.ceil(galoesPf / 2);
    const partes = [
      { quantidade: primeira, clienteId: 'cli-1' },
      { quantidade: galoesPf - primeira, clienteId: 'cli-3' },
    ];
    partes.forEach((parte, indice) => {
      if (parte.quantidade <= 0) return;
      const ehFiado = dia === hoje.getDate() && indice === partes.length - 1;
      const venda = {
        _id: `v-dia-${dia}-pf-${indice + 1}`, clienteId: parte.clienteId, produtoId: 'prod-20',
        quantidade: parte.quantidade,
        vaziosRecolhidos: agua ? (ehFiado ? parte.quantidade - 1 : parte.quantidade) : 0,
        precoUnitario: preco, total: round2(parte.quantidade * preco),
        formaPagamento: ehFiado ? 'fiado' : (dia % 4 === 0 && indice === 0 ? 'dinheiro' : 'pix'),
        entregueEm: new Date(hoje.getFullYear(), hoje.getMonth(), dia, indice === 0 ? 11 : 15).toISOString(),
        // A última venda de hoje ainda está a entregar: acompanhamento mostra.
        statusEntrega: ehFiado ? 'a_entregar' : 'entregue',
      };
      vendas.push(venda);
      consolidadoPf.vendaIds.push(venda._id);
      consolidadoPf.quantidadeVendas += 1;
      consolidadoPf.valorTotal = round2(consolidadoPf.valorTotal + venda.total);
      if (ehFiado) {
        fiados.push({
          _id: 'f-1', clienteId: parte.clienteId, vendaId: venda._id,
          valor: venda.total, valorPago: round2(venda.total - preco),
          vencimento: new Date(hoje.getTime() + 13 * 86400000).toISOString(),
          status: venda.total > preco ? 'parcial' : 'aberto', baixas: [],
        });
      }
    });
  }

  fiscal.push(consolidadoPf);
  return { vendas, fiados, fiscal };
}


/**
 * Cara fictícia de cada modelo: aplicar um tenant no Master troca também os
 * dados de exemplo — espetaria não vende água mineral, mercado não fala de
 * vasilhame. Os números seguem a mesma regra de coerência do depósito.
 */
const produtoDemo = (id, codigo, nome, preco, custo, estoque, minimo, extra = {}) => ({
  _id: id, codigo, gtin: '', nome, ncm: '', unidade: 'UN', preco, custo,
  estoqueCheios: estoque, estoqueVazios: 0, estoqueMinimo: minimo,
  cfopVenda: '', csosn: '', perfilFiscalValidadoContador: false, ...extra,
});
const custoDemo = (id, nome, valorMensal) => ({ _id: id, nome, valorMensal });
const equipamentoDemo = (id, nome, potenciaW, horasDia, diasMes) => ({
  _id: id, nome, potenciaW, horasDia, diasMes, tarifaKwh: 0.85, ativo: true,
});

const VARIANTES_DEMO = {
  deposito_agua: {
    nome: 'Águas Exemplo (demonstração)', razaoSocial: 'Depósito Exemplo de Águas (demonstração)',
    cor: '#14666b', preco: 13, custoEntrega: 1, agua: true,
    modulosExtras: { auxiliaresCusto: true }, clientePj: 'Mercado Bom Preço (exemplo)',
    produtos: [
      produtoDemo('prod-20', 'AG20', 'Água mineral 20L retornável', 13, 7, 48, 15,
        { ncm: '22011000', estoqueVazios: 22, cfopVenda: '5405', csosn: '500' }),
      produtoDemo('prod-10', 'AG10', 'Água mineral 10L', 9, 5.5, 12, 5,
        { ncm: '22011000', estoqueVazios: 4, cfopVenda: '5102', csosn: '102' }),
    ],
    custosFixos: [custoDemo('cf-1', 'Aluguel do depósito', 800),
      custoDemo('cf-2', 'Internet e telefone', 120),
      custoDemo('cf-3', 'Seguro e manutenção do veículo', 240)],
    equipamentos: [equipamentoDemo('eq-1', 'Geladeira do depósito', 150, 24, 30)],
    motivoCompra: 'NF-e de compra do fornecedor (demonstração)',
  },
  espetaria: {
    nome: 'Espetaria Exemplo (demonstração)', razaoSocial: 'Espetaria Exemplo (demonstração)',
    cor: '#9a3412', preco: 18, custoEntrega: 0, agua: false, clientePj: 'Empresa cliente (exemplo)',
    produtos: [
      produtoDemo('prod-20', 'ESP1', 'Espeto de carne (exemplo)', 18, 8, 120, 30),
      produtoDemo('prod-10', 'REF1', 'Refrigerante lata (exemplo)', 7, 3.5, 80, 24),
    ],
    custosFixos: [custoDemo('cf-1', 'Aluguel do ponto', 900),
      custoDemo('cf-2', 'Carvão e gás', 300), custoDemo('cf-3', 'Internet e telefone', 120)],
    equipamentos: [equipamentoDemo('eq-1', 'Fritadeira elétrica', 3000, 6, 26),
      equipamentoDemo('eq-2', 'Geladeira', 150, 24, 30)],
    motivoCompra: 'Compra de mercadoria (demonstração)',
  },
  comercio_simples: {
    nome: 'Lojinha Simples (demonstração)', razaoSocial: 'Lojinha Simples (demonstração)',
    cor: '#166534', preco: 25, custoEntrega: 0, agua: false, clientePj: 'Empresa cliente (exemplo)',
    produtos: [
      produtoDemo('prod-20', 'ITEM1', 'Item de loja (exemplo)', 25, 12, 60, 15),
      produtoDemo('prod-10', 'ITEM2', 'Acessório (exemplo)', 15, 7, 40, 10),
    ],
    custosFixos: [custoDemo('cf-1', 'Aluguel da loja', 700),
      custoDemo('cf-2', 'Internet e telefone', 100)],
    equipamentos: [],
    motivoCompra: 'Compra de mercadoria (demonstração)',
  },
  restaurante: {
    nome: 'Restaurante Exemplo (demonstração)', razaoSocial: 'Restaurante Exemplo (demonstração)',
    cor: '#7c2d12', preco: 32, custoEntrega: 2, agua: false, clientePj: 'Empresa cliente (exemplo)',
    produtos: [
      produtoDemo('prod-20', 'PRATO1', 'Prato do dia (exemplo)', 32, 14, 90, 25),
      produtoDemo('prod-10', 'SUCO1', 'Suco natural (exemplo)', 12, 5, 60, 20),
    ],
    custosFixos: [custoDemo('cf-1', 'Aluguel do salão', 1800),
      custoDemo('cf-2', 'Gás e descartáveis', 400), custoDemo('cf-3', 'Internet e telefone', 150)],
    equipamentos: [equipamentoDemo('eq-1', 'Fritadeira elétrica', 3000, 6, 26),
      equipamentoDemo('eq-2', 'Estufa', 800, 8, 26)],
    motivoCompra: 'NF-e de compra do fornecedor (demonstração)',
  },
  mercado: {
    nome: 'Mercado Exemplo (demonstração)', razaoSocial: 'Mercado Exemplo (demonstração)',
    cor: '#1d4ed8', preco: 9, custoEntrega: 0, agua: false, clientePj: 'Empresa cliente (exemplo)',
    produtos: [
      produtoDemo('prod-20', 'PRAT1', 'Produto de prateleira (exemplo)', 9, 5.5, 200, 50),
      produtoDemo('prod-10', 'PRAT2', 'Item de mercearia (exemplo)', 6, 3.5, 150, 40),
    ],
    custosFixos: [custoDemo('cf-1', 'Aluguel do mercado', 1200),
      custoDemo('cf-2', 'Internet e telefone', 150)],
    equipamentos: [equipamentoDemo('eq-1', 'Geladeira expositora', 250, 24, 30)],
    motivoCompra: 'NF-e de compra do fornecedor (demonstração)',
  },
};

export function gerarEstadoDemo(hoje = new Date(), modelo = 'deposito_agua') {
  const variante = VARIANTES_DEMO[modelo] || VARIANTES_DEMO.deposito_agua;
  const modeloEfetivo = VARIANTES_DEMO[modelo] ? modelo : 'deposito_agua';
  const diasAtras = (d) => new Date(hoje.getTime() - d * 86400000).toISOString();
  const { vendas, fiados, fiscal } = gerarVendasDoMes(hoje, variante.preco, variante.agua);
  const galoesMes = vendas.reduce((s, v) => s + v.quantidade, 0);
  return {
    config: {
      razaoSocial: variante.razaoSocial, cnpj: '', ie: '',
      logradouro: 'Rua das Fontes', numeroEndereco: '100', bairro: 'Centro',
      municipio: 'Lindóia', codigoMunicipio: '3527302', uf: 'SP', cep: '13950000',
      serieNFe: 1, proximoNumeroNFe: 1, ambienteFiscal: 'homologacao',
      tetoMeiAnual: 110000, precoPadrao: variante.preco, custoEntregaPorGalao: variante.custoEntrega,
      valorReposicaoVasilhame: 25, percentualProlabore: 50,
      reservaGiroAlvo: 2000, reservaGiroAtual: 1700, dasMensal: 80, prazoFornecedorDias: 7,
      ramo: modeloEfetivo,
      modelo: modeloEfetivo,
      modulos: { ...modulosDoModelo(modeloEfetivo), ...(variante.modulosExtras || {}) },
      tarifaKwh: 0.85,
      widgetsAuxiliares: { energia: true },
      branding: { name: variante.nome, logoUrl: '', themeColor: variante.cor, tagline: 'Sair do caderninho' },
    },
    produtos: variante.produtos,
    clientes: [
      { _id: 'cli-1', nome: 'Maria Silva (exemplo)', tipoPessoa: 'PF', documento: '', ie: '', telefone: '19999990001', endereco: 'Rua A, 10', bairro: 'Centro', saldoVasilhame: variante.agua ? 2 : 0, ultimaEntregaEm: diasAtras(0) },
      { _id: 'cli-2', nome: variante.clientePj, tipoPessoa: 'PJ', documento: '12345678000195', ie: '', telefone: '19999990002', endereco: 'Av. B, 200', bairro: 'Jardim', saldoVasilhame: variante.agua ? 6 : 0, ultimaEntregaEm: diasAtras(hoje.getDate() % 3) },
      { _id: 'cli-3', nome: 'João Santos (exemplo)', tipoPessoa: 'PF', documento: '', ie: '', telefone: '19999990003', endereco: 'Rua C, 30', bairro: 'Vila Nova', saldoVasilhame: variante.agua ? 1 : 0, ultimaEntregaEm: diasAtras(0) },
    ],
    vendas,
    fiados,
    fiscal,
    custosFixos: variante.custosFixos,
    equipamentos: variante.equipamentos,
    // Tenants que o Master (demonstração) já montou nesta sessão.
    masterTenants: [
      {
        id: 'tenant-agua', nome: 'Águas Exemplo (demonstração)', dono: 'Dono do depósito (exemplo)',
        modelo: 'deposito_agua', cor: '#14666b',
        modulos: { pedidoDireto: true, aguaVasilhame: true, fiscalNfe: true, fiado: true, entrega: true, comprasXml: true, auxiliaresCusto: true },
      },
      {
        id: 'tenant-espetaria', nome: 'Espetaria Exemplo (demonstração)', dono: 'Dona da espetaria (exemplo)',
        modelo: 'espetaria', cor: '#9a3412',
        modulos: { pedidoDireto: true, comandas: true, mesas: true, insumos: true, producao: true, auxiliaresCusto: true, fiado: true },
      },
      {
        id: 'tenant-simples', nome: 'Lojinha Simples (demonstração)', dono: 'Dono da lojinha (exemplo)',
        modelo: 'comercio_simples', cor: '#166534',
        modulos: { pedidoDireto: true, fiado: true },
      },
      {
        id: 'tenant-restaurante', nome: 'Restaurante Exemplo (demonstração)', dono: 'Dona do restaurante (exemplo)',
        modelo: 'restaurante', cor: '#7c2d12', modulos: modulosDoModelo('restaurante'),
      },
      {
        id: 'tenant-mercado', nome: 'Mercado Exemplo (demonstração)', dono: 'Dono do mercado (exemplo)',
        modelo: 'mercado', cor: '#1d4ed8', modulos: modulosDoModelo('mercado'),
      },
    ],
    movimentos: [
      // Compra do mês repõe o que vendeu, abatendo o estoque que já havia:
      // estoque inicial (68) + compra − vendas do mês = 48 cheios em estoque.
      {
        _id: 'm-compra-mes', produtoId: 'prod-20', tipo: 'entrada_compra',
        cheiosDelta: Math.max(0, galoesMes - 20), vaziosDelta: 0,
        motivo: variante.motivoCompra,
        createdAt: new Date(hoje.getFullYear(), hoje.getMonth(), Math.min(3, hoje.getDate()), 9).toISOString(),
      },
    ],
  };
}

export function montarDashboardDemo(estado, agora = new Date()) {
  const mesmoMes = (iso) => { const d = new Date(iso); return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear(); };
  const mesmoDia = (iso) => new Date(iso).toDateString() === agora.toDateString();
  const vendasMes = estado.vendas.filter((v) => mesmoMes(v.entregueEm) && v.statusEntrega !== 'cancelada');
  const vendasDia = estado.vendas.filter((v) => mesmoDia(v.entregueEm) && v.statusEntrega !== 'cancelada');
  const totalAno = round2(estado.vendas.filter((v) => new Date(v.entregueEm).getFullYear() === agora.getFullYear()).reduce((s, v) => s + v.total, 0));
  const fiadosAbertos = estado.fiados.filter((f) => f.status !== 'pago');
  const alertas = [];
  estado.produtos.filter((p) => p.estoqueCheios <= p.estoqueMinimo)
    .forEach((p) => alertas.push(`Estoque baixo: ${p.nome} com ${p.estoqueCheios}${estado.config.modulos?.aguaVasilhame ? ' cheios' : ' em estoque'} (mínimo ${p.estoqueMinimo}).`));
  const vencidos = fiadosAbertos.filter((f) => new Date(f.vencimento) < agora);
  if (estado.config.modulos?.fiado && vencidos.length) alertas.push(`${vencidos.length} fiado(s) vencido(s).`);
  const percentual = estado.config.tetoMeiAnual ? round2((totalAno / estado.config.tetoMeiAnual) * 100) : 0;
  if (estado.config.modulos?.fiscalNfe && percentual >= 80) alertas.push(`Faturamento do ano em ${percentual}% do teto do MEI.`);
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

export function montarFinanceiroDemo(estado, agora = new Date()) {
  const produto = estado.produtos[0] || { preco: estado.config.precoPadrao, custo: 0 };
  const vendasAtivasMes = estado.vendas.filter((v) => v.statusEntrega !== 'cancelada' && new Date(v.entregueEm).getMonth() === agora.getMonth());
  const energia = estado.config.modulos?.auxiliaresCusto && estado.config.widgetsAuxiliares?.energia !== false
    ? resumirEnergia(estado.equipamentos || [], vendasAtivasMes.length)
    : { itens: [], kwhMes: 0, custoMes: 0, custoPorVenda: null };
  const custosFixosMes = round2(estado.custosFixos.reduce((s, c) => s + c.valorMensal, 0) + energia.custoMes);
  const vendasMes = estado.vendas.filter((v) => {
    if (v.statusEntrega === 'cancelada') return false;
    const d = new Date(v.entregueEm);
    return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
  });
  const recebimentosMes = round2(vendasMes.filter((v) => v.formaPagamento !== 'fiado').reduce((s, v) => s + v.total, 0)
    + estado.fiados.reduce((s, f) => s + (f.valorPago || 0), 0));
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
    custosFixosMes, recebimentosMes, comprasMes, galoesMes, energia,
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
