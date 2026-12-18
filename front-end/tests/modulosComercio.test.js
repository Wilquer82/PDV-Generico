import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOGO_MODULOS, MODULOS_PADRAO_ENXUTO, normalizarModulos,
  moduloLigado, moduloDaRota, menuEnxuto,
} from '../src/config/modulosComercio.js';

test('padrão enxuto: núcleo ligado, PDV genérico desligado', () => {
  assert.equal(MODULOS_PADRAO_ENXUTO.aguaVasilhame, true);
  assert.equal(MODULOS_PADRAO_ENXUTO.fiscalNfe, true);
  assert.equal(MODULOS_PADRAO_ENXUTO.fiado, true);
  for (const id of ['comandas', 'mesas', 'delivery', 'cardapio', 'cozinha', 'producao', 'reservas', 'gestaoAvancada']) {
    assert.equal(MODULOS_PADRAO_ENXUTO[id], false, id);
  }
});

test('menu enxuto padrão só tem Meu Comércio', () => {
  const [grupo] = menuEnxuto(null);
  assert.deepEqual(grupo.items.map((i) => i.label), ['Meu Comércio']);
});

test('ligar módulo faz o item aparecer no menu', () => {
  const [grupo] = menuEnxuto({ comandas: true, mesas: true, delivery: true });
  const labels = grupo.items.map((i) => i.label);
  assert.ok(labels.includes('Comandas'));
  assert.ok(labels.includes('Mesas'));
  assert.ok(labels.includes('Delivery'));
  assert.ok(!labels.includes('Cozinha'));
});

test('normalizar completa ausentes e respeita gravados', () => {
  const m = normalizarModulos({ comandas: true, fiado: false });
  assert.equal(m.comandas, true);
  assert.equal(m.fiado, false);
  assert.equal(m.mesas, false);
  assert.equal(Object.keys(m).length, CATALOGO_MODULOS.length);
});

test('rota direta sabe de qual módulo depende', () => {
  assert.equal(moduloDaRota('/comandas'), 'comandas');
  assert.equal(moduloDaRota('/cadastro/mesas'), 'mesas');
  assert.equal(moduloDaRota('/entregas'), 'delivery');
  assert.equal(moduloDaRota('/agua'), null);
  assert.equal(moduloLigado(null, 'comandas'), false);
  assert.equal(moduloLigado({ comandas: true }, 'comandas'), true);
});
