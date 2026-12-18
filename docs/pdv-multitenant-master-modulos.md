# PDV multitenant configurável pelo Master — catálogo de módulos

Desenho definido por Wilquer em 18/12/2026: *"fiz a venda, vou abrir a tela
do Master pra configurar o PDV daquele cliente, o que vai entrar, o que não
vai entrar, usando esses [PDVs] como exemplo que eles são mais completos,
quais são os módulos ativáveis, não ativáveis, o que um é dependente do
outro"*.

Uma plataforma só (nasce no `Wilquer82/PDV-Generico`, branch
`feature/pdv-deposito-agua`). Quem monta a cara de cada cliente é o Master
(Wilquer/Fox Tail). O tenant **não** liga/desliga módulo; no máximo liga ou
desliga um widget auxiliar que o Master já liberou.

## Inventário das bases (somente leitura, conferido no código)

### willplacetech/PDV-Cafe — Sabor de Abraço (produção intocável)

PDV de alimentação completo. Front: `PDV`, `Comandas`, `Mesas`,
`MesasCadastro`, `Kitchen` (cozinha), `Production`, `FichasTecnicas`,
`Purchases` (compras), `Entregas`, `DeliveryAdmin/Entregador/Entry`,
`RastreioEntrega`, `Caixa`, `Financeiro`, `Dashboard`, `Auditoria`,
`ContasReceber`, `Customers`, `Products`, `Users`, `PaymentSettings`,
`Configuracoes`, componentes de impressão (`Impressao/ImpressoraManager`).
Back: rotas `comandas`, `mesas`, `orders`, `delivery`, `production`,
`insumos`, `receitas`, `purchases`, `estoque`, `caixa`, `contabil`,
`despesas`, `fiscal`, `auditoria`, `customers`, `products`, `auth`;
modelos `Comanda`, `Order`, `PedidoEntrega`, `Entregador`, `Recipe`,
`Production`, `Purchase`, `StockMovement`, `Tenant`, `User` etc.
Nada aqui foi alterado; a branch `feature/pwa-offline-sincronizacao` é
produção e continua intocável. O que esta base **não** tem: fila fiscal MEI
em lote via API SEFAZ-SP, água/vasilhame, conta do mês sem papel,
auxiliares de custo de energia, tela Master de módulos.

### Wilquer82/PDV-Generico — onde a plataforma nasce

Fork genérico do PDV-Cafe (sem visual do Sabor) + vertical comércio
simples/MEI desta branch: tenant com isolamento por `tenantId`, branding por
loja, provisionamento `admin_plataforma` (`/api/agua-plataforma`), núcleo
anti-caderninho (conta do mês, venda/entrega, estoque, fiado, importação do
caderninho), água/vasilhame, fila fiscal em lote (PJ NF-e 55, PF consolidado
mensal, adaptador SEFAZ-SP), compras por XML da NF-e, cardápio digital
(`CardapioHub/Canal/Delivery/AutoAtendimento`), reservas
(`Reservas/Reserva/CheckInReserva`) — cardápio e reservas **não** existem no
PDV-Cafe nem no PDV-Simples, são desta base. Também herdou comandas, mesas,
cozinha, produção/fichas, delivery, caixa, DRE/financeiro, auditoria,
usuários, impressoras e pagamentos.

### Wilquer82/PDV-Simples — fork do PDV do Mercado Nascimento

Venda direta de mercado. Front: `PDV` (pedido direto com comprovante, sem
comanda), `Orders` (acompanhamento de pedidos), `Products`, `Customers`,
`ContasReceber` (fiado), `Dashboard`, `Users`, `Login`. Back: `auth`,
`customers`, `dashboard`, `orders`, `products`; modelos `Customer`,
`Order`, `Product`, `User`. **Não encontrado nesta base:** comandas, mesas,
cozinha, produção/insumos, delivery com entregador, cardápio digital,
reservas, compras por XML, notas fiscais, impressoras (só comprovante na
tela), auxiliares de custo.

### Não encontrado em nenhuma base (novo nesta entrega)

- Auxiliares/widgets de custo com cálculo de energia de equipamento
  (fritadeira, geladeira, estufa) entrando nos custos do mês.
- Catálogo de módulos com dependências validadas e modelos prontos por tipo
  de comércio, montados pelo Master.

## Núcleo — não desativável (nem pelo Master)

| Item | O que é |
|---|---|
| Login e loja (tenant) | Cada cliente entra na própria loja, com a própria marca |
| Produtos | Cadastro simples do que a loja vende |
| Venda | Registrar a venda em poucos toques |
| **Acompanhamento de vendas** | Vendas de hoje, o que falta entregar, fiado vencendo, detalhe e cancelar. **Nunca some** (correção de Wilquer: a cara enxuta tinha tirado demais) |
| Clientes | Quem compra, telefone e endereço |
| Estoque básico | Quanto tem, quanto acabou |
| Dinheiro do mês | Conta sem papel: entrou, custo, imposto/reserva, quanto pode tirar |
| Configurações da loja | Dados da loja e preferências do dono |

## Módulos ativáveis pelo Master

| Módulo | Em linguagem simples | Origem | Depende de |
|---|---|---|---|
| Pedido direto com comprovante | Tirou o pedido, pagou, saiu o comprovante. Sem comanda | PDV-Simples + genérico | — |
| Comandas | Alimentação: pedido aberto, soma item, fecha depois | PDV-Cafe + genérico | — |
| Mesas | Cliente sentado, mapa de mesas | PDV-Cafe + genérico | Comandas |
| Reservas | Reserva de mesa/horário pelo cliente | Genérico | Mesas |
| Entrega própria | O dono entrega e marca no acompanhamento | Genérico (vertical água) | — |
| Delivery | Pedido com entregador até chegar | PDV-Cafe + genérico | Acompanhamento + clientes (núcleo) |
| Cardápio digital | Cardápio no celular do cliente | Genérico | Um de: pedido direto, comandas ou delivery |
| Cozinha | Tela de preparo | PDV-Cafe + genérico | Um de: comandas ou delivery |
| Estoque de insumos | Ingrediente/material que vira produto | PDV-Cafe + genérico | — |
| Produção própria | Ficha de custo + lançamento de produção (produto pronto não precisa) | PDV-Cafe + genérico | Estoque de insumos |
| Compras por XML | Entrada lendo o XML da nota do fornecedor | Genérico (água) + compras do PDV-Cafe | — |
| Fiado | Quem deve, vencimento, lembrete | PDV-Simples + genérico | — |
| Água e vasilhame | Troca cheio×vazio, saldo na casa do cliente | Genérico (vertical água) | — |
| Notas fiscais | PJ NF-e individual, PF consolidado mensal | Genérico (SEFAZ-SP) | — |
| Auxiliares de custo | Widgets: energia de fritadeira/geladeira/estufa no custo do mês | **Novo** | Dinheiro do mês (núcleo) |
| Usuários e permissões | Login da equipe | As três bases | — |
| Impressoras | Comprovante/pedido impresso | PDV-Cafe + genérico | — |
| Gestão avançada | Dashboard, DRE, caixa, auditoria | PDV-Cafe + genérico | — |

Regras de dependência (validadas no front e no servidor —
`front-end/src/config/modulosComercio.js` e
`back-end/utils/catalogoModulos.js`, mesmo catálogo):

- Ligar um módulo **liga as dependências junto, com aviso** (ligar Mesas
  liga Comandas; ligar Produção liga Insumos; ligar Cozinha sem comanda nem
  delivery liga Comandas).
- Desligar uma dependência **desliga os dependentes junto, com aviso**
  (desligar Comandas derruba Mesas e Reservas; Cozinha só cai se o Delivery
  também estiver desligado).
- Estado inválido **não salva**: o servidor fecha as dependências ao gravar
  e rejeita o que continuar inválido; rota de módulo desligado responde
  403 nomeado ("Módulo X não contratado para esta loja").
- Conflito conhecido: nenhum módulo exclui outro — pedido direto, comanda,
  mesa e delivery coexistem no mesmo tenant (restaurante usa todos). O que
  muda é só a cara: módulo desligado some do menu e da rota.

## Modelos prontos (Master escolhe, depois ajusta)

| Modelo | Entra além do núcleo |
|---|---|
| Comércio simples | Pedido direto + comprovante, fiado |
| Depósito de água | Pedido direto, água/vasilhame, entrega própria, fiado, notas fiscais, compras por XML |
| Espetaria / lanchonete | Pedido direto, comandas, mesas, insumos, produção própria, auxiliares de custo, fiado |
| Restaurante completo | Pedido direto, comandas, mesas, reservas, delivery, cardápio, cozinha, insumos, produção, compras XML, fiado, notas, auxiliares, usuários, impressoras, gestão avançada |
| Mercado | Pedido direto, compras XML, notas fiscais, fiado, usuários, impressoras, gestão avançada |

## Como o fluxo Master funciona, passo a passo

1. Wilquer vendeu. Abre a **tela Master** com o login master dele
   (`admin_plataforma`, provisionado por variável de ambiente no servidor —
   nenhuma senha real no código, no chat ou na demo; na demonstração o
   acesso é rotulado e o estado fica na sessão da aba).
2. **Nova loja**: nome, dono, cor da marca e **modelo pronto** pelo tipo de
   comércio.
3. Ajusta **módulo a módulo**: cada um diz "Entra / Não entra", com a
   descrição simples e do que depende. Dependência entra/cai junto, com
   aviso na tela.
4. Confere a **prévia do menu que o cliente vai ver** (núcleo sempre lá,
   acompanhamento de vendas incluído).
5. **Salvar** grava no tenant (`POST/PATCH /api/agua-plataforma/tenants`,
   só `admin_plataforma`). Menu e rotas do cliente respeitam na hora.
6. O cliente entra e vê só a cara dele. Em Configurações ele **vê** o que
   entra/não entra (somente leitura); para mudar, fala com a Fox Tail. Se o
   Master liberou auxiliares de custo, o dono pode ligar/desligar o widget
   de energia e cadastrar os equipamentos dele.

## Auxiliar de energia (exemplo conferido à mão)

Fritadeira elétrica de 3.000 W, ligada 6h/dia, 26 dias/mês, tarifa
R$ 0,85/kWh: 3 kW × 6h × 26 = **468 kWh/mês = R$ 397,80/mês**. Esse valor
soma nas contas fixas e na conta do mês, com rateio opcional por venda
(custo do mês ÷ vendas do mês). Geladeira, estufa, freezer e forno vêm como
sugestões de cadastro; potência, horas, dias e tarifa são editáveis.

## Limites honestos

- Demonstração é front-only (dados fictícios na sessão); sistema completo
  com banco continua para depois, em outra conta Render, sem merge na main.
- Emissão fiscal real segue dependendo de IE ativa, credenciamento
  SEFAZ-SP, certificado A1 em cofre e biblioteca de assinatura auditada.
- Banco físico por tenant continua só preparado (camada `tenantDb`); o
  isolamento atual é lógico por `tenantId`, com teste de vazamento.
