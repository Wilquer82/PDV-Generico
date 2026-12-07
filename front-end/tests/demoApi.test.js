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

  assert.equal(loaded.data.length, 1);
  assert.equal(loaded.data[0]._id, created.data._id);
  assert.equal(loaded.data[0].itens[0].produtoId, product._id);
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
