import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoDeliveryApi } from '../src/services/demoDeliveryApi.js';

const createStorage = () => {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    values,
  };
};

test('delivery demo persists orders in the current browser session', async () => {
  const storage = createStorage();
  const now = () => new Date('2026-12-05T15:00:00.000Z');
  const api = createDemoDeliveryApi(storage, now);
  const before = await api.get('/entregas/pedidos?pagina=1&limite=100');

  const created = await api.post('/entregas/pedidos', {
    origem: {
      nomeCliente: 'Cliente de demonstração',
      telefone: '11999990000',
      endereco: { rua: 'Rua de Teste', numero: '10', bairro: 'Centro' },
    },
    itens: [{ descricao: 'Café', quantidade: 1, precoUnitario: 12 }],
    valorTotal: 12,
    taxaEntrega: 3,
  });

  const nextPageLoad = createDemoDeliveryApi(storage, now);
  const after = await nextPageLoad.get('/entregas/pedidos?pagina=1&limite=100');

  assert.equal(after.data.total, before.data.total + 1);
  assert.equal(after.data.pedidos[0]._id, created.data._id);
  assert.equal(after.data.pedidos[0].status, 'pronto');
});

test('delivery demo never persists temporary courier passwords', async () => {
  const storage = createStorage();
  const api = createDemoDeliveryApi(storage, () => new Date('2026-12-05T15:00:00.000Z'));

  const response = await api.post('/entregas/entregadores', {
    nome: 'Entregador de demonstração',
    telefone: '11988880000',
    senha: 'senha-temporaria',
  });

  assert.equal(response.data.nome, 'Entregador de demonstração');
  assert.equal(storage.values.get('pdv:entregas-demo:v1').includes('senha-temporaria'), false);
});

test('delivery demo reports unsupported endpoints as explicit API errors', async () => {
  const api = createDemoDeliveryApi(createStorage(), () => new Date('2026-12-05T15:00:00.000Z'));

  await assert.rejects(api.get('/produtos'), error => {
    assert.equal(error.response.status, 404);
    assert.match(error.response.data.msg, /demonstração/i);
    return true;
  });
});
