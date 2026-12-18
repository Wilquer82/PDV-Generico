import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarEstadoDemo, montarDashboardDemo, montarFinanceiroDemo,
} from '../src/services/aguaDemoSeed.js';

const round2 = (v) => Math.round(v * 100) / 100;

for (const dia of [1, 18, 31]) {
  test(`demo coerente no dia ${dia}: vendas só até hoje, ~20 galões/dia`, () => {
    const hoje = new Date(2026, 11, dia, 15); // 18/12/2026 é o caso real
    const estado = gerarEstadoDemo(hoje);
    const dashboard = montarDashboardDemo(estado, hoje);

    // Nenhuma venda futura nem fora do mês corrente.
    for (const venda of estado.vendas) {
      const data = new Date(venda.entregueEm);
      assert.ok(data <= hoje, `venda futura: ${venda._id}`);
      assert.equal(data.getMonth(), hoje.getMonth());
      assert.equal(data.getFullYear(), hoje.getFullYear());
    }

    // Volume diário de depósito pequeno, inclusive hoje.
    const porDia = new Map();
    estado.vendas.forEach((v) => {
      const d = new Date(v.entregueEm).getDate();
      porDia.set(d, (porDia.get(d) || 0) + v.quantidade);
    });
    assert.equal(porDia.size, dia);
    for (const [d, galoes] of porDia) {
      assert.ok(galoes >= 17 && galoes <= 23, `dia ${d}: ${galoes} galões`);
    }
    assert.ok(dashboard.galoesDia <= dashboard.estoqueCheios);
    assert.equal(dashboard.vendasDiaValor, round2(dashboard.galoesDia * 13));
  });

  test(`demo coerente no dia ${dia}: fechamento PF/PJ bate com o faturado`, () => {
    const hoje = new Date(2026, 11, dia, 15);
    const estado = gerarEstadoDemo(hoje);
    const dashboard = montarDashboardDemo(estado, hoje);
    const { pfConsolidado, pjValor, pjNotas } = dashboard.fechamentoMes;

    assert.equal(round2(pfConsolidado.valor + pjValor), dashboard.vendasMesValor);
    assert.equal(pfConsolidado.vendas + pjNotas,
      estado.vendas.length);

    // Cada documento fiscal referencia vendas do tipo certo, sem sobra.
    const tipoPorCliente = new Map(estado.clientes.map((c) => [c._id, c.tipoPessoa]));
    const vendaPorId = new Map(estado.vendas.map((v) => [v._id, v]));
    const referenciadas = new Set();
    for (const doc of estado.fiscal) {
      const soma = round2(doc.vendaIds.reduce((s, id) => s + vendaPorId.get(id).total, 0));
      assert.equal(doc.valorTotal, soma, doc._id);
      assert.equal(doc.quantidadeVendas, doc.vendaIds.length, doc._id);
      doc.vendaIds.forEach((id) => {
        assert.ok(!referenciadas.has(id), `venda repetida no fiscal: ${id}`);
        referenciadas.add(id);
        const tipo = tipoPorCliente.get(vendaPorId.get(id).clienteId);
        assert.equal(tipo, doc.tipo === 'nfe55' ? 'PJ' : 'PF', id);
      });
    }
    assert.equal(referenciadas.size, estado.vendas.length);
  });

  test(`demo coerente no dia ${dia}: conta do mês fecha com vendas/estoque/fiado`, () => {
    const hoje = new Date(2026, 11, dia, 15);
    const estado = gerarEstadoDemo(hoje);
    const dashboard = montarDashboardDemo(estado, hoje);
    const financeiro = montarFinanceiroDemo(estado, hoje);
    const conta = financeiro.contaDoMes;

    assert.equal(conta.entrou, dashboard.vendasMesValor);
    assert.equal(financeiro.galoesMes, dashboard.galoesMes);
    assert.equal(dashboard.fiadoAberto, 13);
    assert.ok(conta.podeTirar >= 0);
    assert.ok(conta.sobraDoMes >= 0);
    assert.equal(conta.precisaFicarNoCaixa, financeiro.capitalGiroNecessario);
    if (conta.sobraDoMes > 0) {
      assert.equal(
        round2(conta.entrou - conta.custos - conta.impostoReserva - conta.podeTirar),
        conta.sobraDoMes,
      );
    }
    // Compra do mês reconcilia com vendas e estoque final de 48 cheios.
    const compra = estado.movimentos.find((m) => m.tipo === 'entrada_compra');
    assert.ok(compra.cheiosDelta <= dashboard.galoesMes);
    assert.equal(compra.cheiosDelta, Math.max(0, dashboard.galoesMes - 20));
  });
}

test('dia 18: números da tela principal são os de depósito pequeno', () => {
  const hoje = new Date(2026, 11, 18, 15);
  const estado = gerarEstadoDemo(hoje);
  const dashboard = montarDashboardDemo(estado, hoje);
  assert.equal(dashboard.galoesDia, 22);
  assert.equal(dashboard.vendasDiaValor, 286);
  assert.equal(dashboard.galoesMes, 360);
  assert.equal(dashboard.vendasMesValor, 4680);
  assert.equal(dashboard.fechamentoMes.pfConsolidado.valor, 4212);
  assert.equal(dashboard.fechamentoMes.pjValor, 468);
  assert.equal(dashboard.fechamentoMes.pjNotas, 6);
});


test('cada modelo da demo fala a própria língua, sem resíduo de outro nicho', () => {
  const hoje = new Date(2026, 11, 18);
  for (const modelo of ['comercio_simples', 'espetaria', 'restaurante', 'mercado']) {
    const estado = gerarEstadoDemo(hoje, modelo);
    const texto = [
      ...estado.produtos.map((x) => x.nome), ...estado.clientes.map((x) => x.nome),
      ...estado.custosFixos.map((x) => x.nome), ...estado.equipamentos.map((x) => x.nome),
      ...estado.movimentos.map((x) => x.motivo), estado.config.branding.name,
    ].join(' ');
    assert.ok(!/água mineral|galão|vasilhame|depósito/i.test(texto), modelo);
    assert.equal(estado.config.modelo, modelo);
    assert.equal(estado.config.modulos.aguaVasilhame, false, modelo);
    assert.ok(estado.vendas.every((v) => v.vaziosRecolhidos === 0), modelo);
    assert.ok(estado.clientes.every((c) => c.saldoVasilhame === 0), modelo);
  }
  const espetaria = gerarEstadoDemo(hoje, 'espetaria');
  assert.equal(espetaria.config.modulos.fiscalNfe, false);
  assert.match(espetaria.produtos[0].nome, /Espeto/);
  const agua = gerarEstadoDemo(hoje, 'deposito_agua');
  assert.equal(agua.config.modulos.aguaVasilhame, true);
  assert.match(agua.produtos[0].nome, /Água mineral/);
});
