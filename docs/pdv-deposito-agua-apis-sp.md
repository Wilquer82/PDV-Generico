# PDV Depósito de Água — análise das APIs de São Paulo e desenho fiscal

Branch: `feature/pdv-deposito-agua` (Wilquer82/PDV-Generico). Sistema completo para
verificação local. **Sem merge, sem deploy**: Render e banco vêm depois, em outra conta.

## A dor que o sistema resolve

O pequeno revendedor de água mineral faz a conta de cabeça/papel ("conta de padaria"):
abate custos e tenta adivinhar quanto pode tirar. O coração do sistema **não é caixa** —
é substituir essa conta por número confiável em linguagem do dono. A tela principal
responde de cara, sem jargão contábil:

- **Quanto entrou** (vendas do mês);
- **Quanto é custo** (compra + contas fixas, e o custo de cada galão);
- **Quanto é imposto/reserva** (DAS + o que falta guardar para o giro);
- **Pode tirar** (pró-labore máximo seguro, sem quebrar o capital de giro);
- **Precisa ficar no caixa** (capital de giro: estoque + fiado + vasilhames na rua
  − prazo do fornecedor).

Sem DRE. Termos técnicos aparecem ao lado dos termos do dono, nunca no lugar deles.

## Caminhos oficiais de emissão em SP (análise)

### 1. Nota Fiscal Fácil (NFF) — fallback manual, sem API
Aplicativo gratuito da SEFAZ-SP para MEI emitir NF-e/NFC-e sem certificado digital,
com login gov.br. **Não tem API de integração**: serve como plano B manual do dono,
não como motor do sistema. Quem promete "automação 100% grátis" via NFF está vendendo
o que não existe.

### 2. NF-e modelo 55 por webservice direto da SEFAZ-SP — caminho do sistema
- Webservices 4.00 oficiais, sem taxa por nota e sem API paga:
  - Homologação: `https://homologacao.nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx`
    (e serviços irmãos: `nfestatusservico4`, `nfeconsultaprotocolo4`,
    `nferecepcaoevento4`, `cadconsultacadastro4`, `nferetautorizacao4`)
  - Produção: `https://nfe.fazenda.sp.gov.br/ws/nfeautorizacao4.asmx`
- SOAP 1.2 com **mTLS**: o certificado A1 ICP-Brasil do CNPJ do cliente autentica a
  conexão e assina o XML (XMLDSig). Certificado e senha moram **só no cofre/env do
  servidor** (`AGUA_A1_PFX_BASE64`/`AGUA_A1_PFX_PATH` + `AGUA_A1_SENHA`), nunca no
  front-end, nunca no banco, nunca no Git.
- Pré-requisitos do cliente: **IE ativa no Cadesp** e **credenciamento voluntário MEI**
  na SEFAZ-SP (o MEI não é credenciado de ofício). O credenciamento libera primeiro o
  ambiente de testes/homologação e depois produção; pode levar até 24h para valer.
- Contingência: SEFAZ Virtual Ambiente Nacional (SVC-AN) prevista na arquitetura
  (`hom.svc.fazenda.gov.br` / `www.svc.fazenda.gov.br`).

### 3. NFC-e modelo 65 — fase 2 (balcão)
Venda presencial a consumidor final por sistema próprio exige credenciamento no Portal
da NFC-e + CSC (código de segurança) + certificado. Como a regra 2027 permite documento
consolidado mensal para pessoa física e o depósito vende majoritariamente por entrega,
a v1 emite NF-e 55 (empresa) + consolidado PF. NFC-e entra se o balcão pedir.

### 4. Distribuição DF-e (Ambiente Nacional) — entrada automática de compras
Serviço oficial que entrega, por NSU, os XMLs de NF-e emitidos **contra** o CNPJ do
depósito. Primeiro chega o resumo; o XML completo só é liberado após a **manifestação
do destinatário** (ciência/confirmação). Janela de 90 dias. Exige o A1 do destinatário.
Estrutura pronta em `utils/sefazSp.js` (`distribuicaoDfe`) e na rota
`POST /api/agua/fiscal/distdfe/sincronizar`; enquanto não há certificado, o cadastro
por nota funciona pelo **upload do XML** da compra.

### 5. Consulta cadastro de contribuinte
Valida IE de cliente empresa em SP (`CadConsultaCadastro4`), via
`POST /api/agua/fiscal/consultar-cadastro`.

## Fluxo fiscal do sistema (lote interno, autorização síncrona)

1. Venda para **empresa (PJ)** → documento NF-e 55 individual na fila fiscal.
2. Venda para **pessoa física (PF)** → acumula no documento **consolidado mensal**
   da competência (regra 2027; PF sem CNPJ não precisa de nota por venda).
3. "Processar lote" percorre a fila **sequencialmente, uma nota por chamada**, com
   autorização **síncrona** (`indSinc=1`). A NT 2023.002 v1.02 extingue a autorização
   assíncrona: homologação até 01/02/2027, produção em 05/04/2027. "Em lote" aqui é a
   fila interna do PDV, não lote assíncrono na SEFAZ.
4. Status por documento: `pendente`, `autorizada`, `rejeitada`, `contingencia`
   (falha de rede), `cancelada` (evento 110111 via `NFeRecepcaoEvento4`). Retry é
   reprocessar o lote; tentativas ficam registradas.
5. **Numeração disciplinada**: o pedido de inutilização foi desligado em SP a partir
   de novembro/2026. Por isso o número real só é alocado no momento do envio à SEFAZ,
   e a simulação local usa `numeroSimulado` separado — simular nunca queima número real.
6. XML montado e guardado por documento, com download de XML e prévia DANFE
   (rotulada sem valor fiscal enquanto não há autorização).

## Parametrização fiscal sem hardcode cego

Água mineral (NCM 2201.10.00) é mercadoria sujeita a ICMS-ST em SP (bebidas, art. 293
do RICMS/SP). O perfil de venda é **lido da nota de compra** no cadastro por XML:

- Comprou com ST já retida (CFOP de compra terminado em 405 ou CST 60) → revenda
  sugerida **CFOP 5405 / CSOSN 500** (contribuinte substituído).
- Sem ST na compra → **CFOP 5102 / CSOSN 102**.

A sugestão é editável por produto e há campo `perfilFiscalValidadoContador`: depois que
o contador valida, importações seguintes não sobrescrevem o perfil. MEI é dispensado
de destacar CBS/IBS na nota (DAS fixo em 2027: CBS R$ 0,994 + IBS R$ 0,006 dentro do
DAS) — o XML gerado não traz grupo IBS/CBS. O impacto da reforma vem no custo do
fornecedor (água fora da cesta básica e da redução de 60%), e o simulador de preço da
tela Financeiro recalcula o preço com o custo novo.

## Limites honestos (o que é real × o que depende de terceiros)

| Parte | Estado |
|---|---|
| Dashboard, venda/entrega, vasilhame, estoque, fiado, financeiro simples | Real, com testes das regras |
| Cadastro/entrada por upload de XML de compra | Real (parse com proteção anti-XXE) |
| Montagem do XML NF-e 55 (leiaute 4.00), fila em lote, status, retry, cancelamento local, guarda e download de XML | Real |
| Transporte SOAP/mTLS para os webservices SP (status, autorização, consulta, evento, cadastro, DistDFe) | Implementado; só fala com a SEFAZ com A1 configurado |
| Assinatura XMLDSig | **Pendente**: as dependências atuais do repo não incluem biblioteca de assinatura XML auditada. Módulo isolado em `utils/sefazSp.js` (`assinarXmlNFe`/`configurarAssinador`); nenhuma lib nova foi instalada sem auditoria e nenhuma autorização é simulada |
| Teste real em homologação SEFAZ-SP | **Não fecha sem** CNPJ de comércio + IE ativa no Cadesp + credenciamento voluntário + certificado A1. Sem isso, o modo é "simulação local/homologação pendente", rotulado na tela |
| Nota Fiscal Fácil | Fallback manual do dono, sem integração |
| NFC-e balcão, manifestação do destinatário automática, DANFE oficial em PDF | Fase 2 |

## Como verificar localmente

Demonstração (sem backend, dados fictícios de depósito pequeno, galão a R$ 13):

```bash
cd front-end
npm install
VITE_DEMO_MODE=true npm run dev
# abrir http://localhost:5173/agua
```

Sistema completo com API e banco (ambiente do cliente, depois):

```bash
cd back-end && npm install
# criar back-end/.env a partir de .env.example (MONGO_URI, ADMIN_PASSWORD 12+)
npm start
cd ../front-end && npm install && npm run dev
# login normal do PDV, menu Gestão -> Depósito de Água (/agua)
```

Testes das regras críticas:

```bash
node --test back-end/test/agua.test.js
```

## Fontes oficiais

- SEFAZ-SP, credenciamento NF-e: https://www.fazenda.sp.gov.br/nfe/credenciamento.asp
- SEFAZ-SP, emissor NF-e e requisitos: https://www.fazenda.sp.gov.br/nfe/emissor.asp
- Portal SEFAZ-SP, URLs dos webservices NF-e: https://portal.fazenda.sp.gov.br/servicos/nfe/Paginas/URL-WEBSERVICES.aspx
- Portal SEFAZ-SP, webservices NFC-e: https://portal.fazenda.sp.gov.br/servicos/nfce/Paginas/WebServices.aspx
- Portal de Serviços SP, credenciamento voluntário NF-e (MEI): https://servicos.sp.gov.br/fcarta/61E12444-9765-4974-9D98-11CF77E6FE95
- Agência SP, Nota Fiscal Fácil para MEI: https://www.agenciasp.sp.gov.br/desenvolvimento/com-implantacao-da-nota-fiscal-facil-governo-de-sp-simplifica-a-emissao-de-documentos/

## Arquitetura: núcleo genérico + módulos verticais (white label modular multi-tenant)

Direção de Wilquer (18/12/2026): **não é sistema só de galão de água**. É o sistema
simples para o pequeno comércio/MEI sair do caderninho, com a água como primeiro
módulo vertical.

- **Núcleo genérico (sempre ligado):** poucos produtos, venda/entrega em poucos
  toques, estoque, clientes PF/PJ, fiado, custos fixos, conta do mês em linguagem
  simples (quanto entrou, quanto é custo, imposto/reserva, pode tirar sem quebrar
  o giro), fila fiscal do MEI e importação inicial do caderninho.
- **Módulos ligáveis/desligáveis por tenant** (feature flags no cadastro da empresa,
  menu e rotas respeitam): `aguaVasilhame` (troca de galão cheio/vazio e saldo de
  vasilhame por cliente), `fiscalNfe`, `fiado`, `entrega`. Outros verticais plugam
  como módulo novo sem reescrever o núcleo.
- **Uma API central, vários vendedores:** cada loja é um tenant com login próprio
  (dono = `tenant_admin`, equipe = `operador`/`gerente`). O tenant é resolvido pelo
  login/empresa e **todas** as consultas são isoladas por `tenantId`
  (`utils/tenantSchema` + `middleware/exigirTenant`), com teste automatizado de
  vazamento entre tenants (`tests/integration/aguaTenant.test.js`).
- **Admin Fox Tail separado:** papel `admin_plataforma` provisiona a loja em
  `/api/agua-plataforma/tenants` escolhendo marca e módulos, e **não** acessa dado
  operacional da loja pelas rotas do dono.
- **Banco por tenant:** padrão real hoje é isolamento **lógico** no Mongo central
  (mais barato de operar: um banco, um backup, uma migração). A camada
  `utils/tenantDb.js` está preparada para banco **físico** por cliente: basta a
  connection string no cofre/env (`TENANT_DB_<SLUG>_URI`) para o tenant ser roteado
  a uma conexão própria na mesma API central. Banco físico compensa quando o cliente
  exige dado fora da base compartilhada, volume alto ou backup/restauração
  individual; custa uma conexão e uma rotina de backup/migração por cliente.
  Nenhum banco de produção é criado por este código — provisionar é a etapa
  Render/banco, em outra conta.
- **Sair do caderninho como implantação:** aba própria com importação assistida de
  clientes, fiado aberto, estoque inicial e custos fixos (colar de planilha/anotação,
  um por linha), com **conferência antes de gravar** — erro de linha aparece e nada
  é gravado até confirmar.

### White label: o que já existia × o que foi adicionado

Já existia na base (WHITE_LABEL.md P2/P4): branding configurável no build
(`VITE_APP_*`), tela Aparência, modelo `Configuracoes.branding` e
`GET/PUT /api/configuracoes/branding` com prioridade override local → servidor → build.
Limite: era **uma marca por instalação** (documento único `principal`).

Adicionado nesta branch: **branding por tenant servido pela API central** conforme a
empresa do login — cada vendedor vê a própria marca (nome, cor, logo) sem build
separado. `Configuracoes` virou documento por tenant, o branding público resolve por
`?loja=slug` para a tela de login, o manifest PWA instalável sai com a marca da loja
(`/api/agua-plataforma/manifest?loja=slug`) e o provisionamento Fox Tail grava marca
+ módulos na criação da loja.

### Mobile-first de verdade

Maquininha smart parece celular, mas não é: manipular é complicado e o dono não tem
o controle à mão. O produto é o **celular do dono e do entregador na rua**: PWA
instalável com a marca da loja, telas utilizáveis em ~390px, alvos de toque grandes
(mín. 48px), venda/entrega em poucos toques com uma mão e botão principal grande.
Gestão, fiado, vasilhame, pró-labore e fiscal vivem no celular; a maquininha só
cobra o cartão quando precisar, sem hardware da operadora como dependência.

## Roadmap futuro (registrado, NÃO implementado nesta branch)

Mercadinho e padaria pequena só **depois** de provar a emissão fiscal no pequeno de
poucos produtos. A concorrência legada (tipo SG Master/SGBR) já cobre NFC-e,
lote/validade, TEF/POS, DRE/curva ABC e caixa offline com computador, leitor e
impressora — entrar por aí agora seria brigar no terreno dela. A estratégia é entrar
pelo pequeno, provar a nota, e só então modular:

- validade/lote e controle de perecíveis;
- balança/etiqueta (produto por peso);
- NFC-e de balcão (modelo 65, com CSC) e produção de padaria (receita/ficha);
- TEF/POS integrado, se o cliente pedir.

Diferencial a preservar no desenho em qualquer vertical: **celular do dono sem
hardware dedicado, implantação remota acompanhada, linguagem simples de
pró-labore/giro e a Muse do cliente** operando junto. Nada disso foi implementado
nesta branch, de propósito, para não inflar a entrega.
