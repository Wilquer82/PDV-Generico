import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoApiAdapter } from '../src/services/demoApi.js';

const createStorage = () => {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
    values,
  };
};

const request = (adapter, method, url, data, params) => adapter({
  baseURL: 'https://api.example.test/api',
  url,
  method,
  data,
  params,
  headers: {},
});

test('demo API serves a local catalog without making a network request', async () => {
  const adapter = createDemoApiAdapter(createStorage());

  const response = await request(adapter, 'get', '/products/pdv');

  assert.equal(response.status, 200);
  assert.ok(response.data.length > 0);
  assert.ok(response.data.every(product => product.tipo === 'venda'));
});

test('demo API starts with sample open tabs and a paginated sales history', async () => {
  const adapter = createDemoApiAdapter(createStorage(), () => new Date('2026-12-07T15:00:00.000Z'));

  const [tabs, history] = await Promise.all([
    request(adapter, 'get', '/comandas', undefined, { status: 'aberta' }),
    request(adapter, 'get', '/orders', undefined, { pagina: 1, limite: 10 }),
  ]);

  assert.ok(tabs.data.length > 0);
  assert.ok(tabs.data.every(tab => tab.status === 'aberta' && tab.itens.length > 0));
  assert.ok(history.data.dados.length > 0);
  assert.ok(history.data.dados.some(order => order.status === 'pago'));
  assert.equal(history.data.total, history.data.dados.length);
  assert.ok(history.data.totalVendido > 0);
});

test('demo API fills sample data into an existing empty demo session without replacing settings', async () => {
  const storage = createStorage();
  const adapter = createDemoApiAdapter(storage, () => new Date('2026-12-07T15:00:00.000Z'));
  await request(adapter, 'get', '/products/pdv');

  const state = JSON.parse(storage.values.get('pdv:demo-database:v1'));
  storage.setItem('pdv:demo-database:v1', JSON.stringify({
    ...state,
    comandas: [],
    orders: [],
    sampleDataVersion: undefined,
    formasPagamento: [{ value: 'custom', label: 'Personalizada', personalizada: true, taxaPercentual: 1 }],
  }));

  const [tabs, history, paymentSettings] = await Promise.all([
    request(adapter, 'get', '/comandas', undefined, { status: 'aberta' }),
    request(adapter, 'get', '/orders', undefined, { pagina: 1, limite: 10 }),
    request(adapter, 'get', '/payment-settings'),
  ]);

  assert.ok(tabs.data.length > 0);
  assert.ok(history.data.dados.length > 0);
  assert.deepEqual(paymentSettings.data.formasPagamento, [
    { value: 'custom', label: 'Personalizada', personalizada: true, taxaPercentual: 1 },
  ]);
});

test('demo API filters and paginates sample sales using backend query parameters', async () => {
  const adapter = createDemoApiAdapter(createStorage(), () => new Date('2026-12-07T15:00:00.000Z'));

  const paidOrders = await request(adapter, 'get', '/orders', undefined, {
    pagina: 1,
    limite: 1,
    status: 'pago',
  });
  const openOrders = await request(adapter, 'get', '/orders', undefined, {
    pagina: 1,
    limite: 10,
    status: 'abertas',
  });

  assert.equal(paidOrders.data.total, 1);
  assert.equal(paidOrders.data.dados.length, 1);
  assert.equal(paidOrders.data.dados[0].status, 'pago');
  assert.ok(openOrders.data.dados.every(order => ['pendente', 'parcial'].includes(order.status)));
  assert.ok(openOrders.data.totais.totalEmAberto > 0);
});

test('demo API returns linked delivery data and null for a sale without a delivery', async () => {
  const adapter = createDemoApiAdapter(createStorage());

  const [linked, missing] = await Promise.all([
    request(adapter, 'get', '/entregas/venda/demo-order-sample-1'),
    request(adapter, 'get', '/entregas/venda/demo-order-id'),
  ]);

  assert.equal(linked.data.pedido.vendaId, 'demo-order-sample-1');
  assert.equal(linked.data.pedido.origem.nomeCliente, 'Ana Martins');
  assert.deepEqual(missing.data, { pedido: null });
});

test('demo API links the sample delivery in an existing demo session', async () => {
  const storage = createStorage();
  const adapter = createDemoApiAdapter(storage);
  await request(adapter, 'get', '/entregas/pedidos');

  const legacyState = JSON.parse(storage.values.get('pdv:entregas-demo:v1'));
  legacyState.pedidos = legacyState.pedidos.map(order => {
    if (order._id !== 'demo-pedido-0001') return order;
    return Object.fromEntries(Object.entries(order).filter(([key]) => key !== 'vendaId'));
  });
  storage.setItem('pdv:entregas-demo:v1', JSON.stringify(legacyState));

  const linked = await request(adapter, 'get', '/entregas/venda/demo-order-sample-1');
  const migratedState = JSON.parse(storage.values.get('pdv:entregas-demo:v1'));

  assert.equal(linked.data.pedido._id, 'demo-pedido-0001');
  assert.equal(migratedState.pedidos.find(order => order._id === 'demo-pedido-0001').vendaId, 'demo-order-sample-1');
});

test('demo API persists sales in the current session across adapter instances', async () => {
  const storage = createStorage();
  const firstAdapter = createDemoApiAdapter(storage);
  const product = (await request(firstAdapter, 'get', '/products/pdv')).data[0];
  const created = await request(firstAdapter, 'post', '/comandas', {
    tipoAtendimento: 'balcao',
    clienteNome: 'Cliente de demonstração',
    itens: [{ produtoId: product._id, quantidade: 1 }],
  });

  const nextAdapter = createDemoApiAdapter(storage);
  const loaded = await request(nextAdapter, 'get', '/comandas', undefined, { status: 'aberta' });

  assert.equal(loaded.data.length, 3);
  const persisted = loaded.data.find(comanda => comanda._id === created.data._id);
  assert.ok(persisted);
  assert.equal(persisted.itens[0].produtoId, product._id);
  assert.ok(loaded.data.some(comanda => comanda._id === 'demo-comanda-sample-1'));
  assert.equal(storage.values.has('pdv:demo-database:v1'), true);
});

test('demo API keeps payment settings local and persists changes in the session', async () => {
  const storage = createStorage();
  const adapter = createDemoApiAdapter(storage);
  const created = await request(adapter, 'post', '/payment-settings', { nome: 'Vale Refeição', taxaPercentual: 1.5 });
  const value = created.data.formasPagamento.at(-1).value;

  await request(adapter, 'patch', '/contabil/taxas-cartao', {
    tipo: value,
    taxaPercentual: 2,
    nome: 'Vale Alimentação',
  });
  const loaded = await request(createDemoApiAdapter(storage), 'get', '/payment-settings');

  assert.equal(loaded.data.formasPagamento.at(-1).label, 'Vale Alimentação');
  assert.equal(loaded.data.formasPagamento.at(-1).taxaPercentual, 2);
  assert.equal(storage.values.has('pdv:demo-database:v1'), true);

  await request(adapter, 'delete', `/payment-settings/${value}`);
  const afterDelete = await request(adapter, 'get', '/payment-settings');
  assert.ok(afterDelete.data.formasPagamento.every(forma => forma.value !== value));
});

test('demo API reports unsupported routes as a clear local-demo error', async () => {
  const adapter = createDemoApiAdapter(createStorage());

  await assert.rejects(request(adapter, 'get', '/unknown'), error => {
    assert.equal(error.response.status, 404);
    assert.match(error.response.data.msg, /demonstração/i);
    return true;
  });
});
