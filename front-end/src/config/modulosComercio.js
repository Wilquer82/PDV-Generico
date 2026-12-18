/**
 * White label modular — cara enxuta do comércio simples.
 *
 * Núcleo (sempre visível, venda direta de poucos produtos):
 * Início/conta do mês, Vender, Produtos, Clientes, Estoque,
 * Dinheiro do mês e Configurações — tudo dentro de "Meu Comércio".
 *
 * O resto do PDV genérico (comandas, mesas, delivery, cardápio,
 * cozinha, produção, reservas, gestão avançada) é módulo ativável:
 * desligado por padrão no comércio simples, ligável em
 * Configurações → Módulos. Nada é apagado do código; é
 * visibilidade por módulo/tenant.
 */
export const CATALOGO_MODULOS = [
  { id: 'aguaVasilhame', label: 'Água e vasilhame', descricao: 'Troca de galão cheio por vazio e saldo de vasilhame na casa do cliente.', padraoEnxuto: true },
  { id: 'fiscalNfe', label: 'Notas fiscais', descricao: 'Fila de notas: empresa com NF-e individual, pessoa física no consolidado do mês.', padraoEnxuto: true },
  { id: 'fiado', label: 'Fiado', descricao: 'Anotar quem deve, vencimento e lembrete de cobrança.', padraoEnxuto: true },
  { id: 'entrega', label: 'Entrega própria', descricao: 'Vender entregando na casa do cliente, com troca na porta.', padraoEnxuto: true },
  { id: 'comandas', label: 'Comandas', descricao: 'Anotar pedido por cliente ou mesa e fechar depois.', padraoEnxuto: false },
  { id: 'mesas', label: 'Mesas', descricao: 'Para quem atende cliente sentado, com mapa de mesas.', padraoEnxuto: false },
  { id: 'delivery', label: 'Delivery', descricao: 'Pedidos para entregar, com entregador e acompanhamento.', padraoEnxuto: false },
  { id: 'cardapio', label: 'Cardápio digital', descricao: 'Cardápio no celular do cliente, por mesa ou para pedido.', padraoEnxuto: false },
  { id: 'cozinha', label: 'Cozinha', descricao: 'Tela de preparo para quem monta o pedido na cozinha.', padraoEnxuto: false },
  { id: 'producao', label: 'Produção e insumos', descricao: 'Ficha técnica, estoque de insumos e lançamento de produção.', padraoEnxuto: false },
  { id: 'reservas', label: 'Reservas', descricao: 'Reserva de mesa ou horário pelo cliente.', padraoEnxuto: false },
  { id: 'gestaoAvancada', label: 'Gestão avançada', descricao: 'Dashboard completo, DRE, auditoria, compras, usuários, impressoras e pagamentos.', padraoEnxuto: false },
];

export const MODULOS_PADRAO_ENXUTO = Object.fromEntries(
  CATALOGO_MODULOS.map((m) => [m.id, m.padraoEnxuto]),
);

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
  if (!CATALOGO_MODULOS.some((m) => m.id === id)) return true; // núcleo
  return normalizarModulos(modulos)[id];
}

export function rotuloModulo(id) {
  return CATALOGO_MODULOS.find((m) => m.id === id)?.label || id;
}

/** Rota do PDV genérico → módulo que a libera na cara enxuta. */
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
  ['/dashboard', 'gestaoAvancada'],
  ['/financeiro', 'gestaoAvancada'],
  ['/auditoria', 'gestaoAvancada'],
  ['/compras', 'gestaoAvancada'],
  ['/usuarios', 'gestaoAvancada'],
  ['/caixa', 'gestaoAvancada'],
  ['/contas-receber', 'gestaoAvancada'],
  ['/ajustes/impressoras', 'gestaoAvancada'],
  ['/configuracoes/pagamentos', 'gestaoAvancada'],
  ['/configuracoes/aparencia', 'gestaoAvancada'],
  ['/produtos', 'gestaoAvancada'],
  ['/clientes', 'gestaoAvancada'],
  ['/pdv', 'gestaoAvancada'],
];

export function moduloDaRota(pathname) {
  const achado = MODULO_DA_ROTA.find(([prefixo]) => pathname === prefixo || pathname.startsWith(`${prefixo}/`));
  return achado ? achado[1] : null;
}

/**
 * Menu da cara enxuta: poucos itens, linguagem simples.
 * Itens de módulo só entram quando o módulo está ligado.
 */
export function menuEnxuto(modulos) {
  const m = normalizarModulos(modulos);
  const itens = [
    { label: 'Meu Comércio', icon: '🏠', to: '/agua' },
  ];
  if (m.comandas) itens.push({ label: 'Comandas', icon: '🧾', to: '/comandas', badge: 'comandas' });
  if (m.mesas) itens.push({ label: 'Mesas', icon: '🪑', to: '/cadastro/mesas' });
  if (m.delivery) itens.push({ label: 'Delivery', icon: '🛵', to: '/entregas', badge: true });
  if (m.cardapio) itens.push({ label: 'Cardápio digital', icon: '📱', to: '/cardapio' });
  if (m.cozinha) itens.push({ label: 'Cozinha', icon: '🍳', to: '/cozinha' });
  if (m.producao) itens.push({ label: 'Produção e insumos', icon: '🧪', to: '/producao' });
  if (m.reservas) itens.push({ label: 'Reservas', icon: '📅', to: '/reservas' });
  if (m.gestaoAvancada) {
    itens.push(
      { label: 'PDV · Nova venda', icon: '🛒', to: '/pdv' },
      { label: 'Dashboard', icon: '📊', to: '/dashboard' },
      { label: 'Produtos (cadastro completo)', icon: '📦', to: '/produtos' },
      { label: 'Clientes (cadastro completo)', icon: '👤', to: '/clientes' },
      { label: 'Compras', icon: '🧾', to: '/compras' },
      { label: 'Fechamento de Caixa', icon: '💵', to: '/caixa' },
      { label: 'DRE / Demonstrativo', icon: '📈', to: '/financeiro' },
      { label: 'Auditoria', icon: '🔎', to: '/auditoria' },
      { label: 'Usuários', icon: '👥', to: '/usuarios' },
      { label: 'Aparência', icon: '🎨', to: '/configuracoes/aparencia' },
      { label: 'Impressoras', icon: '🖨️', to: '/ajustes/impressoras' },
      { label: 'Pagamentos', icon: '💳', to: '/configuracoes/pagamentos' },
    );
  }
  return [{ chave: 'comercio', label: '🏠 MEU COMÉRCIO', sempreVisivel: true, items: itens }];
}

const CHAVE_SESSAO = 'pdv:modulos-comercio';
export const EVENTO_MODULOS = 'modulos-comercio:change';

/** Publica os módulos da loja para o Layout (menu enxuto) nesta sessão. */
export function publicarModulos(modulos) {
  const normalizados = normalizarModulos(modulos);
  try { sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(normalizados)); } catch { /* sem sessão */ }
  try { window.dispatchEvent(new CustomEvent(EVENTO_MODULOS, { detail: normalizados })); } catch { /* fora do navegador */ }
  return normalizados;
}

/** Lê os módulos publicados; null = nenhum tenant de comércio simples nesta sessão. */
export function lerModulosPublicados() {
  try {
    const bruto = sessionStorage.getItem(CHAVE_SESSAO);
    return bruto ? normalizarModulos(JSON.parse(bruto)) : null;
  } catch { return null; }
}
