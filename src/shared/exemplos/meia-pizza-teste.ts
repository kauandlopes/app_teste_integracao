import type { ProdutoErp } from '../tipos.js';

/**
 * Produto oficial de referencia extraido da loja de testes (SKU 000016 - Meia Pizza).
 *
 * Motivo de manter este exemplo codificado:
 * 1. Demonstra uma pizza de 2 sabores SEM massas e SEM bordas (`massas: []`, `bordas: []`).
 *    No Hub, quando `massas` e `bordas` estao vazios, o iFood recebe os grupos CRUST e EDGE
 *    com `status: "UNAVAILABLE"` (desativados, sem exibir "Tradicional" ao cliente), enquanto
 *    a 99Food e o aiqfome simplesmente omitem esses grupos.
 * 2. Demonstra `acrescimoPorTamanhoPlataforma` separado para IFOOD (cobranca pelo maior sabor
 *    quando configurado no Portal do Parceiro) e 99FOOD (divisao proporcional por fracao).
 * 3. Demonstra grupos extras obrigatorios (`FINALIZACAO DA PIZZA`) e opcionais (`SUPER WAFFLE`)
 *    convivendo com a estrutura nativa de pizza.
 */
export const MEIA_PIZZA_TESTE: ProdutoErp = {
  codigo: '000016',
  nome: 'Meia Pizza',
  categoria: '2 sabores',
  descricao: '4 ou 8 fatias das pizzas do cardápio.',
  tipo: 'PIZZA',
  disponivel: true,
  foto: '',
  preco: 29.99,
  formatoIfood: 'PIZZA',
  grupos: [
    {
      codigo: 'G1',
      nome: 'SUPER WAFFLE',
      min: 0,
      max: 4,
      opcoes: [
        {
          codigo: 'W-MOR',
          nome: 'WAFFLE MORANGO FLORESTA',
          preco: 22.99,
          disponivel: true,
          precosPlataforma: { IFOOD: 26.99 },
        },
        {
          codigo: 'W-BAN',
          nome: 'WAFFLE BANANA SPLIT',
          preco: 17.99,
          disponivel: true,
          precosPlataforma: { IFOOD: 20.99 },
        },
      ],
    },
    {
      codigo: 'G3',
      nome: 'FINALIZAÇÃO DA PIZZA',
      min: 1,
      max: 1,
      opcoes: [
        { codigo: 'F-PRE', nome: 'PRÉ ASSADA', preco: 0, disponivel: true },
        { codigo: 'F-ASS', nome: 'ASSADA', preco: 0, disponivel: true },
      ],
    },
  ],
  pizza: {
    tamanhos: [
      {
        codigo: 'T4',
        nome: '4 Fatias',
        preco: 29.99,
        pedacos: 4,
        maxSabores: 1,
        disponivel: true,
        precosPlataforma: { IFOOD: 34.99 },
      },
      {
        codigo: 'T8',
        nome: '8 Fatias',
        preco: 49.99,
        pedacos: 8,
        maxSabores: 2,
        disponivel: true,
        precosPlataforma: { IFOOD: 57.99 },
      },
    ],
    sabores: [
      {
        codigo: 'BRO',
        nome: 'Brocólove',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 15, T8: 25 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 17, T8: 29 }, '99FOOD': { T4: 15, T8: 25 } },
        disponivel: true,
      },
      {
        codigo: 'CPL',
        nome: 'Calabrex Plus',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 20, T8: 28 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 23, T8: 32 }, '99FOOD': { T4: 20, T8: 28 } },
        disponivel: true,
      },
      {
        codigo: 'CAL',
        nome: 'Calabrex',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 8, T8: 10 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 9, T8: 12 }, '99FOOD': { T4: 8, T8: 10 } },
        disponivel: true,
      },
      {
        codigo: 'POR',
        nome: 'Portulinda',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 15, T8: 25 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 17, T8: 29 }, '99FOOD': { T4: 15, T8: 25 } },
        disponivel: true,
      },
      {
        codigo: 'PEP',
        nome: 'Pepperoni Econômica',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 5, T8: 0 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 6, T8: 0 }, '99FOOD': { T4: 5, T8: 0 } },
        disponivel: true,
      },
      {
        codigo: 'QUE',
        nome: 'Queijudinha',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 15, T8: 25 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 17, T8: 29 }, '99FOOD': { T4: 15, T8: 25 } },
        disponivel: true,
      },
      {
        codigo: 'QEC',
        nome: 'Queijudinha Economica',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 0, T8: 0 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 0, T8: 0 }, '99FOOD': { T4: 0, T8: 0 } },
        disponivel: true,
      },
      {
        codigo: 'TOR',
        nome: 'Torresmuda',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 20, T8: 28 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 23, T8: 32 }, '99FOOD': { T4: 20, T8: 28 } },
        disponivel: true,
      },
      {
        codigo: 'FRA',
        nome: 'Franguita',
        acrescimo: 0,
        acrescimoPorTamanho: { T4: 15, T8: 23 },
        acrescimoPorTamanhoPlataforma: { IFOOD: { T4: 17, T8: 27 }, '99FOOD': { T4: 15, T8: 23 } },
        disponivel: true,
      },
    ],
    // Sem massa e sem borda: no iFood, CRUST e EDGE ficam desativados (UNAVAILABLE) para nao exibir "Tradicional".
    massas: [],
    bordas: [],
    bordaObrigatoria: false,
  },
};
