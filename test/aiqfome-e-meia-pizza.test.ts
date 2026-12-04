import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizarProduto } from '../src/server/catalogo/produto.js';
import { acoesDisponiveis } from '../src/server/pedidos/regras.js';
import { MEIA_PIZZA_TESTE } from '../src/shared/exemplos/meia-pizza-teste.js';

test('aiqfome: pedido NOVO permite apenas aceitar (confirm) e nunca recusar/cancelar', () => {
  const acoes = acoesDisponiveis({
    id: 'aqf-1',
    plataforma: 'AIQFOME',
    statusKanban: 'NOVO',
    modalidade: 'ENTREGA_PROPRIA',
    preparoIniciado: false,
    codigoEntrega: null,
    cancelamentoEmAnalise: false,
    pagamentoNaEntrega: false,
    temItensAjustaveis: false,
  });
  assert.deepEqual(
    acoes.map((a) => a.acao),
    ['confirm'],
  );
});

test('aiqfome: pedido em PREPARO permite apenas marcar pronto (readyToPickup) e nunca cancelar', () => {
  const acoes = acoesDisponiveis({
    id: 'aqf-2',
    plataforma: 'AIQFOME',
    statusKanban: 'PREPARO',
    modalidade: 'ENTREGA_PROPRIA',
    preparoIniciado: true,
    codigoEntrega: null,
    cancelamentoEmAnalise: false,
    pagamentoNaEntrega: false,
    temItensAjustaveis: false,
  });
  assert.deepEqual(
    acoes.map((a) => a.acao),
    ['readyToPickup'],
  );
});

test('MEIA_PIZZA_TESTE (000016): normaliza sem massa e sem borda e aceita precos por plataforma incluindo AIQFOME', () => {
  const normalizado = normalizarProduto({
    ...MEIA_PIZZA_TESTE,
    pizza: {
      ...MEIA_PIZZA_TESTE.pizza!,
      sabores: MEIA_PIZZA_TESTE.pizza!.sabores.map((s) => ({
        ...s,
        acrescimoPorTamanhoPlataforma: {
          ...s.acrescimoPorTamanhoPlataforma,
          AIQFOME: s.acrescimoPorTamanho,
        },
      })),
    },
  });
  assert.equal(normalizado.codigo, '000016');
  assert.equal(normalizado.pizza?.massas.length, 0);
  assert.equal(normalizado.pizza?.bordas.length, 0);
  assert.equal(normalizado.pizza?.bordaObrigatoria, false);
  assert.deepEqual(normalizado.pizza?.sabores[0].acrescimoPorTamanhoPlataforma?.AIQFOME, { T4: 15, T8: 25 });
});
