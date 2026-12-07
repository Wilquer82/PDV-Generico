const STORAGE_KEY = 'pdv:entregas-demo:v1';
const STATUS = new Set(['pendente', 'pronto', 'despachado', 'a_caminho', 'entregue', 'cancelado']);

const clone = value => JSON.parse(JSON.stringify(value));
const localDate = date => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(date);

const apiError = (message, status = 400) => {
  const error = new Error(message);
  error.response = { status, data: { msg: message } };
  return error;
};

const createInitialState = now => {
  const current = now();
  const today = current.toISOString();
  const yesterday = new Date(current.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const couriers = [
    { _id: 'demo-entregador-1', nome: 'Rafaela Silva', telefone: '11999990001', ativo: true, status: 'disponivel' },
    { _id: 'demo-entregador-2', nome: 'Diego Lima', telefone: '11999990002', ativo: true, status: 'em_entrega' },
  ];
  const order = ({ id, name, status, date, courierId, total, rua, vendaId }) => ({
    _id: id,
    ...(vendaId ? { vendaId } : {}),
    tokenRastreamento: `DEMO-${id.slice(-4).toUpperCase()}`,
    origem: {
      nomeCliente: name,
      telefone: '11999990000',
      endereco: { rua, numero: '25', bairro: 'Centro' },
    },
    itens: [{ descricao: 'Pedido de demonstração', quantidade: 1, precoUnitario: total }],
    valorTotal: total,
    taxaEntrega: 5,
    status,
    criadoEm: date,
    entregadorId: courierId || null,
    statusHistorico: [{ status, data: date }],
  });

  return {
    pedidos: [
      order({ id: 'demo-pedido-0001', name: 'Ana Martins', status: 'pronto', date: today, total: 32, rua: 'Rua das Flores', vendaId: 'demo-order-sample-1' }),
      order({ id: 'demo-pedido-0002', name: 'Pedro Almeida', status: 'despachado', date: today, courierId: couriers[1]._id, total: 48, rua: 'Avenida Central' }),
      order({ id: 'demo-pedido-0003', name: 'Ana Martins', status: 'pendente', date: today, total: 26, rua: 'Rua do Comércio' }),
      order({ id: 'demo-pedido-0004', name: 'João Ferreira', status: 'entregue', date: yesterday, courierId: couriers[0]._id, total: 54, rua: 'Rua das Palmeiras' }),
    ],
    entregadores: couriers,
    configuracao: {
      _id: 'demo-comercio',
      nome: 'Comércio de Demonstração',
      telefone: '1130000000',
      endereco: 'Rua Principal, 100 - Centro',
      taxaEntregaPadrao: 5,
      taxaPorEntrega: 5,
      configuracao: {
        tempoEstimadoPadraoMin: 35,
        mensagemWhatsApp: '',
      },
    },
  };
};

const hydrateOrder = (order, state) => ({
  ...order,
  origem: { ...order.origem, endereco: { ...order.origem.endereco } },
  itens: order.itens.map(item => ({ ...item })),
  statusHistorico: order.statusHistorico.map(event => ({ ...event })),
  entregadorId: state.entregadores.find(courier => courier._id === order.entregadorId) || null,
});

const makeWhatsAppMessage = (order, state) => {
  const trackingUrl = `${globalThis.location?.origin || 'http://localhost:5173'}/pedido/${order.tokenRastreamento}`;
  const template = state.configuracao.configuracao.mensagemWhatsApp || 'Acompanhe sua entrega: {link}';
  const mensagemPronta = template.includes('{link}') ? template.replaceAll('{link}', trackingUrl) : `${template}\n${trackingUrl}`;
  const telefone = String(order.origem.telefone || '').replace(/\D/g, '');
  return {
    enviado: false,
    mensagemPronta,
    whatsappUrl: telefone ? `https://wa.me/${telefone}?text=${encodeURIComponent(mensagemPronta)}` : '',
    nomeComercio: state.configuracao.nome,
  };
};

export function createDemoDeliveryApi(storage, now = () => new Date()) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new TypeError('O armazenamento da sessão não está disponível para a demonstração.');
  }

  let sequence = 0;

  const writeState = state => storage.setItem(STORAGE_KEY, JSON.stringify(state));
  const readState = () => {
    const stored = storage.getItem(STORAGE_KEY);
    if (stored === null) {
      const initialState = createInitialState(now);
      writeState(initialState);
      return initialState;
    }

    let state;
    try {
      state = JSON.parse(stored);
    } catch {
      throw apiError('Os dados da demonstração nesta sessão estão inválidos. Feche e reabra a aba para iniciar uma nova sessão.', 500);
    }
    if (!Array.isArray(state?.pedidos) || !Array.isArray(state?.entregadores) || !state?.configuracao) {
      throw apiError('Os dados da demonstração nesta sessão estão incompletos.', 500);
    }

    const sampleOrder = state.pedidos.find(order => order._id === 'demo-pedido-0001');
    if (!sampleOrder || sampleOrder.vendaId) return state;

    const migratedState = {
      ...state,
      pedidos: state.pedidos.map(order => order._id === sampleOrder._id
        ? { ...order, vendaId: 'demo-order-sample-1' }
        : order),
    };
    writeState(migratedState);
    return migratedState;
  };

  const save = (state, data, status = 200) => {
    writeState(state);
    return { data: clone(data), status };
  };

  const get = async path => {
    const url = new URL(path, 'https://demo.local');
    const state = readState();

    const saleDeliveryMatch = url.pathname.match(/^\/entregas\/venda\/([^/]+)$/);
    if (saleDeliveryMatch) {
      const vendaId = decodeURIComponent(saleDeliveryMatch[1]);
      const pedido = state.pedidos.find(order => String(order.vendaId || '') === vendaId);
      return { data: { pedido: pedido ? clone(hydrateOrder(pedido, state)) : null } };
    }

    if (url.pathname === '/entregas/pedidos') {
      const page = Math.max(1, Number(url.searchParams.get('pagina')) || 1);
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limite')) || 100));
      const status = url.searchParams.get('status');
      const date = url.searchParams.get('data');
      if (status && !STATUS.has(status)) throw apiError('Status inválido.');
      const filtered = state.pedidos.filter(order =>
        (!status || order.status === status) &&
        (!date || localDate(new Date(order.criadoEm)) === date)
      );
      const pedidos = filtered
        .slice((page - 1) * limit, page * limit)
        .map(order => hydrateOrder(order, state));
      return { data: { pedidos: clone(pedidos), total: filtered.length } };
    }

    if (url.pathname === '/entregas/entregadores') {
      return { data: clone(state.entregadores) };
    }

    if (url.pathname === '/entregas/estatisticas') {
      const today = localDate(now());
      const pedidos = state.pedidos.filter(order => localDate(new Date(order.criadoEm)) === today);
      const entregues = pedidos.filter(order => order.status === 'entregue');
      return {
        data: {
          pendentes: pedidos.filter(order => order.status === 'pendente').length,
          prontos: pedidos.filter(order => order.status === 'pronto').length,
          despachados: pedidos.filter(order => order.status === 'despachado').length,
          emEntrega: pedidos.filter(order => order.status === 'a_caminho').length,
          entregues: entregues.length,
          cancelados: pedidos.filter(order => order.status === 'cancelado').length,
          tempoMedioMin: entregues.length ? 28 : 0,
        },
      };
    }

    if (url.pathname === '/entregas/configuracao') {
      return { data: clone(state.configuracao) };
    }

    throw apiError('Esta operação não está disponível na demonstração local.', 404);
  };

  const post = async (path, body = {}) => {
    const url = new URL(path, 'https://demo.local');
    const state = readState();

    if (url.pathname === '/entregas/pedidos') {
      const nomeCliente = String(body.origem?.nomeCliente || '').trim();
      if (!nomeCliente || !Array.isArray(body.itens) || body.itens.length === 0) {
        throw apiError('Informe o cliente e ao menos um item para criar o pedido.');
      }
      const timestamp = now().toISOString();
      sequence += 1;
      const id = `demo-pedido-${now().getTime()}-${sequence}`;
      const order = {
        ...clone(body),
        _id: id,
        tokenRastreamento: `DEMO-${String(sequence).padStart(4, '0')}`,
        status: 'pronto',
        criadoEm: timestamp,
        entregadorId: null,
        statusHistorico: [{ status: 'pronto', data: timestamp }],
      };
      return save({ ...state, pedidos: [order, ...state.pedidos] }, hydrateOrder(order, state), 201);
    }

    if (url.pathname === '/entregas/entregadores') {
      const nome = String(body.nome || '').trim();
      const telefone = String(body.telefone || '').trim();
      if (!nome || !telefone) throw apiError('Informe o nome e o telefone do entregador.');
      sequence += 1;
      const courierData = Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'senha'));
      const courier = {
        ...courierData,
        _id: `demo-entregador-${Date.now()}-${sequence}`,
        nome,
        telefone,
        ativo: body.ativo !== false,
        status: 'disponivel',
      };
      return save({ ...state, entregadores: [...state.entregadores, courier] }, courier, 201);
    }

    const action = url.pathname.match(/^\/entregas\/pedidos\/([^/]+)\/(despachar|enviar-whatsapp|cancelar|pronto)$/);
    if (!action) throw apiError('Esta operação não está disponível na demonstração local.', 404);
    const [, orderId, operation] = action;
    const order = state.pedidos.find(item => item._id === orderId);
    if (!order) throw apiError('Pedido não encontrado.', 404);

    if (operation === 'enviar-whatsapp') {
      return { data: makeWhatsAppMessage(order, state) };
    }

    if (operation === 'despachar') {
      const courier = state.entregadores.find(item =>
        item._id === body.entregadorId && item.ativo && ['disponivel', 'em_entrega'].includes(item.status)
      );
      if (!courier) throw apiError('Selecione um entregador disponível.');
      if (order.status !== 'pronto') throw apiError('Somente pedidos prontos podem ser despachados.');
      const timestamp = now().toISOString();
      const updatedOrder = {
        ...order,
        status: 'despachado',
        entregadorId: courier._id,
        statusHistorico: [...order.statusHistorico, { status: 'despachado', data: timestamp }],
      };
      const updatedState = {
        ...state,
        pedidos: state.pedidos.map(item => item._id === orderId ? updatedOrder : item),
      };
      return save(updatedState, {
        ...hydrateOrder(updatedOrder, updatedState),
        whatsapp: makeWhatsAppMessage(updatedOrder, updatedState),
      });
    }

    if (operation === 'cancelar' && !String(body.motivo || '').trim()) {
      throw apiError('Informe o motivo do cancelamento.');
    }
    const allowed = operation === 'pronto'
      ? ['pendente']
      : ['pendente', 'pronto', 'despachado'];
    const nextStatus = operation === 'pronto' ? 'pronto' : 'cancelado';
    if (!allowed.includes(order.status)) throw apiError('Este pedido não pode receber essa alteração de status.');
    const updatedOrder = {
      ...order,
      status: nextStatus,
      motivoCancelamento: operation === 'cancelar' ? String(body.motivo).trim() : order.motivoCancelamento,
      statusHistorico: [...order.statusHistorico, { status: nextStatus, data: now().toISOString() }],
    };
    const updatedState = {
      ...state,
      pedidos: state.pedidos.map(item => item._id === orderId ? updatedOrder : item),
    };
    return save(updatedState, hydrateOrder(updatedOrder, updatedState));
  };

  const put = async (path, body = {}) => {
    const url = new URL(path, 'https://demo.local');
    const state = readState();

    if (url.pathname === '/entregas/configuracao') {
      for (const field of ['taxaEntregaPadrao', 'tempoEstimadoPadraoMin']) {
        const value = body[field];
        if (value !== undefined && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
          throw apiError(`O campo ${field} deve ser um número não negativo.`);
        }
      }
      const configuracao = {
        ...state.configuracao,
        ...body,
        taxaPorEntrega: body.taxaEntregaPadrao ?? state.configuracao.taxaPorEntrega,
        configuracao: {
          ...state.configuracao.configuracao,
          tempoEstimadoPadraoMin: body.tempoEstimadoPadraoMin ?? state.configuracao.configuracao.tempoEstimadoPadraoMin,
          mensagemWhatsApp: body.mensagemWhatsApp ?? state.configuracao.configuracao.mensagemWhatsApp,
        },
      };
      return save({ ...state, configuracao }, configuracao);
    }

    const courierMatch = url.pathname.match(/^\/entregas\/entregadores\/([^/]+)$/);
    if (courierMatch) {
      const courierId = courierMatch[1];
      if (!state.entregadores.some(courier => courier._id === courierId)) {
        throw apiError('Entregador não encontrado.', 404);
      }
      const courierData = Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'senha'));
      const entregadores = state.entregadores.map(courier =>
        courier._id === courierId ? { ...courier, ...courierData } : courier
      );
      const updated = entregadores.find(courier => courier._id === courierId);
      return save({ ...state, entregadores }, updated);
    }

    throw apiError('Esta operação não está disponível na demonstração local.', 404);
  };

  const remove = async path => {
    const url = new URL(path, 'https://demo.local');
    const courierMatch = url.pathname.match(/^\/entregas\/entregadores\/([^/]+)$/);
    if (!courierMatch) throw apiError('Esta operação não está disponível na demonstração local.', 404);
    const state = readState();
    const entregadores = state.entregadores.filter(courier => courier._id !== courierMatch[1]);
    if (entregadores.length === state.entregadores.length) throw apiError('Entregador não encontrado.', 404);
    return save({ ...state, entregadores }, null, 204);
  };

  return { get, post, put, delete: remove };
}
