'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validarModulos, resolverDependencias, modulosDoModelo,
} = require('../utils/catalogoModulos');
const { calcularEnergiaEquipamento } = require('../utils/custoEnergia');

test('servidor: mesa sem comanda é inválido e não salva', () => {
  assert.ok(validarModulos({ mesas: true }).some((e) => e.includes('Mesas')));
});

test('servidor: resolver liga dependências (mesa puxa comanda, produção puxa insumos)', () => {
  const { modulos, ligadosJunto } = resolverDependencias({ mesas: true, producao: true });
  assert.equal(modulos.comandas, true);
  assert.equal(modulos.insumos, true);
  assert.ok(ligadosJunto.includes('comandas'));
  assert.deepEqual(validarModulos(modulos), []);
});

test('servidor: modelos prontos válidos', () => {
  for (const modelo of ['comercio_simples', 'deposito_agua', 'espetaria', 'restaurante', 'mercado']) {
    assert.deepEqual(validarModulos(modulosDoModelo(modelo)), [], modelo);
  }
});

test('servidor: energia fritadeira confere à mão', () => {
  assert.deepEqual(
    calcularEnergiaEquipamento({ potenciaW: 3000, horasDia: 6, diasMes: 26, tarifaKwh: 0.85 }),
    { kwhMes: 468, custoMes: 397.8 },
  );
});
