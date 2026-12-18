import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularEnergiaEquipamento, resumirEnergia } from '../src/services/custoEnergia.js';

test('fritadeira 3.000W x 6h x 26 dias x R$ 0,85 = 468 kWh e R$ 397,80', () => {
  const r = calcularEnergiaEquipamento({ potenciaW: 3000, horasDia: 6, diasMes: 26, tarifaKwh: 0.85 });
  assert.equal(r.kwhMes, 468);
  assert.equal(r.custoMes, 397.8);
});

test('resumo soma ativos e rateia por venda', () => {
  const r = resumirEnergia([
    { nome: 'Geladeira', potenciaW: 150, horasDia: 24, diasMes: 30, tarifaKwh: 0.85, ativo: true },
    { nome: 'Desligado', potenciaW: 3000, horasDia: 6, diasMes: 26, tarifaKwh: 0.85, ativo: false },
  ], 54);
  assert.equal(r.kwhMes, 108);
  assert.equal(r.custoMes, 91.8);
  assert.equal(r.custoPorVenda, 1.7);
});
