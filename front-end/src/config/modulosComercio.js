/**
 * Catálogo unificado de módulos — multitenant configurável pelo Master.
 *
 * Quem monta o PDV de cada cliente é o Master (Wilquer/Fox Tail), na tela
 * Master: cria o tenant, escolhe um modelo pronto e ajusta módulo a módulo.
 * O tenant NÃO liga/desliga módulo — ele recebe a cara pronta. No máximo,
 * liga/desliga widgets auxiliares que o Master já liberou.
 *
 * Núcleo (NÃO desativável, nem pelo Master): login/tenant, produtos, venda,
 * ACOMPANHAMENTO DE VENDAS (vendas de hoje, pendentes de entrega, fiado
 * vencendo, detalhe/cancelar), clientes, estoque básico, dinheiro do mês
 * (conta sem papel) e configurações do tenant.
 *
 * Dependências validadas aqui (front) e no servidor
 * (back-end/utils/catalogoModulos.js, mesmo catálogo): ligar um módulo liga
 * as dependências com aviso; desligar uma dependência desliga os dependentes
 * com aviso; estado inválido não salva.
 */
export const NUCLEO = [
  { id: 'loginTenant', label: 'Login e loja (tenant)', descricao: 'Cada cliente entra na própria loja, com a própria marca.' },
  { id: 'produtos', label: 'Produtos', descricao: 'Cadastro simples do que a loja vende.' },
  { id: 'venda', label: 'Venda', descricao: 'Registrar a venda em poucos toques.' },
  { id: 'acompanhamentoVendas', label: 'Acompanhamento de vendas', descricao: 'Vendas de hoje, o que falta entregar, fiado vencendo e detalhe de cada venda. Nunca some.' },
  { id: 'clientes', label: 'Clientes', descricao: 'Quem compra, telefone e endereço.' },
  { id: 'estoqueBasico', label: 'Estoque básico', descricao: 'Quanto tem, quanto acabou.' },
  { id: 'dinheiroDoMes', label: 'Dinheiro do mês', descricao: 'A conta do mês sem papel: entrou, custo, imposto/reserva e quanto pode tirar.' },
  { id: 'configuracoesTenant', label: 'Configurações da loja', descricao: 'Dados da loja e preferências do dono.' },
];

/**
 * Módulos ativáveis pelo Master.
 * - dependencias: todos precisam estar ligados (AND).
 * - dependenciasAlternativas: pelo menos um de cada grupo (OR); ao ligar o
 *   módulo sem nenhum ligado, o primeiro do grupo é ligado junto.
 * - origem: base onde a função existe de verdade no código.
 * - padraoEnxuto: padrão do comércio simples/depósito (demo atual).
 */
export const CATALOGO_MODULOS = [
  { id: 'pedidoDireto', label: 'Pedido direto com comprovante', descricao: 'Tirou o pedido, pagou, saiu o comprovante. Sem comanda.', origem: 'PDV-Simples (Mercado Nascimento) e PDV genérico', dependencias: [], padraoEnxuto: true },
  { id: 'comandas', label: 'Comandas', descricao: 'Alimentação: pedido fica aberto, soma item e fecha depois.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: [], padraoEnxuto: false },
  { id: 'mesas', label: 'Mesas', descricao: 'Para quem atende cliente sentado, com mapa de mesas.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: ['comandas'], padraoEnxuto: false },
  { id: 'reservas', label: 'Reservas', descricao: 'Reserva de mesa ou horário pelo cliente.', origem: 'PDV genérico', dependencias: ['mesas'], padraoEnxuto: false },
  { id: 'entrega', label: 'Entrega própria', descricao: 'O dono entrega na casa do cliente e marca no acompanhamento.', origem: 'PDV genérico (vertical água)', dependencias: [], padraoEnxuto: true },
  { id: 'delivery', label: 'Delivery', descricao: 'Pedidos para entregar, com entregador e acompanhamento até chegar.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: [], dependenciasNucleo: ['acompanhamentoVendas', 'clientes'], padraoEnxuto: false },
  { id: 'cardapio', label: 'Cardápio digital', descricao: 'Cardápio no celular do cliente, por mesa ou para pedido.', origem: 'PDV genérico', dependencias: [], dependenciasAlternativas: [['pedidoDireto', 'comandas', 'delivery']], padraoEnxuto: false },
  { id: 'cozinha', label: 'Cozinha', descricao: 'Tela de preparo para quem monta o pedido na cozinha.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: [], dependenciasAlternativas: [['comandas', 'delivery']], padraoEnxuto: false },
  { id: 'insumos', label: 'Estoque de insumos', descricao: 'Ingrediente e material que viram produto.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: [], padraoEnxuto: false },
  { id: 'producao', label: 'Produção própria', descricao: 'Ficha de custo e lançamento de produção. Produto pronto não precisa.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: ['insumos'], padraoEnxuto: false },
  { id: 'comprasXml', label: 'Compras por XML', descricao: 'Entrada de mercadoria lendo o XML da nota do fornecedor.', origem: 'PDV genérico (vertical água) e compras do PDV-Cafe', dependencias: [], padraoEnxuto: false },
  { id: 'fiado', label: 'Fiado', descricao: 'Anotar quem deve, vencimento e lembrete de cobrança.', origem: 'PDV-Simples (contas a receber) e PDV genérico', dependencias: [], padraoEnxuto: true },
  { id: 'aguaVasilhame', label: 'Água e vasilhame', descricao: 'Troca de galão cheio por vazio e saldo de vasilhame na casa do cliente.', origem: 'PDV genérico (vertical água)', dependencias: [], padraoEnxuto: true },
  { id: 'fiscalNfe', label: 'Notas fiscais', descricao: 'Fila de notas: empresa com NF-e individual, pessoa física no consolidado do mês.', origem: 'PDV genérico (vertical água, APIs SEFAZ-SP)', dependencias: [], padraoEnxuto: true },
  { id: 'auxiliaresCusto', label: 'Auxiliares de custo', descricao: 'Widgets para o dono ter na mão: energia de fritadeira, geladeira e estufa entrando no custo do mês.', origem: 'Novo (não existia nas bases)', dependencias: [], dependenciasNucleo: ['dinheiroDoMes'], padraoEnxuto: false },
  { id: 'usuarios', label: 'Usuários e permissões', descricao: 'Login para equipe, cada um com seu acesso.', origem: 'PDV-Cafe, PDV genérico e PDV-Simples', dependencias: [], padraoEnxuto: false },
  { id: 'impressoras', label: 'Impressoras', descricao: 'Imprimir comprovante e pedido na impressora da loja.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: [], padraoEnxuto: false },
  { id: 'gestaoAvancada', label: 'Gestão avançada', descricao: 'Dashboard completo, DRE, caixa e auditoria.', origem: 'PDV-Cafe (Sabor de Abraço) e PDV genérico', dependencias: [], padraoEnxuto: false },
];

export const IDS_MODULOS = CATALOGO_MODULOS.map((m) => m.id);
const POR_ID = Object.fromEntries(CATALOGO_MODULOS.map((m) => [m.id, m]));

export const MODULOS_PADRAO_ENXUTO = Object.fromEntries(
  CATALOGO_MODULOS.map((m) => [m.id, m.padraoEnxuto]),
);

/** Modelos prontos que o Master escolhe ao criar o tenant. */
export const MODELOS_TENANT = [
  {
    id: 'comercio_simples', label: 'Comércio simples',
    descricao: 'Venda direta de poucos produtos, sem comanda. Ex.: espetaria de balcão, lojinha.',
    modulos: ['pedidoDireto', 'fiado'],
  },
  {
    id: 'deposito_agua', label: 'Depósito de água',
    descricao: 'Galão com troca de vasilhame, entrega própria, fiado e notas do MEI.',
    modulos: ['pedidoDireto', 'aguaVasilhame', 'entrega', 'fiado', 'fiscalNfe', 'comprasXml'],
  },
  {
    id: 'espetaria', label: 'Espetaria / lanchonete',
    descricao: 'Comanda e mesa, produção própria e custo de energia na mão.',
    modulos: ['pedidoDireto', 'comandas', 'mesas', 'insumos', 'producao', 'auxiliaresCusto', 'fiado'],
  },
  {
    id: 'restaurante', label: 'Restaurante completo',
    descricao: 'Salão, delivery, cozinha, cardápio, produção e gestão.',
    modulos: ['pedidoDireto', 'comandas', 'mesas', 'reservas', 'delivery', 'cardapio', 'cozinha', 'insumos', 'producao', 'comprasXml', 'fiado', 'fiscalNfe', 'auxiliaresCusto', 'usuarios', 'impressoras', 'gestaoAvancada'],
  },
  {
    id: 'mercado', label: 'Mercado',
    descricao: 'Venda direta com comprovante, entrada por XML, equipe e impressora.',
    modulos: ['pedidoDireto', 'comprasXml', 'fiscalNfe', 'fiado', 'usuarios', 'impressoras', 'gestaoAvancada'],
  },
];

export function modulosDoModelo(modeloId) {
  const modelo = MODELOS_TENANT.find((m) => m.id === modeloId);
  const base = Object.fromEntries(IDS_MODULOS.map((id) => [id, false]));
  if (modelo) modelo.modulos.forEach((id) => { base[id] = true; });
  return resolverDependencias(base).modulos;
}

/** Completa módulos ausentes com o padrão enxuto (comércio simples). */
export function normalizarModulos(gravados) {
  const base = { ...MODULOS_PADRAO_ENXUTO };
  if (gravados && typeof gravados === 'object') {
    for (const m of CATALOGO_MODULOS) {
      if (gravados[m.id] !== undefined) base[m.id] = Boolean(gravados[m.id]);
    }
  }
  return base;
}

export function moduloLigado(modulos, id) {
  if (!POR_ID[id]) return true; // núcleo
  return normalizarModulos(modulos)[id];
}

export function rotuloModulo(id) {
  return POR_ID[id]?.label || NUCLEO.find((n) => n.id === id)?.label || id;
}

/** Erros de dependência de um estado de módulos (vazio = válido). */
export function validarModulos(modulos) {
  const m = Object.fromEntries(IDS_MODULOS.map((id) => [id, Boolean(modulos?.[id])]));
  const erros = [];
  for (const modulo of CATALOGO_MODULOS) {
    if (!m[modulo.id]) continue;
    for (const dep of modulo.dependencias || []) {
      if (!m[dep]) erros.push(`${modulo.label} precisa de ${rotuloModulo(dep)} ligado.`);
    }
    for (const grupo of modulo.dependenciasAlternativas || []) {
      if (!grupo.some((dep) => m[dep])) {
        erros.push(`${modulo.label} precisa de um destes ligado: ${grupo.map(rotuloModulo).join(', ')}.`);
      }
    }
  }
  return erros;
}

/** Fecha as dependências ligando o que falta, até estabilizar. */
export function resolverDependencias(modulos) {
  const m = Object.fromEntries(IDS_MODULOS.map((id) => [id, Boolean(modulos?.[id])]));
  const ligadosJunto = [];
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const modulo of CATALOGO_MODULOS) {
      if (!m[modulo.id]) continue;
      const faltando = [
        ...(modulo.dependencias || []).filter((dep) => !m[dep]),
        ...(modulo.dependenciasAlternativas || [])
          .filter((grupo) => !grupo.some((dep) => m[dep]))
          .map((grupo) => grupo[0]),
      ];
      for (const dep of faltando) {
        m[dep] = true;
        ligadosJunto.push(dep);
        mudou = true;
      }
    }
  }
  return { modulos: m, ligadosJunto };
}

/**
 * Alterna um módulo do jeito da tela Master:
 * ligar puxa dependências; desligar derruba dependentes. Sempre válido.
 */
export function alternarModulo(modulos, id, ligar) {
  if (!POR_ID[id]) return { modulos: normalizarModulos(modulos), avisos: [] };
  const atual = Object.fromEntries(IDS_MODULOS.map((m) => [m, Boolean(modulos?.[m])]));
  if (ligar) {
    const { modulos: resolvidos, ligadosJunto } = resolverDependencias({ ...atual, [id]: true });
    return {
      modulos: resolvidos,
      avisos: ligadosJunto.map((dep) => `${rotuloModulo(dep)} foi ligado junto: ${rotuloModulo(id)} precisa dele.`),
    };
  }
  const m = { ...atual, [id]: false };
  const desligadosJunto = [];
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const modulo of CATALOGO_MODULOS) {
      if (!m[modulo.id] || modulo.id === id) continue;
      const quebrou = (modulo.dependencias || []).some((dep) => !m[dep])
        || (modulo.dependenciasAlternativas || []).some((grupo) => !grupo.some((dep) => m[dep]));
      if (quebrou) {
        m[modulo.id] = false;
        desligadosJunto.push(modulo.id);
        mudou = true;
      }
    }
  }
  return {
    modulos: m,
    avisos: desligadosJunto.map((dep) => `${rotuloModulo(dep)} foi desligado junto: ele depende de ${rotuloModulo(id)}.`),
  };
}

/** Rota do PDV genérico → módulo que a libera. */
export const MODULO_DA_ROTA = [
  ['/comandas', 'comandas'],
  ['/atendimento/mesas', 'mesas'],
  ['/cadastro/mesas', 'mesas'],
  ['/entregas', 'delivery'],
  ['/entregador', 'delivery'],
  ['/cardapio', 'cardapio'],
  ['/cozinha', 'cozinha'],
  ['/producao', 'producao'],
  ['/reservas', 'reservas'],
  ['/compras', 'comprasXml'],
  ['/usuarios', 'usuarios'],
  ['/ajustes/impressoras', 'impressoras'],
  ['/pdv', 'pedidoDireto'],
  ['/dashboard', 'gestaoAvancada'],
  ['/financeiro', 'gestaoAvancada'],
  ['/auditoria', 'gestaoAvancada'],
  ['/caixa', 'gestaoAvancada'],
  ['/contas-receber', 'gestaoAvancada'],
  ['/configuracoes/pagamentos', 'gestaoAvancada'],
  ['/configuracoes/aparencia', 'gestaoAvancada'],
  ['/produtos', 'gestaoAvancada'],
  ['/clientes', 'gestaoAvancada'],
];

export function moduloDaRota(pathname) {
  const achado = MODULO_DA_ROTA.find(([prefixo]) => pathname === prefixo || pathname.startsWith(`${prefixo}/`));
  return achado ? achado[1] : null;
}

/** Menu externo (gaveta) do cliente: Meu Comércio sempre + módulos ligados. */
export function menuEnxuto(modulos) {
  const m = normalizarModulos(modulos);
  const itens = [{ label: 'Meu Comércio', icon: '🏠', to: '/agua' }];
  if (m.comandas) itens.push({ label: 'Comandas', icon: '🧾', to: '/comandas', badge: 'comandas' });
  if (m.mesas) itens.push({ label: 'Mesas', icon: '🪑', to: '/cadastro/mesas' });
  if (m.delivery) itens.push({ label: 'Delivery', icon: '🛵', to: '/entregas', badge: true });
  if (m.cardapio) itens.push({ label: 'Cardápio digital', icon: '📱', to: '/cardapio' });
  if (m.cozinha) itens.push({ label: 'Cozinha', icon: '🍳', to: '/cozinha' });
  if (m.producao) itens.push({ label: 'Produção e insumos', icon: '🧪', to: '/producao' });
  if (m.reservas) itens.push({ label: 'Reservas', icon: '📅', to: '/reservas' });
  if (m.comprasXml) itens.push({ label: 'Compras (XML)', icon: '🧾', to: '/compras' });
  if (m.usuarios) itens.push({ label: 'Usuários', icon: '👥', to: '/usuarios' });
  if (m.impressoras) itens.push({ label: 'Impressoras', icon: '🖨️', to: '/ajustes/impressoras' });
  if (m.gestaoAvancada) {
    itens.push(
      { label: 'Dashboard', icon: '📊', to: '/dashboard' },
      { label: 'Produtos (cadastro completo)', icon: '📦', to: '/produtos' },
      { label: 'Clientes (cadastro completo)', icon: '👤', to: '/clientes' },
      { label: 'Fechamento de Caixa', icon: '💵', to: '/caixa' },
      { label: 'DRE / Demonstrativo', icon: '📈', to: '/financeiro' },
      { label: 'Auditoria', icon: '🔎', to: '/auditoria' },
      { label: 'Aparência', icon: '🎨', to: '/configuracoes/aparencia' },
      { label: 'Pagamentos', icon: '💳', to: '/configuracoes/pagamentos' },
    );
  }
  return [{ chave: 'comercio', label: '🏠 MEU COMÉRCIO', sempreVisivel: true, items: itens }];
}

/**
 * Abas reais da cara do cliente (fonte única): a tela do tenant e a prévia
 * do Master leem daqui, então prévia e menu aplicado são idênticos.
 * Pedido direto e entrega própria são jeitos de vender: entram no rótulo
 * da aba de venda quando ligados, não como item fantasma da prévia.
 */
export function abasDoCliente(modulos) {
  const m = normalizarModulos(modulos);
  const rotuloVenda = m.pedidoDireto
    ? 'Pedido direto + comprovante'
    : (m.entrega || m.delivery ? 'Vender / entregar' : 'Vender');
  const abas = [
    ['dashboard', 'Início'],
    ['venda', rotuloVenda],
    ['acompanhamento', 'Acompanhamento'],
    ['produtos', 'Produtos'],
    ['clientes', 'Clientes'],
    ['estoque', 'Estoque'],
  ];
  if (m.fiado) abas.push(['fiado', 'Fiado']);
  if (m.fiscalNfe) abas.push(['fiscal', 'Notas fiscais']);
  abas.push(
    ['financeiro', 'Dinheiro do mês'],
    ['caderninho', 'Sair do caderninho'],
    ['config', 'Configurações'],
  );
  return abas;
}

/** Prévia do menu do cliente (tela Master) = abas reais + menu externo. */
export function previaMenuCliente(modulos) {
  const itens = abasDoCliente(modulos).map(([, rotulo]) => rotulo);
  const [grupo] = menuEnxuto(modulos);
  grupo.items.slice(1).forEach((item) => itens.push(item.label));
  return itens;
}

const BANNER_DEMO_POR_MODELO = {
  deposito_agua: 'de um depósito pequeno (galão a R$ 13)',
  espetaria: 'de uma espetaria de exemplo',
  comercio_simples: 'de um comércio simples de exemplo',
  restaurante: 'de um restaurante de exemplo',
  mercado: 'de um mercado de exemplo',
};

/**
 * Linguagem da cara do cliente por módulo: galão/vasilhame só com o módulo
 * água ligado, nota fiscal só com o fiscal ligado; sem eles, rótulo genérico
 * de vendas/itens/estoque. Cada tenant fala a própria língua.
 */
export function linguagemDoTenant(modulos, modelo = '') {
  const m = normalizarModulos(modulos);
  const agua = m.aguaVasilhame;
  const fiscal = m.fiscalNfe;
  const entrega = m.entrega || m.delivery;
  const partesSubtitulo = ['venda'];
  if (m.fiado) partesSubtitulo.push('fiado');
  partesSubtitulo.push('estoque');
  if (fiscal) partesSubtitulo.push('notas');
  partesSubtitulo.push('o dinheiro do mês');
  return {
    modulos: m,
    agua,
    fiscal,
    fiado: m.fiado,
    entrega,
    comprasXml: m.comprasXml,
    unidade: agua ? 'galões' : 'itens',
    unidadeSingular: agua ? 'galão' : 'item',
    subtitulo: `Controle completo no seu celular: ${partesSubtitulo.join(', ')} — sem conta de cabeça e sem depender de maquininha. A maquininha só cobra o cartão quando precisar.`,
    bannerDemo: BANNER_DEMO_POR_MODELO[modelo]
      || (agua ? BANNER_DEMO_POR_MODELO.deposito_agua : 'de uma loja de exemplo'),
    custoUnitarioRotulo: agua ? 'Custo de cada galão' : 'Custo de cada item',
    reporDetalhe: agua
      ? 'Fica no caixa para repor galão e segurar o fiado'
      : 'Fica no caixa para repor mercadoria e segurar o fiado',
    giroDetalhe: agua
      ? 'Estoque + fiado + vasilhames na rua − prazo do fornecedor'
      : 'Estoque + fiado − prazo do fornecedor',
    estoqueRotulo: agua ? 'Galões cheios no depósito' : 'Itens em estoque',
    quantidadeVendaRotulo: agua ? 'Galões cheios entregues' : 'Quantidade',
    ultimaCompraRotulo: entrega ? 'Última entrega' : 'Última compra',
    ajusteEstoqueRotulo: agua ? 'Cheios (+ entra, − sai)' : 'Estoque (+ entra, − sai)',
    motivoAjustePlaceholder: agua ? 'Ex.: galão quebrado' : 'Ex.: item quebrado',
    custoEntregaRotulo: agua ? 'Custo de entrega por galão (R$)' : 'Custo de entrega por item (R$)',
  };
}

const CHAVE_SESSAO = 'pdv:modulos-comercio';
export const EVENTO_MODULOS = 'modulos-comercio:change';

export function publicarModulos(modulos) {
  const normalizados = normalizarModulos(modulos);
  try { sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(normalizados)); } catch { /* sem sessão */ }
  try { window.dispatchEvent(new CustomEvent(EVENTO_MODULOS, { detail: normalizados })); } catch { /* fora do navegador */ }
  return normalizados;
}

export function lerModulosPublicados() {
  try {
    const bruto = sessionStorage.getItem(CHAVE_SESSAO);
    return bruto ? normalizarModulos(JSON.parse(bruto)) : null;
  } catch { return null; }
}
