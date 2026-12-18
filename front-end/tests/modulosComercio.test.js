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

import {
  alternarModulo, validarModulos, modulosDoModelo, previaMenuCliente, NUCLEO,
} from '../src/config/modulosComercio.js';

test('ligar mesa puxa comanda junto, com aviso', () => {
  const { modulos, avisos } = alternarModulo({}, 'mesas', true);
  assert.equal(modulos.mesas, true);
  assert.equal(modulos.comandas, true);
  assert.ok(avisos.some((a) => a.includes('Comandas')));
  assert.deepEqual(validarModulos(modulos), []);
});

test('desligar comanda derruba mesa, reservas e cozinha sem delivery', () => {
  const ligado = modulosDoModelo('restaurante');
  const { modulos, avisos } = alternarModulo({ ...ligado, delivery: false }, 'comandas', false);
  assert.equal(modulos.mesas, false);
  assert.equal(modulos.reservas, false);
  assert.equal(modulos.cozinha, false);
  assert.ok(avisos.length >= 3);
  assert.deepEqual(validarModulos(modulos), []);
});

test('cozinha sobrevive com delivery ligado mesmo sem comanda', () => {
  const { modulos } = alternarModulo(
    { comandas: true, cozinha: true, delivery: true }, 'comandas', false,
  );
  assert.equal(modulos.cozinha, true);
  assert.deepEqual(validarModulos(modulos), []);
});

test('estado inválido é detectado: mesa sem comanda não salva', () => {
  const erros = validarModulos({ mesas: true, comandas: false });
  assert.ok(erros.some((e) => e.includes('Mesas')));
});

test('modelos prontos são válidos e acompanhamento é núcleo', () => {
  for (const modelo of ['comercio_simples', 'deposito_agua', 'espetaria', 'restaurante', 'mercado']) {
    assert.deepEqual(validarModulos(modulosDoModelo(modelo)), [], modelo);
    assert.ok(previaMenuCliente(modulosDoModelo(modelo)).includes('Acompanhamento de vendas'), modelo);
  }
  assert.ok(NUCLEO.some((n) => n.id === 'acompanhamentoVendas'));
  const simples = previaMenuCliente(modulosDoModelo('comercio_simples'));
  assert.ok(simples.includes('Pedido direto + comprovante'));
  assert.ok(!simples.includes('Comandas'));
});
