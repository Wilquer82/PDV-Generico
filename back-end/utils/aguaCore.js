'use strict';
/**
 * Regras puras do PDV Depósito de Água (vertical do PDV genérico).
 * Sem acesso a banco/rede: testável isolado e reusado pelas rotas /api/agua.
 */

const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

// ---------- Núcleo genérico (pequeno comércio/MEI) ----------
function aplicarVendaGenerica(estado, venda) {
  const quantidade = Number(venda.quantidade);
  if (!Number.isInteger(quantidade) || quantidade <= 0) throw new Error('Quantidade deve ser inteiro maior que zero.');
  if (quantidade > estado.estoque) throw new Error('Estoque insuficiente para esta venda.');
  return { estoque: estado.estoque - quantidade };
}

// ---------- Módulo vertical água: troca de vasilhame ----------
function aplicarTrocaVasilhame(estado, venda) {
  const quantidade = Number(venda.quantidade);
  const vaziosRecolhidos = Number(venda.vaziosRecolhidos || 0);
  return {
    estoqueVazios: estado.estoqueVazios + vaziosRecolhidos,
    saldoVasilhameCliente: Math.max(0, estado.saldoVasilhameCliente + quantidade - vaziosRecolhidos),
  };
}

function aplicarVenda(estado, venda) {
  const quantidade = Number(venda.quantidade);
  const vaziosRecolhidos = Number(venda.vaziosRecolhidos || 0);
  if (!Number.isInteger(quantidade) || quantidade <= 0) throw new Error('Quantidade de galões deve ser inteiro maior que zero.');
  if (!Number.isInteger(vaziosRecolhidos) || vaziosRecolhidos < 0) throw new Error('Vazios recolhidos deve ser inteiro maior ou igual a zero.');
  if (quantidade > estado.estoqueCheios) throw new Error('Estoque de galões cheios insuficiente para esta venda.');
  return {
    estoqueCheios: estado.estoqueCheios - quantidade,
    estoqueVazios: estado.estoqueVazios + vaziosRecolhidos,
    // Recolher vasilhame de cliente sem saldo (ex.: comprou em outro depósito) não gera saldo negativo.
    saldoVasilhameCliente: Math.max(0, estado.saldoVasilhameCliente + quantidade - vaziosRecolhidos),
  };
}

function escaparXml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function tag(xml, nome) {
  const m = xml.match(new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`));
  return m ? m[1].trim() : '';
}

function parseXmlCompra(xmlBruto) {
  const xml = String(xmlBruto || '');
  if (/<!DOCTYPE/i.test(xml)) throw new Error('XML inválido: DOCTYPE não é aceito (proteção contra XXE).');
  if (xml.length > 900_000) throw new Error('XML muito grande (limite de 900 KB).');
  const dets = [...xml.matchAll(/<det\b[^>]*>([\s\S]*?)<\/det>/g)].map((m) => m[1]);
  if (!dets.length) throw new Error('XML sem itens de nota fiscal de compra.');
  const emitBloco = tag(xml, 'emit');
  const ideBloco = tag(xml, 'ide');
  const chaveMatch = xml.match(/Id="NFe(\d{44})"/);
  const itens = dets.map((det) => {
    const prod = tag(det, 'prod');
    const cfopCompra = tag(prod, 'CFOP');
    const csosn = tag(det, 'CSOSN');
    const cst = tag(det, 'CST');
    // Perfil fiscal sugerido a partir da nota de compra, sem hardcode cego:
    // comprou com ICMS-ST já retido (CFOP x405 ou CST 60) -> revenda 5405/CSOSN 500 (substituído);
    // caso contrário -> 5102/CSOSN 102. Contador valida o perfil por cliente/produto.
    const comSt = cfopCompra.endsWith('405') || cst === '60' || csosn === '500';
    return {
      codigoFornecedor: tag(prod, 'cProd'),
      gtin: tag(prod, 'cEAN'),
      nome: tag(prod, 'xProd'),
      ncm: tag(prod, 'NCM'),
      cfopCompra,
      csosnCompra: csosn,
      cst,
      unidade: tag(prod, 'uCom') || 'UN',
      quantidade: Number(tag(prod, 'qCom')) || 0,
      custoUnitario: round2(Number(tag(prod, 'vUnCom')) || 0),
      valorTotal: round2(Number(tag(prod, 'vProd')) || 0),
      cfopVendaSugerido: comSt ? '5405' : '5102',
      csosnSugerido: comSt ? '500' : '102',
    };
  });
  return {
    chaveAcesso: chaveMatch ? chaveMatch[1] : '',
    numero: tag(ideBloco, 'nNF'),
    serie: tag(ideBloco, 'serie'),
    emitenteCnpj: tag(emitBloco, 'CNPJ'),
    emitenteNome: tag(emitBloco, 'xNome'),
    valorTotal: round2(Number(tag(tag(xml, 'ICMSTot'), 'vNF')) || 0),
    itens,
  };
}

function classificarFiscal(cliente, data = new Date()) {
  if (cliente?.tipoPessoa === 'PJ') return { tipo: 'nfe55', competencia: null };
  const competencia = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
  return { tipo: 'consolidado_mensal_pf', competencia };
}

function calcularFinanceiro(p) {
  const custoVariavelPorGalao = round2(
    (p.custoCompra || 0) + (p.custoEntregaPorGalao || 0)
    + (p.taxaPagamentoPorGalao || 0) + (p.perdaVasilhamePorGalao || 0),
  );
  const margemContribuicaoPorGalao = round2((p.preco || 0) - custoVariavelPorGalao);
  const pontoEquilibrioGaloes = margemContribuicaoPorGalao > 0
    ? Math.ceil((p.custosFixosMes || 0) / margemContribuicaoPorGalao)
    : null;
  const caixaLivreMes = round2(
    (p.recebimentosMes || 0) - (p.comprasMes || 0) - (p.custosFixosMes || 0) - (p.dasMes || 0),
  );
  const faltaReserva = Math.max(0, (p.reservaGiroAlvo || 0) - (p.reservaGiroAtual || 0));
  const percentual = Math.min(100, Math.max(0, p.percentualProlabore ?? 50)) / 100;
  const prolaboreMaximoSeguro = round2(Math.max(0, caixaLivreMes - faltaReserva) * percentual);
  const capitalGiroNecessario = round2(
    (p.estoqueCheios || 0) * (p.custoCompra || 0)
    + (p.fiadoAberto || 0)
    + (p.vasilhamesNaRua || 0) * (p.valorReposicaoVasilhame || 0)
    - (p.prazoFornecedorDias || 0) * (p.vendasDiaValor || 0),
  );
  const capitalGiro = Math.max(0, capitalGiroNecessario);
  // Fonte única da "conta do mês" exibida no Início e em Dinheiro do mês:
  // mesmos rótulos, mesmos valores nas duas telas. "Sobrou do mês" é o
  // resíduo da conta; "precisa ficar no caixa" é só o giro que deve
  // permanecer (capital de giro necessário) — conceitos distintos.
  const contaDoMes = {
    entrou: round2(p.vendasMesValor || 0),
    custos: round2((p.comprasMes || 0) + (p.custosFixosMes || 0)),
    impostoReserva: round2((p.dasMes || 0) + faltaReserva),
    podeTirar: prolaboreMaximoSeguro,
    precisaFicarNoCaixa: capitalGiro,
  };
  contaDoMes.sobraDoMes = Math.max(0, round2(
    contaDoMes.entrou - contaDoMes.custos - contaDoMes.impostoReserva - contaDoMes.podeTirar,
  ));
  return {
    contaDoMes,
    custoVariavelPorGalao,
    margemContribuicaoPorGalao,
    margemPercentual: p.preco ? round2((margemContribuicaoPorGalao / p.preco) * 100) : 0,
    pontoEquilibrioGaloes,
    caixaLivreMes,
    faltaReservaGiro: round2(faltaReserva),
    prolaboreMaximoSeguro,
    capitalGiroNecessario: capitalGiro,
    resultadoOperacionalMes: round2(margemContribuicaoPorGalao * (p.galoesMes || 0) - (p.custosFixosMes || 0) - (p.dasMes || 0)),
  };
}

function simularPreco({ custoCompra = 0, custoEntregaPorGalao = 0, outrasTaxasPorGalao = 0, margemDesejadaPercentual = 30 }) {
  const custo = custoCompra + custoEntregaPorGalao + outrasTaxasPorGalao;
  const margem = Math.min(90, Math.max(0, margemDesejadaPercentual)) / 100;
  const precoSugerido = round2(custo / (1 - margem));
  return { custoPorGalao: round2(custo), precoSugerido, lucroPorGalao: round2(precoSugerido - custo) };
}

function digitoVerificadorChave(base43) {
  let soma = 0;
  let peso = 2;
  for (let i = base43.length - 1; i >= 0; i -= 1) {
    soma += Number(base43[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

const soDigitos = (v) => String(v || '').replace(/\D/g, '');
const fmt = (v, casas = 2) => (Number(v) || 0).toFixed(casas);

/**
 * Monta o XML da NF-e modelo 55 (leiaute 4.00) para MEI em SP.
 * MEI é dispensado de destacar CBS/IBS (DAS fixo) — nenhum grupo IBS/CBS é gerado.
 * A assinatura XMLDSig fica no adaptador SEFAZ-SP (módulo isolado).
 */
function montarXmlNFe({ ambiente = 2, serie = 1, numero, dataEmissao = new Date(), emitente, destinatario, itens, formaPagamento = 'pix' }) {
  const tpAmb = ambiente === 1 ? 1 : 2;
  const dhEmi = dataEmissao.toISOString().replace(/\.\d{3}Z$/, '-03:00');
  const aamm = `${String(dataEmissao.getFullYear()).slice(2)}${String(dataEmissao.getMonth() + 1).padStart(2, '0')}`;
  const cnpj = soDigitos(emitente.cnpj).padStart(14, '0');
  const cNF = String(numero).padStart(8, '0');
  const base43 = `35${aamm}${cnpj}55${String(serie).padStart(3, '0')}${String(numero).padStart(9, '0')}1${cNF}`;
  const chave = base43 + digitoVerificadorChave(base43);
  const total = round2(itens.reduce((s, i) => s + i.quantidade * i.precoUnitario, 0));
  const tPag = { dinheiro: '01', cartao: '03', fiado: '14', pix: '17' }[formaPagamento] || '99';
  const destDoc = soDigitos(destinatario.documento);
  const destTag = destinatario.tipoPessoa === 'PJ'
    ? `<CNPJ>${destDoc}</CNPJ>` : `<CPF>${destDoc}</CPF>`;
  const dets = itens.map((item, idx) => `<det nItem="${idx + 1}"><prod>`
    + `<cProd>${escaparXml(item.codigo || `AG${idx + 1}`)}</cProd><cEAN>SEM GTIN</cEAN>`
    + `<xProd>${escaparXml(item.nome)}</xProd><NCM>${soDigitos(item.ncm) || '22011000'}</NCM>`
    + `<CFOP>${item.cfop || '5102'}</CFOP><uCom>${escaparXml(item.unidade || 'UN')}</uCom>`
    + `<qCom>${fmt(item.quantidade, 4)}</qCom><vUnCom>${fmt(item.precoUnitario, 10)}</vUnCom>`
    + `<vProd>${fmt(item.quantidade * item.precoUnitario)}</vProd><cEANTrib>SEM GTIN</cEANTrib>`
    + `<uTrib>${escaparXml(item.unidade || 'UN')}</uTrib><qTrib>${fmt(item.quantidade, 4)}</qTrib>`
    + `<vUnTrib>${fmt(item.precoUnitario, 10)}</vUnTrib><indTot>1</indTot></prod>`
    + `<imposto><ICMS><ICMSSN${item.csosn || '102'}><orig>0</orig><CSOSN>${item.csosn || '102'}</CSOSN></ICMSSN${item.csosn || '102'}></ICMS>`
    + `<PIS><PISOutr><CST>99</CST><vBC>0.00</vBC><pPIS>0.0000</pPIS><vPIS>0.00</vPIS></PISOutr></PIS>`
    + `<COFINS><COFINSOutr><CST>99</CST><vBC>0.00</vBC><pCOFINS>0.0000</pCOFINS><vCOFINS>0.00</vCOFINS></COFINSOutr></COFINS>`
    + `</imposto></det>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>`
    + `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe${chave}" versao="4.00">`
    + `<ide><cUF>35</cUF><cNF>${cNF}</cNF><natOp>Venda de mercadoria</natOp><mod>55</mod>`
    + `<serie>${serie}</serie><nNF>${numero}</nNF><dhEmi>${dhEmi}</dhEmi><tpNF>1</tpNF>`
    + `<idDest>1</idDest><cMunFG>${soDigitos(emitente.codigoMunicipio)}</cMunFG><tpImp>1</tpImp>`
    + `<tpEmis>1</tpEmis><cDV>${chave.slice(-1)}</cDV><tpAmb>${tpAmb}</tpAmb><finNFe>1</finNFe>`
    + `<indFinal>${destinatario.tipoPessoa === 'PJ' ? 0 : 1}</indFinal><indPres>1</indPres><procEmi>0</procEmi><verProc>PDV-Agua-1.0</verProc></ide>`
    + `<emit><CNPJ>${cnpj}</CNPJ><xNome>${escaparXml(emitente.nome)}</xNome>`
    + `<enderEmit><xLgr>${escaparXml(emitente.logradouro)}</xLgr><nro>${escaparXml(emitente.numero)}</nro>`
    + `<xBairro>${escaparXml(emitente.bairro)}</xBairro><cMun>${soDigitos(emitente.codigoMunicipio)}</cMun>`
    + `<xMun>${escaparXml(emitente.municipio)}</xMun><UF>${emitente.uf || 'SP'}</UF><CEP>${soDigitos(emitente.cep)}</CEP><cPais>1058</cPais><xPais>BRASIL</xPais></enderEmit>`
    + `<IE>${soDigitos(emitente.ie)}</IE><CRT>4</CRT></emit>`
    + `<dest>${destTag}<xNome>${escaparXml(destinatario.nome)}</xNome>`
    + `<indIEDest>${destinatario.tipoPessoa === 'PJ' && destinatario.ie ? 1 : 9}</indIEDest>`
    + (destinatario.ie ? `<IE>${soDigitos(destinatario.ie)}</IE>` : '')
    + `</dest>`
    + dets
    + `<total><ICMSTot><vBC>0.00</vBC><vICMS>0.00</vICMS><vICMSDeson>0.00</vICMSDeson><vFCP>0.00</vFCP>`
    + `<vBCST>0.00</vBCST><vST>0.00</vST><vFCPST>0.00</vFCPST><vFCPSTRet>0.00</vFCPSTRet>`
    + `<vProd>${fmt(total)}</vProd><vFrete>0.00</vFrete><vSeg>0.00</vSeg><vDesc>0.00</vDesc>`
    + `<vII>0.00</vII><vIPI>0.00</vIPI><vIPIDevol>0.00</vIPIDevol><vPIS>0.00</vPIS><vCOFINS>0.00</vCOFINS>`
    + `<vOutro>0.00</vOutro><vNF>${fmt(total)}</vNF></ICMSTot></total>`
    + `<transp><modFrete>9</modFrete></transp>`
    + `<pag><detPag><tPag>${tPag}</tPag><vPag>${fmt(total)}</vPag></detPag></pag>`
    + `</infNFe></NFe>`;
  return xml;
}

/**
 * Importação inicial assistida ("sair do caderninho").
 * Textos colados de planilha/formulário guiado, um registro por linha,
 * campos separados por ';'. Retorna prévia + erros de conferência;
 * nada é gravado aqui — a gravação só acontece após conferência do dono.
 */
function numeroBr(valor) {
  const limpo = String(valor ?? '').trim().replace(/R\$/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number(limpo);
  return Number.isFinite(n) ? n : NaN;
}
function linhas(texto) {
  return String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}
function parseCaderninho({ clientesTexto = '', fiadoTexto = '', estoqueTexto = '', custosTexto = '' } = {}) {
  const erros = [];
  const clientes = [];
  linhas(clientesTexto).forEach((linha, i) => {
    const [nome, telefone = '', bairro = '', tipo = 'PF'] = linha.split(';').map((c) => c.trim());
    if (!nome) { erros.push(`Clientes, linha ${i + 1}: nome vazio.`); return; }
    clientes.push({ nome, telefone, bairro, tipoPessoa: tipo.toUpperCase() === 'PJ' ? 'PJ' : 'PF' });
  });
  const fiados = [];
  linhas(fiadoTexto).forEach((linha, i) => {
    const [clienteNome, valorTexto, vencimento = ''] = linha.split(';').map((c) => c.trim());
    const valor = numeroBr(valorTexto);
    if (!clienteNome || !(valor > 0)) { erros.push(`Fiado, linha ${i + 1}: informe cliente e valor maior que zero.`); return; }
    fiados.push({ clienteNome, valor: round2(valor), vencimento });
  });
  const produtos = [];
  linhas(estoqueTexto).forEach((linha, i) => {
    const [nome, precoTexto, custoTexto, qtdTexto] = linha.split(';').map((c) => c.trim());
    const preco = numeroBr(precoTexto); const custo = numeroBr(custoTexto); const quantidade = Number(qtdTexto);
    if (!nome || !(preco >= 0) || !(quantidade >= 0)) { erros.push(`Estoque, linha ${i + 1}: informe produto, preço e quantidade.`); return; }
    produtos.push({ nome, preco: round2(preco), custo: round2(custo || 0), estoqueCheios: Math.round(quantidade) });
  });
  const custosFixos = [];
  linhas(custosTexto).forEach((linha, i) => {
    const [nome, valorTexto] = linha.split(';').map((c) => c.trim());
    const valor = numeroBr(valorTexto);
    if (!nome || !(valor >= 0)) { erros.push(`Custos fixos, linha ${i + 1}: informe nome e valor.`); return; }
    custosFixos.push({ nome, valorMensal: round2(valor) });
  });
  return { clientes, fiados, produtos, custosFixos, erros };
}

module.exports = {
  aplicarVendaGenerica, aplicarTrocaVasilhame, parseCaderninho,
  aplicarVenda, parseXmlCompra, classificarFiscal, calcularFinanceiro,
  simularPreco, montarXmlNFe, digitoVerificadorChave, escaparXml, round2,
};
