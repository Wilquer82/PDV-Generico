'use strict';
/**
 * Auxiliar de custo: energia de equipamento.
 * O dono cadastra fritadeira elétrica, geladeira, estufa etc. com potência,
 * horas ligada por dia, dias no mês e tarifa; o sistema calcula kWh e
 * R$/mês, soma nos custos do mês e, se quiser, rateia por venda/produto.
 * Mesma fórmula no servidor: back-end/utils/custoEnergia.js.
 */
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

const EQUIPAMENTOS_SUGERIDOS = [
  { nome: 'Fritadeira elétrica', potenciaW: 3000, horasDia: 6, diasMes: 26 },
  { nome: 'Geladeira', potenciaW: 150, horasDia: 24, diasMes: 30 },
  { nome: 'Estufa', potenciaW: 1000, horasDia: 8, diasMes: 26 },
  { nome: 'Freezer', potenciaW: 200, horasDia: 24, diasMes: 30 },
  { nome: 'Forno elétrico', potenciaW: 2500, horasDia: 4, diasMes: 26 },
];

function calcularEnergiaEquipamento({ potenciaW = 0, horasDia = 0, diasMes = 0, tarifaKwh = 0 } = {}) {
  const kwhMes = round2((Number(potenciaW) / 1000) * Number(horasDia) * Number(diasMes));
  return { kwhMes, custoMes: round2(kwhMes * Number(tarifaKwh)) };
}

/** Soma dos equipamentos ativos, com rateio opcional por venda do mês. */
function resumirEnergia(equipamentos = [], vendasMes = 0) {
  const itens = equipamentos
    .filter((e) => e.ativo !== false)
    .map((e) => ({ ...e, ...calcularEnergiaEquipamento(e) }));
  const kwhMes = round2(itens.reduce((s, e) => s + e.kwhMes, 0));
  const custoMes = round2(itens.reduce((s, e) => s + e.custoMes, 0));
  return {
    itens, kwhMes, custoMes,
    custoPorVenda: vendasMes > 0 ? round2(custoMes / vendasMes) : null,
  };
}

module.exports = { EQUIPAMENTOS_SUGERIDOS, calcularEnergiaEquipamento, resumirEnergia };
