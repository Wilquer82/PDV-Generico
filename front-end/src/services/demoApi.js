import { AxiosError } from 'axios';
import { createDemoDeliveryApi } from './demoDeliveryApi.js';

const STORAGE_KEY = 'pdv:demo-database:v1';
const PAYMENT_METHODS = [
  { value: 'dinheiro', label: '💵 Dinheiro', personalizada: false, taxaPercentual: 0 },
  { value: 'pix', label: '🔄 PIX', personalizada: false, taxaPercentual: 0 },
  { value: 'cartao_debito', label: '💳 Cartão de Débito', personalizada: false, taxaPercentual: 0 },
  { value: 'cartao_credito', label: '💳 Cartão de Crédito', personalizada: false, taxaPercentual: 0 },
  { value: 'credito_loja', label: '🏪 Crédito na Loja', personalizada: false, taxaPercentual: 0 },
];

const clone = value => JSON.parse(JSON.stringify(value));
const apiError = (message, status = 400) => {
  const error = new Error(message);
  error.response = { status, data: { msg: message } };
  return error;
};
const totalItens = itens => itens.reduce(
  (total, item) => total + Number(item.precoUnitario || 0) * Number(item.quantidade || 0),
  0
);

const createInitialState = now => {
  const current = now();
  const today = current.toISOString();
  const yesterday = new Date(current.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const item = ({ id, productId, code, name, category, price, quantity = 1 }) => ({
    _id: `demo-item-${id}`,
    produtoId: productId,
    codigo: code,
    nome: name,
    categoria: category,
    precoUnitario: price,
    precoUnitarioOriginal: price,
    quantidade: quantity,
    unidadeVenda: 'un',
    modificadores: [],
    tipoVenda: 'unidade',
  });
  const coffee = item({
    id: 'coffee',
    productId: 'demo-product-cafe',
    code: 'CAF001',
    name: 'Café coado',
    category: 'Bebidas Quentes',
    price: 8,
    quantity: 2,
  });
  const cheeseBread = item({
    id: 'cheese-bread',
    productId: 'demo-product-pao-queijo',
    code: 'SAL001',
    name: 'Pão de queijo',
    category: 'Salgados',
    price: 7,
  });
  const cappuccino = item({
    id: 'cappuccino',
    productId: 'demo-product-cappuccino',
    code: 'CAF002',
    name: 'Cappuccino',
    category: 'Bebidas Quentes',
    price: 14,
  });
  const cake = item({
    id: 'cake',
    productId: 'demo-product-bolo',
    code: 'DOC001',
    name: 'Fatia de bolo',
    category: 'Doces',
    price: 12,
  });
  const makeComanda = ({ id, numero, clienteId, clienteNome, mesa, itens, status, date }) => ({
    _id: id,
    numero,
    clienteId,
    clienteNome,
    ...(mesa ? { mesa } : {}),
    tipoAtendimento: mesa ? 'mesa' : 'balcao',
    itens,
    status,
    statusPagamento: 'pendente',
    historicoPagamentos: [],
    valorTotal: totalItens(itens),
    valorPago: 0,
    saldoDevedor: totalItens(itens),
    criadoEm: date,
    createdAt: date,
  });

  return {
  products: [
    { _id: 'demo-product-cafe', codigo: 'CAF001', nome: 'Café coado', categoria: 'Bebidas Quentes', preco: 8, precoCompra: 2, estoque: 40, estoqueMinimo: 5, unidadeVenda: 'un', unidade: 'un', tipo: 'venda', ativo: true, permitirVendaSemInsumo: true },
    { _id: 'demo-product-cappuccino', codigo: 'CAF002', nome: 'Cappuccino', categoria: 'Bebidas Quentes', preco: 14, precoCompra: 4, estoque: 25, estoqueMinimo: 5, unidadeVenda: 'un', unidade: 'un', tipo: 'venda', ativo: true, permitirVendaSemInsumo: true },
    { _id: 'demo-product-pao-queijo', codigo: 'SAL001', nome: 'Pão de queijo', categoria: 'Salgados', preco: 7, precoCompra: 2.5, estoque: 30, estoqueMinimo: 5, unidadeVenda: 'un', unidade: 'un', tipo: 'venda', ativo: true, permitirVendaSemInsumo: true },
    { _id: 'demo-product-bolo', codigo: 'DOC001', nome: 'Fatia de bolo', categoria: 'Doces', preco: 12, precoCompra: 4, estoque: 18, estoqueMinimo: 3, unidadeVenda: 'un', unidade: 'un', tipo: 'venda', ativo: true, permitirVendaSemInsumo: true },
  ],
  customers: [
    { _id: 'demo-customer-internal', nome: 'Cliente Interno', clienteInterno: true, cafesFidelidade: 0 },
    { _id: 'demo-customer-ana', nome: 'Ana Martins', telefone: '11999990001', cafesFidelidade: 4, clienteInterno: false },
    { _id: 'demo-customer-joao', nome: 'João Ferreira', telefone: '11999990002', cafesFidelidade: 8, clienteInterno: false },
  ],
  comandas: [
    makeComanda({
      id: 'demo-comanda-sample-1',
      numero: 1,
      clienteId: 'demo-customer-ana',
      clienteNome: 'Ana Martins',
      mesa: '1',
      itens: [coffee, cheeseBread],
      status: 'aberta',
      date: today,
    }),
    makeComanda({
      id: 'demo-comanda-sample-2',
      numero: 2,
      clienteId: 'demo-customer-joao',
      clienteNome: 'João Ferreira',
      itens: [cappuccino, cake],
      status: 'aberta',
      date: today,
    }),
  ],
  orders: [
    {
      _id: 'demo-order-sample-1',
      clienteId: 'demo-customer-ana',
      clienteNome: 'Ana Martins',
      itens: [coffee, cheeseBread],
      subtotal: 23,
      total: 23,
      valorTotal: 23,
      status: 'pago',
      criadoEm: yesterday,
      createdAt: yesterday,
      pagamentos: [{ tipo: 'pix', valor: 23, data: yesterday }],
    },
    {
      _id: 'demo-order-sample-2',
      clienteId: 'demo-customer-joao',
      clienteNome: 'João Ferreira',
      itens: [cappuccino, cake],
      subtotal: 26,
      total: 26,
      valorTotal: 26,
      status: 'pendente',
      criadoEm: today,
      createdAt: today,
      pagamentos: [],
    },
  ],
  mesas: {
    mesas: [1, 2, 3, 4].map(numero => ({ id: numero, numero, nome: `Mesa ${numero}`, lugares: 4, ativa: true })),
    oferecerBalcao: true,
  },
  formasPagamento: PAYMENT_METHODS,
  sequences: { produto: 0, cliente: 0, comanda: 0, item: 0, pedido: 0, formaPagamento: 0 },
    sampleDataVersion: 1,
  };
};

const matchesText = (value, query) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(String(query || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());

export function createDemoApi(storage, now = () => new Date()) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new TypeError('O armazenamento da sessão não está disponível para a demonstração.');
  }

  const deliveryApi = createDemoDeliveryApi(storage, now);
  const persist = state => storage.setItem(STORAGE_KEY, JSON.stringify(state));
  const loadState = () => {
    const stored = storage.getItem(STORAGE_KEY);
    if (stored === null) {
      const state = createInitialState(now);
      persist(state);
      return state;
    }

    let state;
    try {
      state = JSON.parse(stored);
    } catch {
      throw apiError('Os dados desta demonstração estão inválidos. Feche e reabra a aba para iniciar uma sessão nova.', 500);
    }
    if (!Array.isArray(state?.products) || !Array.isArray(state?.customers) || !Array.isArray(state?.comandas) || !state?.mesas) {
      throw apiError('Os dados desta demonstração estão incompletos. Feche e reabra a aba para iniciar uma sessão nova.', 500);
    }
    if (state.sampleDataVersion !== 1) {
      const samples = createInitialState(now);
      const comandaIds = new Set(state.comandas.map(comanda => comanda._id));
      const orderIds = new Set((Array.isArray(state.orders) ? state.orders : []).map(order => order._id));
      state = {
        ...state,
        comandas: [...state.comandas, ...samples.comandas.filter(comanda => !comandaIds.has(comanda._id))],
        orders: [
          ...(Array.isArray(state.orders) ? state.orders : []),
          ...samples.orders.filter(order => !orderIds.has(order._id)),
        ],
        sampleDataVersion: 1,
      };
      persist(state);
    } else if (!Array.isArray(state.orders)) {
      state = { ...state, orders: [] };
      persist(state);
    }
    return state;
  };
  const save = (state, data, status = 200) => {
    persist(state);
    return { data: clone(data), status };
  };
  const nextId = (state, collection, prefix) => {
    state.sequences[collection] = (state.sequences[collection] || 0) + 1;
    return `demo-${prefix}-${state.sequences[collection]}`;
  };
  const productById = (state, id) => state.products.find(product => product._id === id);
  const customerById = (state, id) => state.customers.find(customer => customer._id === id);
  const findComanda = (state, id) => state.comandas.find(comanda => comanda._id === id);
  const normalizarItens = (state, itens = []) => itens.map(item => {
    const product = productById(state, String(item.produtoId));
    if (!product) throw apiError('Produto não encontrado na demonstração.', 404);
    const quantidade = Number(item.quantidade);
    if (!Number.isFinite(quantidade) || quantidade <= 0) throw apiError('Informe uma quantidade válida.');
    return {
      _id: item._id || nextId(state, 'item', 'item'),
      produtoId: product._id,
      codigo: product.codigo,
      nome: product.nome,
      categoria: product.categoria,
      precoUnitario: Number(item.precoUnitarioManual ?? product.preco),
      precoUnitarioOriginal: Number(product.preco),
      quantidade,
      unidadeVenda: product.unidadeVenda || 'un',
      modificadores: Array.isArray(item.modificadores) ? item.modificadores.filter(value => typeof value === 'string') : [],
      tipoVenda: item.tipoVenda || 'unidade',
    };
  });
  const get = async (path, params = {}) => {
    const url = new URL(path, 'https://demo.local');
    const search = Object.fromEntries(url.searchParams);
    const query = { ...search, ...params };
    const route = url.pathname;
    if (route.startsWith('/entregas/')) return deliveryApi.get(`${route}${url.search}`);

    const state = loadState();
    if (route === '/products' || route === '/products/pdv') {
      let products = state.products.filter(product => product.ativo !== false);
      if (route.endsWith('/pdv')) products = products.filter(product => product.tipo === 'venda');
      if (query.busca || query.search) products = products.filter(product => matchesText(`${product.nome} ${product.codigo}`, query.busca || query.search));
      if (query.tipo) products = products.filter(product => product.tipo === (query.tipo === 'venda' ? 'venda' : 'insumo'));
      if (query.categoria && query.categoria !== 'Todos') products = products.filter(product => product.categoria === query.categoria);
      if (route === '/products' && (query.pagina || query.limite)) {
        const pagina = Math.max(1, Number(query.pagina) || 1);
        const limite = Math.max(1, Number(query.limite) || 20);
        return { data: { dados: clone(products.slice((pagina - 1) * limite, pagina * limite)), total: products.length, pagina, limite, totalPaginas: Math.ceil(products.length / limite) } };
      }
      return { data: clone(products) };
    }
    if (route === '/products/mais-vendidos') return { data: clone(state.products.filter(product => product.tipo === 'venda').slice(0, Number(query.limite) || 8)) };
    if (route === '/products/sem-custo') return { data: clone(state.products.filter(product => product.ativo !== false && !Number(product.custo || product.precoCusto || 0))) };
    if (route === '/products/reajuste-recomendado') return { data: [] };
    if (route.startsWith('/products/')) {
      const product = productById(state, route.slice('/products/'.length));
      if (!product) throw apiError('Produto não encontrado.', 404);
      return { data: clone(product) };
    }
    if (route === '/production/recipes') return { data: [] };
    if (route === '/orders') {
      let orders = state.orders.map(order => {
        const comanda = order.comandaId
          ? state.comandas.find(item => String(item._id) === String(order.comandaId))
          : null;
        const total = Number(order.total ?? order.valorTotal ?? order.totalPedido ?? order.valor ?? order.subtotal ?? 0);
        const pagamentos = comanda?.historicoPagamentos || order.pagamentos || [];
        const valorPago = pagamentos.reduce((sum, payment) => sum + Number(payment.valor || 0), 0);
        const saldoDevedor = order.status === 'cancelado' || comanda?.status === 'cancelada' ||
          order.utilizacaoInterna || comanda?.utilizacaoInterna
          ? 0
          : Math.max(0, total - valorPago);
        const status = order.status === 'cancelado' || comanda?.status === 'cancelada'
          ? 'cancelado'
          : order.utilizacaoInterna || comanda?.utilizacaoInterna || saldoDevedor === 0
            ? 'pago'
            : valorPago > 0 ? 'parcial' : 'pendente';
        return {
          ...order,
          ...(comanda ? { pagamentos } : {}),
          status,
          saldoDevedor,
        };
      });
      if (query.clienteId) {
        orders = orders.filter(order => String(order.clienteId || '') === String(query.clienteId));
      }
      if (query.inicio && query.fim) {
        const inicio = new Date(query.inicio);
        const fim = new Date(query.fim);
        fim.setHours(23, 59, 59, 999);
        orders = orders.filter(order => {
          const createdAt = new Date(order.createdAt || order.criadoEm);
          return createdAt >= inicio && createdAt <= fim;
        });
      }
      orders.sort((first, second) =>
        new Date(second.createdAt || second.criadoEm).getTime() -
        new Date(first.createdAt || first.criadoEm).getTime()
      );
      if (query.status) {
        const requestedStatuses = ['abertas', 'pendente,parcial', 'todos'].includes(query.status)
          ? ['pendente', 'parcial']
          : [query.status];
        orders = orders.filter(order => requestedStatuses.includes(order.status));
      }
      const paginationRequested = query.pagina !== undefined || query.limite !== undefined;
      if (!paginationRequested) return { data: clone(orders) };

      const parsePaginationValue = (value, fallback, maximum = Number.MAX_SAFE_INTEGER) => {
        if (value === undefined) return fallback;
        const raw = String(value);
        if (!/^[1-9]\d*$/.test(raw)) return null;
        const parsed = Number(raw);
        return Number.isSafeInteger(parsed) && parsed <= maximum ? parsed : null;
      };
      const paginaSolicitada = parsePaginationValue(query.pagina, 1);
      const limite = parsePaginationValue(query.limite, 25, 100);
      if (paginaSolicitada === null || limite === null) {
        throw apiError('Parâmetros de paginação inválidos.');
      }
      const total = orders.length;
      const totalPaginas = Math.ceil(total / limite);
      const pagina = Math.min(paginaSolicitada, Math.max(1, totalPaginas));
      const dados = orders.slice((pagina - 1) * limite, pagina * limite);
      const totalVendido = orders.reduce((sum, order) =>
        sum + Number(order.total ?? order.valorTotal ?? order.totalPedido ?? order.valor ?? order.subtotal ?? 0), 0);
      const hasStatusFilter = Boolean(query.status);
      const totais = hasStatusFilter
        ? orders.reduce((result, order) => {
          const orderTotal = Number(order.total ?? order.valorTotal ?? order.totalPedido ?? order.valor ?? order.subtotal ?? 0);
          const saldo = Number(order.saldoDevedor || 0);
          return {
            totalBruto: result.totalBruto + orderTotal,
            totalEmAberto: result.totalEmAberto + (['pago', 'cancelado'].includes(order.status) ? 0 : saldo),
            totalPago: result.totalPago + Math.max(0, orderTotal - saldo),
          };
        }, { totalBruto: 0, totalEmAberto: 0, totalPago: 0 })
        : null;
      return {
        data: {
          dados: clone(dados),
          total,
          pagina,
          limite,
          totalPaginas,
          totalVendido,
          ...(totais ? { totais } : {}),
        },
      };
    }
    if (route === '/customers' || route === '/customers/pdv') {
      let customers = state.customers;
      if (query.search || query.busca) customers = customers.filter(customer => matchesText(`${customer.nome} ${customer.telefone}`, query.search || query.busca));
      if (route.endsWith('/pdv')) return { data: clone(customers) };
      if (query.pagina || query.limite) {
        const pagina = Math.max(1, Number(query.pagina) || 1);
        const limite = Math.max(1, Number(query.limite) || 20);
        return { data: { dados: clone(customers.slice((pagina - 1) * limite, pagina * limite)), total: customers.length, pagina, limite, totalPaginas: Math.ceil(customers.length / limite) } };
      }
      return { data: clone(customers) };
    }
    if (route.startsWith('/customers/')) {
      const customer = customerById(state, route.slice('/customers/'.length));
      if (!customer) throw apiError('Cliente não encontrado.', 404);
      return { data: clone(customer) };
    }
    if (route === '/comandas') {
      const comandas = state.comandas.filter(comanda => !query.status || comanda.status === query.status);
      return { data: clone(comandas) };
    }
    if (route.startsWith('/comandas/')) {
      const comanda = findComanda(state, route.split('/')[2]);
      if (!comanda) throw apiError('Comanda não encontrada.', 404);
      return { data: clone(comanda) };
    }
    if (route === '/mesas') return { data: clone(state.mesas) };
    if (route === '/payment-settings') return { data: { formasPagamento: clone(state.formasPagamento) } };
    if (route === '/configuracoes') return { data: { exigirAutorizacaoGerente: false, bloqueadoPorSuporte: false } };
    if (route === '/dashboard/urgencias' || route === '/estoque/baixo' || route === '/dashboard/delivery') return { data: [] };
    if (route === '/contas-receber/resumo' || route === '/despesas/central-resumo') return { data: { total: 0, quantidade: 0, pendentes: 0 } };
    if (route === '/dashboard/receita-7-dias') return { data: [] };
    if (route === '/production/dashboard') return { data: { receitasPossiveis: [], baixoEstoque: clone(state.products.filter(product => Number(product.estoque || 0) <= Number(product.estoqueMinimo || 0))), producoesRecentes: [] } };
    if (route === '/dashboard' || route === '/dashboard/comparar-vendas') {
      const pedidosValidos = state.orders.filter(order => order.status !== 'cancelado');
      const totalPedido = order => Number(order.total ?? order.valorTotal ?? 0);
      const itensPedido = order => (order.itens || []).reduce((sum, item) => sum + Number(item.quantidade || 0), 0);
      const recebidoPedido = order => (order.pagamentos || []).reduce((sum, pagamento) => sum + Number(pagamento.valor || 0), 0);
      const dataPedido = order => new Date(order.createdAt || order.criadoEm);
      const resumo = pedidos => ({
        pedidos: pedidos.length,
        itens: pedidos.reduce((sum, order) => sum + itensPedido(order), 0),
        total: pedidos.reduce((sum, order) => sum + totalPedido(order), 0),
        recebido: pedidos.reduce((sum, order) => sum + recebidoPedido(order), 0),
        pendente: pedidos.reduce((sum, order) => sum + Math.max(0, totalPedido(order) - recebidoPedido(order)), 0),
        ticketMedio: pedidos.length ? pedidos.reduce((sum, order) => sum + totalPedido(order), 0) / pedidos.length : 0,
      });
      if (route === '/dashboard/comparar-vendas') {
        const periodo = valor => {
          const texto = String(valor || '');
          if (/^\d{4}-\d{2}$/.test(texto)) return pedidosValidos.filter(order => dataPedido(order).toISOString().slice(0, 7) === texto);
          if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
            if (query.tipo === 'semana') {
              const inicio = new Date(`${texto}T00:00:00`);
              const fim = new Date(inicio.getTime() + 7 * 24 * 60 * 60 * 1000);
              return pedidosValidos.filter(order => dataPedido(order) >= inicio && dataPedido(order) < fim);
            }
            return pedidosValidos.filter(order => dataPedido(order).toISOString().slice(0, 10) === texto);
          }
          return pedidosValidos;
        };
        return { data: { tipo: query.tipo || 'mes', periodoA: { ...resumo(periodo(query.periodoA)), rotulo: query.periodoA || '' }, periodoB: { ...resumo(periodo(query.periodoB)), rotulo: query.periodoB || '' } } };
      }
      const hoje = now().toISOString().slice(0, 10);
      const mesAtual = hoje.slice(0, 7);
      const pedidosHoje = pedidosValidos.filter(order => dataPedido(order).toISOString().slice(0, 10) === hoje);
      const pedidosMes = pedidosValidos.filter(order => dataPedido(order).toISOString().slice(0, 7) === mesAtual);
      const pagamentosMes = {};
      pedidosMes.forEach(order => (order.pagamentos || []).forEach(pagamento => {
        const tipo = pagamento.tipo || 'dinheiro';
        pagamentosMes[tipo] = pagamentosMes[tipo] || { tipo, total: 0, quantidade: 0 };
        pagamentosMes[tipo].total += Number(pagamento.valor || 0);
        pagamentosMes[tipo].quantidade += 1;
      }));
      const produtosMes = {};
      pedidosMes.forEach(order => (order.itens || []).forEach(item => {
        produtosMes[item.nome] = produtosMes[item.nome] || { nome: item.nome, quantidade: 0, total: 0 };
        produtosMes[item.nome].quantidade += Number(item.quantidade || 0);
        produtosMes[item.nome].total += Number(item.quantidade || 0) * Number(item.precoUnitario || 0);
      }));
      const vendasPorDia = {};
      pedidosMes.forEach(order => {
        const dia = dataPedido(order).toISOString().slice(0, 10);
        vendasPorDia[dia] = (vendasPorDia[dia] || 0) + totalPedido(order);
      });
      const clientesRelatorio = state.customers.map(customer => {
        const pedidosCliente = pedidosValidos.filter(order => String(order.clienteId || '') === String(customer._id));
        const total = pedidosCliente.reduce((sum, order) => sum + totalPedido(order), 0);
        const recebido = pedidosCliente.reduce((sum, order) => sum + recebidoPedido(order), 0);
        return { _id: customer._id, nome: customer.nome, telefone: customer.telefone || '', pedidos: pedidosCliente.length, total, recebido, pendente: Math.max(0, total - recebido) };
      }).sort((a, b) => b.total - a.total);
      const resumoMes = resumo(pedidosMes);
      return {
        data: {
          vendasHoje: resumo(pedidosHoje),
          pedidosHoje: clone(pedidosHoje),
          relatorioMes: {
            periodo: mesAtual,
            pedidos: resumoMes.pedidos,
            vendas: resumoMes.pedidos,
            itens: resumoMes.itens,
            total: resumoMes.total,
            recebido: resumoMes.recebido,
            pendente: resumoMes.pendente,
            ticketMedio: resumoMes.ticketMedio,
            status: pedidosMes.reduce((acc, order) => ({ ...acc, [order.status || 'pago']: (acc[order.status || 'pago'] || 0) + 1 }), {}),
            pagamentos: Object.values(pagamentosMes).sort((a, b) => b.total - a.total),
            taxasCartao: {},
            produtos: Object.values(produtosMes).sort((a, b) => b.quantidade - a.quantidade).slice(0, 10),
            clientes: new Set(pedidosMes.map(order => order.clienteId || order.clienteNome)).size,
            vendasPorDia: Object.entries(vendasPorDia).map(([dia, total]) => ({ dia, total })),
          },
          relatorioClientes: {
            periodo: mesAtual,
            totalCadastrados: state.customers.length,
            clientesComCompra: clientesRelatorio.filter(cliente => cliente.pedidos > 0).length,
            totalVendido: clientesRelatorio.reduce((sum, cliente) => sum + cliente.total, 0),
            totalRecebido: clientesRelatorio.reduce((sum, cliente) => sum + cliente.recebido, 0),
            totalPendente: clientesRelatorio.reduce((sum, cliente) => sum + cliente.pendente, 0),
            clientes: clientesRelatorio,
          },
          insights: {},
          taxasCartao: {},
        },
      };
    }
    throw apiError('Esta operação ainda não está disponível nesta demonstração local.', 404);
  };

  const post = async (path, body = {}) => {
    const url = new URL(path, 'https://demo.local');
    const route = url.pathname;
    if (route.startsWith('/entregas/')) return deliveryApi.post(`${route}${url.search}`, body);
    const state = loadState();

    if (route === '/auth/autorizar') {
      const payload = btoa(JSON.stringify({ exp: Math.floor(now().getTime() / 1000) + 3600 })).replace(/=/g, '');
      return { data: { tokenAutorizacao: `demo.${payload}.local` } };
    }
    if (route === '/products') {
      const product = { ...body, _id: nextId(state, 'produto', 'product'), ativo: body.ativo !== false, tipo: body.tipo || 'venda' };
      return save({ ...state, products: [...state.products, product] }, product, 201);
    }
    if (route === '/customers') {
      const customer = { ...body, _id: nextId(state, 'cliente', 'customer'), cafesFidelidade: Number(body.cafesFidelidade || 0), clienteInterno: false };
      return save({ ...state, customers: [...state.customers, customer] }, customer, 201);
    }
    if (route === '/payment-settings') {
      const nome = String(body.nome || '').trim();
      const taxaPercentual = Number(body.taxaPercentual);
      if (!nome || !Number.isFinite(taxaPercentual) || taxaPercentual < 0 || taxaPercentual > 100) {
        throw apiError('Informe nome e taxa entre 0% e 100%.');
      }
      const value = `personalizada_${nextId(state, 'formaPagamento', 'payment').replace(/-/g, '_')}`;
      const forma = { value, label: nome, personalizada: true, taxaPercentual };
      return save({ ...state, formasPagamento: [...state.formasPagamento, forma] }, { formasPagamento: [...state.formasPagamento, forma] }, 201);
    }
    if (route === '/comandas') {
      const itens = normalizarItens(state, body.itens || []);
      const customer = body.clienteId ? customerById(state, String(body.clienteId)) : null;
      if (body.clienteId && !customer) throw apiError('Cliente não encontrado.');
      const comanda = {
        ...body,
        _id: nextId(state, 'comanda', 'comanda'),
        numero: state.comandas.length + 1,
        tipoAtendimento: body.tipoAtendimento || 'mesa',
        clienteNome: body.clienteNome || customer?.nome || 'Cliente não identificado',
        clienteId: customer?._id,
        itens,
        status: body.rascunho ? 'rascunho' : 'aberta',
        statusPagamento: 'pendente',
        historicoPagamentos: [],
        valorTotal: totalItens(itens) + Number(body.entrega?.taxaEntrega || 0),
        taxaEntrega: Number(body.entrega?.taxaEntrega || 0),
        criadoEm: now().toISOString(),
      };
      return save({ ...state, comandas: [...state.comandas, comanda] }, comanda, 201);
    }
    const fecharMatch = route.match(/^\/comandas\/([^/]+)\/fechar$/);
    if (fecharMatch) {
      const comanda = findComanda(state, fecharMatch[1]);
      if (!comanda || !['aberta', 'rascunho'].includes(comanda.status) || !comanda.itens.length) throw apiError('A comanda não tem itens ou já foi fechada.');
      const subtotal = totalItens(comanda.itens);
      const desconto = Number(body.desconto || 0);
      if (!Number.isFinite(desconto) || desconto < 0 || desconto > subtotal) throw apiError('Desconto inválido.');
      const total = Math.max(0, subtotal + Number(comanda.taxaEntrega || 0) - desconto);
      const order = {
        _id: nextId(state, 'pedido', 'pedido'),
        comandaId: comanda._id,
        itens: clone(comanda.itens),
        tipoAtendimento: comanda.tipoAtendimento,
        subtotal,
        desconto,
        total,
        valorTotal: total,
        clienteNome: body.nome || comanda.clienteNome,
        status: 'pago',
        criadoEm: now().toISOString(),
        pagamentos: [{ tipo: body.metodoPagamento || 'dinheiro', valor: total, data: now().toISOString() }],
      };
      const fechada = { ...comanda, status: 'fechada', valorTotal: total, valorPago: total, saldoDevedor: 0, statusPagamento: 'quitado', desconto, pedidoId: order._id };
      const nextState = {
        ...state,
        comandas: state.comandas.map(item => item._id === fechada._id ? fechada : item),
        orders: [...state.orders, order],
      };
      return save(nextState, { comanda: fechada, pedido: order });
    }
    const addItemMatch = route.match(/^\/comandas\/([^/]+)\/itens$/);
    if (addItemMatch) {
      const comanda = findComanda(state, addItemMatch[1]);
      if (!comanda || !['aberta', 'rascunho'].includes(comanda.status)) throw apiError('Comanda não está aberta.');
      const item = normalizarItens(state, [body])[0];
      const updated = { ...comanda, itens: [...comanda.itens, item], valorTotal: totalItens([...comanda.itens, item]) };
      return save({ ...state, comandas: state.comandas.map(value => value._id === updated._id ? updated : value) }, updated);
    }
    throw apiError('Esta operação ainda não está disponível nesta demonstração local.', 404);
  };

  const put = async (path, body = {}) => {
    const route = new URL(path, 'https://demo.local').pathname;
    const state = loadState();
    if (route === '/mesas') return save({ ...state, mesas: body }, body);
    const productMatch = route.match(/^\/products\/([^/]+)$/);
    if (productMatch) {
      const product = productById(state, productMatch[1]);
      if (!product) throw apiError('Produto não encontrado.', 404);
      const products = state.products.map(item => item._id === product._id ? { ...item, ...body, _id: item._id } : item);
      return save({ ...state, products }, products.find(item => item._id === product._id));
    }
    const customerMatch = route.match(/^\/customers\/([^/]+)$/);
    if (customerMatch) {
      const customer = customerById(state, customerMatch[1]);
      if (!customer) throw apiError('Cliente não encontrado.', 404);
      const customers = state.customers.map(item => item._id === customer._id ? { ...item, ...body, _id: item._id } : item);
      return save({ ...state, customers }, customers.find(item => item._id === customer._id));
    }
    throw apiError('Esta operação ainda não está disponível nesta demonstração local.', 404);
  };

  const patch = async (path, body = {}) => {
    const route = new URL(path, 'https://demo.local').pathname;
    const state = loadState();
    const detailsMatch = route.match(/^\/comandas\/([^/]+)\/detalhes$/);
    const itemMatch = route.match(/^\/comandas\/([^/]+)\/itens\/([^/]+)$/);
    if (detailsMatch) {
      const comanda = findComanda(state, detailsMatch[1]);
      if (!comanda) throw apiError('Comanda não encontrada.', 404);
      const updated = { ...comanda, ...body };
      return save({ ...state, comandas: state.comandas.map(item => item._id === updated._id ? updated : item) }, updated);
    }
    if (itemMatch) {
      const comanda = findComanda(state, itemMatch[1]);
      if (!comanda) throw apiError('Comanda não encontrada.', 404);
      const itens = comanda.itens.map(item => item._id === itemMatch[2] ? {
        ...item,
        ...('quantidade' in body ? { quantidade: Number(body.quantidade) } : {}),
        ...('precoUnitarioManual' in body ? { precoUnitario: Number(body.precoUnitarioManual) } : {}),
      } : item);
      const updated = { ...comanda, itens, valorTotal: totalItens(itens) };
      return save({ ...state, comandas: state.comandas.map(item => item._id === updated._id ? updated : item) }, updated);
    }
    const productMatch = route.match(/^\/products\/([^/]+)$/);
    if (productMatch) return put(path, body);
    const customerMatch = route.match(/^\/customers\/([^/]+)$/);
    if (customerMatch) return put(path, body);
    if (route === '/contabil/taxas-cartao') {
      const forma = state.formasPagamento.find(item => item.value === body.tipo);
      if (!forma) throw apiError('Forma de pagamento não encontrada.', 404);
      const taxaPercentual = Number(body.taxaPercentual);
      const nome = body.nome === undefined ? undefined : String(body.nome).trim();
      if (!Number.isFinite(taxaPercentual) || taxaPercentual < 0 || taxaPercentual > 100 || (body.nome !== undefined && !nome)) {
        throw apiError('Informe nome e taxa entre 0% e 100%.');
      }
      const formasPagamento = state.formasPagamento.map(item => item.value === forma.value
        ? { ...item, taxaPercentual, ...(nome ? { label: nome } : {}) }
        : item);
      return save({ ...state, formasPagamento }, { formasPagamento });
    }
    throw apiError('Esta operação ainda não está disponível nesta demonstração local.', 404);
  };

  const remove = async path => {
    const route = new URL(path, 'https://demo.local').pathname;
    const state = loadState();
    const itemMatch = route.match(/^\/comandas\/([^/]+)\/itens\/([^/]+)$/);
    if (itemMatch) {
      const comanda = findComanda(state, itemMatch[1]);
      if (!comanda) throw apiError('Comanda não encontrada.', 404);
      const itens = comanda.itens.filter(item => item._id !== itemMatch[2]);
      const updated = { ...comanda, itens, valorTotal: totalItens(itens) };
      return save({ ...state, comandas: state.comandas.map(item => item._id === updated._id ? updated : item) }, updated);
    }
    const productMatch = route.match(/^\/products\/([^/]+)$/);
    if (productMatch) {
      const products = state.products.map(item => item._id === productMatch[1] ? { ...item, ativo: false } : item);
      return save({ ...state, products }, null, 204);
    }
    const customerMatch = route.match(/^\/customers\/([^/]+)$/);
    if (customerMatch) {
      const customers = state.customers.filter(item => item._id !== customerMatch[1]);
      if (customers.length === state.customers.length) throw apiError('Cliente não encontrado.', 404);
      return save({ ...state, customers }, null, 204);
    }
    const paymentMatch = route.match(/^\/payment-settings\/([^/]+)$/);
    if (paymentMatch) {
      const forma = state.formasPagamento.find(item => item.value === paymentMatch[1]);
      if (!forma) throw apiError('Forma de pagamento não encontrada.', 404);
      if (!forma.personalizada) throw apiError('As formas de pagamento padrão não podem ser excluídas.', 400);
      const formasPagamento = state.formasPagamento.filter(item => item.value !== forma.value);
      return save({ ...state, formasPagamento }, { formasPagamento });
    }
    throw apiError('Esta operação ainda não está disponível nesta demonstração local.', 404);
  };

  return { get, post, put, patch, delete: remove };
}

const serializarParams = params => {
  if (!params) return '';
  if (params instanceof URLSearchParams) return params.toString();
  return Object.entries(params).flatMap(([key, value]) => {
    if (value === undefined || value === null) return [];
    return (Array.isArray(value) ? value : [value]).map(item => `${encodeURIComponent(key)}=${encodeURIComponent(item)}`);
  }).join('&');
};

export function createDemoApiAdapter(storage, now) {
  const demoApi = createDemoApi(storage, now);
  return async config => {
    const base = new URL(config.baseURL || 'https://demo.local/api');
    const configuredPath = String(config.url || '').replace(/^\/+/, '');
    const requestUrl = new URL(`${base.pathname.replace(/\/+$/, '')}/${configuredPath}`, base.origin);
    const params = serializarParams(config.params);
    if (params) new URLSearchParams(params).forEach((value, key) => requestUrl.searchParams.set(key, value));
    const route = requestUrl.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
    const path = `${route}${requestUrl.search}`;
    let body = config.data;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    try {
      const result = await demoApi[String(config.method || 'get').toLowerCase()](path, body || {});
      return {
        data: result.data,
        status: result.status || 200,
        statusText: 'OK',
        headers: {},
        config,
        request: null,
      };
    } catch (error) {
      const response = {
        data: error.response?.data || { msg: error.message },
        status: error.response?.status || 500,
        statusText: error.response?.statusText || '',
        headers: {},
        config,
        request: null,
      };
      throw new AxiosError(error.message, AxiosError.ERR_BAD_REQUEST, config, undefined, response);
    }
  };
}
