const test = require('node:test');
const assert = require('node:assert/strict');
const {
  aplicarVenda, parseXmlCompra, classificarFiscal, calcularFinanceiro,
  simularPreco, montarXmlNFe, digitoVerificadorChave, escaparXml,
} = require('../utils/aguaCore');

test('venda baixa cheios, entra vazios e atualiza saldo de vasilhame do cliente', () => {
  const r = aplicarVenda(
    { estoqueCheios: 50, estoqueVazios: 10, saldoVasilhameCliente: 2 },
    { quantidade: 3, vaziosRecolhidos: 2 },
  );
  assert.equal(r.estoqueCheios, 47);
  assert.equal(r.estoqueVazios, 12);
  assert.equal(r.saldoVasilhameCliente, 3);
});

test('venda sem estoque de cheios é recusada', () => {
  assert.throws(
    () => aplicarVenda({ estoqueCheios: 1, estoqueVazios: 0, saldoVasilhameCliente: 0 }, { quantidade: 2, vaziosRecolhidos: 0 }),
    /estoque/i,
  );
});

test('saldo de vasilhame nunca fica negativo ao recolher a mais', () => {
  const r = aplicarVenda(
    { estoqueCheios: 10, estoqueVazios: 0, saldoVasilhameCliente: 1 },
    { quantidade: 1, vaziosRecolhidos: 5 },
  );
  assert.equal(r.saldoVasilhameCliente, 0);
  assert.equal(r.estoqueVazios, 5);
});

const XML_COMPRA = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
<NFe><infNFe Id="NFe35261212345678000195550010000001231000001234" versao="4.00">
<ide><cUF>35</cUF><natOp>Venda</natOp><mod>55</mod><serie>1</serie><nNF>123</nNF></ide>
<emit><CNPJ>12345678000195</CNPJ><xNome>Distribuidora Ficticia de Aguas LTDA</xNome></emit>
<det nItem="1"><prod><cProd>AG20</cProd><cEAN>7890000000017</cEAN><xProd>AGUA MINERAL 20L RETORNAVEL</xProd><NCM>22011000</NCM><CFOP>5405</CFOP><uCom>UN</uCom><qCom>100.0000</qCom><vUnCom>7.0000000000</vUnCom><vProd>700.00</vProd></prod>
<imposto><ICMS><ICMS60><orig>0</orig><CST>60</CST></ICMS60></ICMS></imposto></det>
<det nItem="2"><prod><cProd>AG10</cProd><cEAN>SEM GTIN</cEAN><xProd>AGUA MINERAL 10L</xProd><NCM>22011000</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>20.0000</qCom><vUnCom>5.5000000000</vUnCom><vProd>110.00</vProd></prod>
<imposto><ICMS><ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102></ICMS></imposto></det>
<total><ICMSTot><vNF>810.00</vNF></ICMSTot></total>
</infNFe></NFe></nfeProc>`;

test('parse XML de compra extrai itens, custo e perfil fiscal sem hardcode', () => {
  const nota = parseXmlCompra(XML_COMPRA);
  assert.equal(nota.emitenteNome, 'Distribuidora Ficticia de Aguas LTDA');
  assert.equal(nota.numero, '123');
  assert.equal(nota.itens.length, 2);
  assert.equal(nota.itens[0].ncm, '22011000');
  assert.equal(nota.itens[0].cfopCompra, '5405');
  assert.equal(nota.itens[0].cst, '60');
  assert.equal(nota.itens[0].quantidade, 100);
  assert.equal(nota.itens[0].custoUnitario, 7);
  // compra com ST retida (5405/CST60) sugere revenda 5405/CSOSN500; sem ST, 5102/102
  assert.equal(nota.itens[0].cfopVendaSugerido, '5405');
  assert.equal(nota.itens[0].csosnSugerido, '500');
  assert.equal(nota.itens[1].cfopVendaSugerido, '5102');
  assert.equal(nota.itens[1].csosnSugerido, '102');
});

test('parse XML recusa DOCTYPE (proteção XXE) e XML sem itens', () => {
  assert.throws(() => parseXmlCompra('<!DOCTYPE x [<!ENTITY e "x">]><nfeProc/>'), /DOCTYPE|inválid/i);
  assert.throws(() => parseXmlCompra('<nfeProc></nfeProc>'), /iten/i);
});

test('fila fiscal: PJ gera NF-e 55 individual, PF acumula consolidado mensal', () => {
  assert.equal(classificarFiscal({ tipoPessoa: 'PJ' }).tipo, 'nfe55');
  const pf = classificarFiscal({ tipoPessoa: 'PF' }, new Date('2027-03-15T12:00:00'));
  assert.equal(pf.tipo, 'consolidado_mensal_pf');
  assert.equal(pf.competencia, '2027-03');
});

test('financeiro simples: margem, equilíbrio, caixa livre, pró-labore e giro', () => {
  const f = calcularFinanceiro({
    preco: 13, custoCompra: 7, custoEntregaPorGalao: 1, taxaPagamentoPorGalao: 0,
    perdaVasilhamePorGalao: 0.2, custosFixosMes: 1160, galoesMes: 520,
    recebimentosMes: 6760, comprasMes: 3640, dasMes: 80,
    reservaGiroAlvo: 2000, reservaGiroAtual: 500, percentualProlabore: 50,
    estoqueCheios: 60, fiadoAberto: 650, vasilhamesNaRua: 80, valorReposicaoVasilhame: 25,
    prazoFornecedorDias: 7, vendasDiaValor: 260, vendasMesValor: 6877,
  });
  assert.equal(f.custoVariavelPorGalao, 8.2);
  assert.equal(f.margemContribuicaoPorGalao, 4.8);
  assert.equal(f.pontoEquilibrioGaloes, 242); // ceil(1160/4.8)
  assert.equal(f.caixaLivreMes, 6760 - 3640 - 1160 - 80);
  // falta 1500 para a reserva; pró-labore = 50% do que sobra depois de completar a reserva
  assert.equal(f.prolaboreMaximoSeguro, Math.max(0, (f.caixaLivreMes - 1500)) * 0.5);
  // giro = estoque a custo + fiado + vasilhames na rua - prazo fornecedor em dias de venda
  assert.equal(f.capitalGiroNecessario, 60 * 7 + 650 + 80 * 25 - 7 * 260);
  // Conta do mês: fonte única das telas Início e Dinheiro do mês.
  // "Sobrou do mês" (resíduo) e "precisa ficar no caixa" (giro) são
  // conceitos distintos e não podem trocar de valor entre telas.
  assert.equal(f.contaDoMes.entrou, 6877);
  assert.equal(f.contaDoMes.custos, 3640 + 1160);
  assert.equal(f.contaDoMes.impostoReserva, 80 + 1500);
  assert.equal(f.contaDoMes.podeTirar, f.prolaboreMaximoSeguro);
  assert.equal(f.contaDoMes.precisaFicarNoCaixa, f.capitalGiroNecessario);
  assert.equal(f.contaDoMes.sobraDoMes,
    Math.max(0, Math.round((6877 - 4800 - 1580 - f.prolaboreMaximoSeguro) * 100) / 100));
});

test('simulador de preço com custo novo do fornecedor', () => {
  const s = simularPreco({ custoCompra: 7.74, custoEntregaPorGalao: 1, margemDesejadaPercentual: 35 });
  assert.ok(s.precoSugerido > 13);
  assert.equal(s.precoSugerido, Math.round(((7.74 + 1) / (1 - 0.35)) * 100) / 100);
});

test('XML NF-e montado escapa dados, sem destaque CBS/IBS para MEI e com CSOSN do produto', () => {
  const xml = montarXmlNFe({
    ambiente: 2, serie: 1, numero: 1, dataEmissao: new Date('2027-01-10T10:00:00-03:00'),
    emitente: { cnpj: '12345678000195', ie: '123456789012', nome: 'Deposito <Teste> & Cia', logradouro: 'Rua A', numero: '10', bairro: 'Centro', municipio: 'Lindoia', codigoMunicipio: '3527302', uf: 'SP', cep: '13950000' },
    destinatario: { tipoPessoa: 'PJ', documento: '98765432000110', nome: 'Mercado Exemplo', uf: 'SP' },
    itens: [{ nome: 'Agua mineral 20L', ncm: '22011000', cfop: '5405', csosn: '500', unidade: 'UN', quantidade: 2, precoUnitario: 13 }],
    formaPagamento: 'pix',
  });
  assert.match(xml, /Deposito &lt;Teste&gt; &amp; Cia/);
  assert.match(xml, /<CSOSN>500<\/CSOSN>/);
  assert.match(xml, /<CFOP>5405<\/CFOP>/);
  assert.doesNotMatch(xml, /<CBS>|<IBS>/);
  assert.match(xml, /<tpAmb>2<\/tpAmb>/);
  assert.equal(escaparXml('<a>&"'), '&lt;a&gt;&amp;&quot;');
});

test('dígito verificador da chave de acesso (módulo 11)', () => {
  const base43 = '3526121234567800019555001000000123100000123';
  assert.equal(base43.length, 43);
  const dv = digitoVerificadorChave(base43);
  assert.ok(Number.isInteger(dv) && dv >= 0 && dv <= 9);
});

const { aplicarVendaGenerica, aplicarTrocaVasilhame, parseCaderninho } = require('../utils/aguaCore');
const { resolverBancoTenant } = require('../utils/tenantDb');

test('núcleo genérico: venda de comércio qualquer baixa estoque sem vasilhame', () => {
  const r = aplicarVendaGenerica({ estoque: 20 }, { quantidade: 3 });
  assert.equal(r.estoque, 17);
  assert.throws(() => aplicarVendaGenerica({ estoque: 1 }, { quantidade: 2 }), /estoque/i);
});

test('módulo água: troca de vasilhame é regra do vertical, não do núcleo', () => {
  const r = aplicarTrocaVasilhame(
    { estoqueVazios: 5, saldoVasilhameCliente: 2 },
    { quantidade: 3, vaziosRecolhidos: 2 },
  );
  assert.equal(r.estoqueVazios, 7);
  assert.equal(r.saldoVasilhameCliente, 3);
});

test('caderninho: parse de clientes, fiado, estoque e custos com conferência', () => {
  const imp = parseCaderninho({
    clientesTexto: 'Maria Silva;11999990001;Centro;PF\nMercado Bom Preço;11999990002;Jardim;PJ',
    fiadoTexto: 'Maria Silva;26,00;2027-01-15',
    estoqueTexto: 'Água mineral 20L;13,00;7,00;48',
    custosTexto: 'Aluguel;800,00\nInternet;120',
  });
  assert.equal(imp.clientes.length, 2);
  assert.equal(imp.clientes[1].tipoPessoa, 'PJ');
  assert.equal(imp.fiados[0].valor, 26);
  assert.equal(imp.produtos[0].estoqueCheios, 48);
  assert.equal(imp.custosFixos[0].valorMensal, 800);
  assert.equal(imp.erros.length, 0);
});

test('caderninho: linha inválida vira erro de conferência, não grava calado', () => {
  const imp = parseCaderninho({ fiadoTexto: 'Cliente Sem Valor;;', estoqueTexto: ';13;7;10' });
  assert.ok(imp.erros.length >= 2);
});

test('multi-tenant: banco físico por tenant via env, lógico como padrão', () => {
  const logico = resolverBancoTenant({ slug: 'deposito-exemplo' }, {});
  assert.equal(logico.modo, 'logico');
  const fisico = resolverBancoTenant(
    { slug: 'deposito-exemplo' },
    { TENANT_DB_DEPOSITO_EXEMPLO_URI: 'mongodb+srv://exemplo.invalid/db' },
  );
  assert.equal(fisico.modo, 'fisico');
  assert.equal(fisico.variavelEnv, 'TENANT_DB_DEPOSITO_EXEMPLO_URI');
  assert.ok(!JSON.stringify(fisico).includes('mongodb+srv://'));
});
