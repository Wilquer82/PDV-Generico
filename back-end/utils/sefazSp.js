'use strict';
/**
 * Adaptador SEFAZ-SP — NF-e modelo 55, webservices 4.00, sem API paga.
 *
 * Transporte SOAP 1.2 com mTLS usando o certificado A1 do CNPJ do cliente,
 * lido SOMENTE de variáveis de ambiente do servidor (cofre):
 *   AGUA_A1_PFX_BASE64  (conteúdo .pfx em base64)  ou  AGUA_A1_PFX_PATH
 *   AGUA_A1_SENHA       (senha do certificado)
 * Nunca enviar certificado/senha ao front-end, nunca gravar no banco.
 *
 * Assinatura XMLDSig: as dependências atuais do repo não incluem biblioteca
 * de assinatura XML auditada. Por isso `assinarXmlNFe` é um módulo isolado e
 * marcado como pendente: sem ele, o sistema monta/valida o XML e opera em
 * "simulação local/homologação pendente", sem fingir autorização da SEFAZ.
 * Para fechar a emissão real: auditar e aprovar uma lib XMLDSig (ou usar
 * ferramenta do próprio Node com canonicalização C14N revisada) e injetar
 * aqui via `configurarAssinador(fn)`.
 */
const https = require('https');
const fs = require('fs');

const ENDPOINTS = {
  homologacao: {
    status: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfestatusservico4.asmx',
    autorizacao: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx',
    retAutorizacao: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nferetautorizacao4.asmx',
    consultaProtocolo: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx',
    recepcaoEvento: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx',
    consultaCadastro: 'https://homologacao.nfe.fazenda.sp.gov.br/ws/cadconsultacadastro4.asmx',
  },
  producao: {
    status: 'https://nfe.fazenda.sp.gov.br/ws/nfestatusservico4.asmx',
    autorizacao: 'https://nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx',
    retAutorizacao: 'https://nfe.fazenda.sp.gov.br/ws/nferetautorizacao4.asmx',
    consultaProtocolo: 'https://nfe.fazenda.sp.gov.br/ws/nfeconsultaprotocolo4.asmx',
    recepcaoEvento: 'https://nfe.fazenda.sp.gov.br/ws/nferecepcaoevento4.asmx',
    consultaCadastro: 'https://nfe.fazenda.sp.gov.br/ws/cadconsultacadastro4.asmx',
  },
  // Contingência SEFAZ Virtual Ambiente Nacional (SVC-AN) — prevista na arquitetura.
  svcAnHomologacao: { autorizacao: 'https://hom.svc.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx' },
  svcAnProducao: { autorizacao: 'https://www.svc.fazenda.gov.br/NFeAutorizacao4/NFeAutorizacao4.asmx' },
  // Distribuição DF-e (Ambiente Nacional) — XMLs de compra recebidos pelo CNPJ.
  distDfeHomologacao: 'https://hom1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx',
  distDfeProducao: 'https://www1.nfe.fazenda.gov.br/NFeDistribuicaoDFe/NFeDistribuicaoDFe.asmx',
};

class FiscalPendenteError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

function certificadoConfigurado() {
  return Boolean(process.env.AGUA_A1_PFX_BASE64 || process.env.AGUA_A1_PFX_PATH)
    && Boolean(process.env.AGUA_A1_SENHA);
}

function opcoesTls() {
  if (!certificadoConfigurado()) {
    throw new FiscalPendenteError(
      'Certificado A1 não configurado no servidor (AGUA_A1_PFX_BASE64/AGUA_A1_PFX_PATH + AGUA_A1_SENHA). Modo simulação local/homologação pendente.',
      'CERTIFICADO_AUSENTE',
    );
  }
  const pfx = process.env.AGUA_A1_PFX_BASE64
    ? Buffer.from(process.env.AGUA_A1_PFX_BASE64, 'base64')
    : fs.readFileSync(process.env.AGUA_A1_PFX_PATH);
  return { pfx, passphrase: process.env.AGUA_A1_SENHA, minVersion: 'TLSv1.2' };
}

let assinadorExterno = null;
function configurarAssinador(fn) { assinadorExterno = fn; }

function assinarXmlNFe(xml) {
  if (assinadorExterno) return assinadorExterno(xml);
  throw new FiscalPendenteError(
    'Assinatura XMLDSig pendente de biblioteca auditada/aprovada. XML montado e guardado; nenhuma autorização foi simulada.',
    'ASSINADOR_PENDENTE',
  );
}

function envelopeSoap(servico, dadosMsg) {
  return `<?xml version="1.0" encoding="UTF-8"?>`
    + `<soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">`
    + `<soap12:Body><nfeDadosMsg xmlns="http://www.portalfiscal.inf.br/nfe/wsdl/${servico}">${dadosMsg}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;
}

function postSoap(url, servico, dadosMsg, timeoutMs = 30000) {
  const corpo = envelopeSoap(servico, dadosMsg);
  const tls = opcoesTls();
  return new Promise((resolve, reject) => {
    const req = https.request(url, {
      method: 'POST',
      ...tls,
      headers: {
        'Content-Type': `application/soap+xml; charset=utf-8; action="http://www.portalfiscal.inf.br/nfe/wsdl/${servico}/nfeDadosMsg"`,
        'Content-Length': Buffer.byteLength(corpo),
      },
      timeout: timeoutMs,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('timeout', () => req.destroy(new FiscalPendenteError('Tempo esgotado falando com a SEFAZ-SP.', 'REDE_SEFAZ')));
    req.on('error', (e) => reject(e instanceof FiscalPendenteError ? e
      : new FiscalPendenteError(`Falha de rede/mTLS com a SEFAZ-SP: ${e.message}`, 'REDE_SEFAZ')));
    req.write(corpo);
    req.end();
  });
}

const tpAmb = (ambiente) => (ambiente === 'producao' ? 1 : 2);
const extrair = (xml, tagNome) => {
  const m = String(xml).match(new RegExp(`<${tagNome}>([\\s\\S]*?)</${tagNome}>`));
  return m ? m[1].trim() : '';
};

async function statusServico(ambiente = 'homologacao') {
  const dados = `<consStatServ xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><tpAmb>${tpAmb(ambiente)}</tpAmb><cUF>35</cUF><xServ>STATUS</xServ></consStatServ>`;
  const { body } = await postSoap(ENDPOINTS[ambiente].status, 'NFeStatusServico4', dados);
  return { cStat: extrair(body, 'cStat'), xMotivo: extrair(body, 'xMotivo'), xmlRetorno: body };
}

/**
 * Autorização SÍNCRONA por nota (indSinc=1). A NT 2023.002 v1.02 extingue a
 * autorização assíncrona (homologação até 01/02/2027, produção 05/04/2027);
 * o "lote" do PDV é a fila interna processada sequencialmente, uma nota por chamada.
 */
async function autorizarNFe(xmlSemAssinatura, ambiente = 'homologacao') {
  const xmlAssinado = assinarXmlNFe(xmlSemAssinatura);
  const dados = `<enviNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><idLote>1</idLote><indSinc>1</indSinc>${xmlAssinado.replace(/^<\?xml[^>]*\?>/, '')}</enviNFe>`;
  const { body } = await postSoap(ENDPOINTS[ambiente].autorizacao, 'NFeAutorizacao4', dados);
  const cStat = extrair(body, 'cStat');
  return {
    cStat,
    xMotivo: extrair(body, 'xMotivo'),
    protocolo: extrair(body, 'nProt'),
    autorizada: cStat === '100',
    xmlRetorno: body,
  };
}

async function consultarProtocolo(chaveAcesso, ambiente = 'homologacao') {
  const dados = `<consSitNFe xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><tpAmb>${tpAmb(ambiente)}</tpAmb><xServ>CONSULTAR</xServ><chNFe>${chaveAcesso}</chNFe></consSitNFe>`;
  const { body } = await postSoap(ENDPOINTS[ambiente].consultaProtocolo, 'NFeConsultaProtocolo4', dados);
  return { cStat: extrair(body, 'cStat'), xMotivo: extrair(body, 'xMotivo'), protocolo: extrair(body, 'nProt'), xmlRetorno: body };
}

/** Cancelamento via evento 110111 (NFeRecepcaoEvento4). Exige XML do evento assinado. */
async function cancelarNFe({ chaveAcesso, protocolo, justificativa, cnpj, ambiente = 'homologacao' }) {
  if (!justificativa || justificativa.trim().length < 15) {
    throw new FiscalPendenteError('Justificativa de cancelamento precisa de pelo menos 15 caracteres.', 'JUSTIFICATIVA_CURTA');
  }
  const dh = new Date().toISOString().replace(/\.\d{3}Z$/, '-03:00');
  const evento = `<envEvento xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.00"><idLote>1</idLote>`
    + `<evento versao="1.00"><infEvento Id="ID110111${chaveAcesso}01"><cOrgao>35</cOrgao>`
    + `<tpAmb>${tpAmb(ambiente)}</tpAmb><CNPJ>${String(cnpj).replace(/\D/g, '')}</CNPJ><chNFe>${chaveAcesso}</chNFe>`
    + `<dhEvento>${dh}</dhEvento><tpEvento>110111</tpEvento><nSeqEvento>1</nSeqEvento><verEvento>1.00</verEvento>`
    + `<detEvento versao="1.00"><descEvento>Cancelamento</descEvento><nProt>${protocolo}</nProt>`
    + `<xJust>${justificativa.trim()}</xJust></detEvento></infEvento></evento></envEvento>`;
  const eventoAssinado = assinarXmlNFe(evento);
  const { body } = await postSoap(ENDPOINTS[ambiente].recepcaoEvento, 'NFeRecepcaoEvento4', eventoAssinado);
  return { cStat: extrair(body, 'cStat'), xMotivo: extrair(body, 'xMotivo'), xmlRetorno: body };
}

/** Consulta cadastro de contribuinte (validar IE de cliente PJ em SP). */
async function consultarCadastro({ documento, ambiente = 'homologacao' }) {
  const doc = String(documento).replace(/\D/g, '');
  const tagDoc = doc.length === 14 ? `<CNPJ>${doc}</CNPJ>` : `<CPF>${doc}</CPF>`;
  const dados = `<ConsCad xmlns="http://www.portalfiscal.inf.br/nfe" versao="2.00"><infCons><xServ>CONS-CAD</xServ><UF>SP</UF>${tagDoc}</infCons></ConsCad>`;
  const { body } = await postSoap(ENDPOINTS[ambiente].consultaCadastro, 'CadConsultaCadastro4', dados);
  return { cStat: extrair(body, 'cStat'), xMotivo: extrair(body, 'xMotivo'), ie: extrair(body, 'IE'), nome: extrair(body, 'xNome'), xmlRetorno: body };
}

/**
 * Distribuição DF-e (Ambiente Nacional): busca XMLs de compra emitidos contra
 * o CNPJ do depósito, por NSU. XML completo só após manifestação do
 * destinatário (ciência/confirmação). Estrutura pronta; exige A1 do destinatário.
 */
async function distribuicaoDfe({ cnpj, ultimoNsu = '0', ambiente = 'homologacao' }) {
  const url = ambiente === 'producao' ? ENDPOINTS.distDfeProducao : ENDPOINTS.distDfeHomologacao;
  const dados = `<distDFeInt xmlns="http://www.portalfiscal.inf.br/nfe" versao="1.01"><tpAmb>${tpAmb(ambiente)}</tpAmb>`
    + `<cUFAutor>35</cUFAutor><CNPJ>${String(cnpj).replace(/\D/g, '')}</CNPJ>`
    + `<distNSU><ultNSU>${String(ultimoNsu).padStart(15, '0')}</ultNSU></distNSU></distDFeInt>`;
  const { body } = await postSoap(url, 'NFeDistribuicaoDFe', dados);
  return { cStat: extrair(body, 'cStat'), xMotivo: extrair(body, 'xMotivo'), ultNSU: extrair(body, 'ultNSU'), maxNSU: extrair(body, 'maxNSU'), xmlRetorno: body };
}

function diagnostico() {
  return {
    certificadoConfigurado: certificadoConfigurado(),
    assinadorConfigurado: Boolean(assinadorExterno),
    modo: certificadoConfigurado() && assinadorExterno ? 'emissao_real' : 'simulacao_local_homologacao_pendente',
    pendencias: [
      ...(!certificadoConfigurado() ? ['Certificado A1 do CNPJ em cofre do servidor (env AGUA_A1_*)'] : []),
      ...(!assinadorExterno ? ['Biblioteca de assinatura XMLDSig auditada/aprovada'] : []),
      'IE ativa no Cadesp e credenciamento voluntário MEI na SEFAZ-SP (conta do cliente)',
    ],
  };
}

module.exports = {
  ENDPOINTS, FiscalPendenteError, certificadoConfigurado, configurarAssinador,
  assinarXmlNFe, statusServico, autorizarNFe, consultarProtocolo, cancelarNFe,
  consultarCadastro, distribuicaoDfe, diagnostico,
};
