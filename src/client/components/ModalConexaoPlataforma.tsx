import React, { useState } from 'react';
import { CanalPublicacao, Padroes99Food, PadroesAiqfome, PadroesConexao, PadroesIfood, erpApi, mensagemDe } from '../api';
import logo99 from '../assets/logos/99food.jpg';
import logoAiqfome from '../assets/logos/aiqfome.png';
import logoIfood from '../assets/logos/ifood.png';
import { IconeFechar } from './Icones';
import { Modal } from './Modal';

/**
 * Identidade visual oficial de cada plataforma para os modais de onboarding/conexao.
 * Motivo: cada canal possui regras de negocio e limitacoes tecnicas completamente distintas;
 * usar a logo e a cor oficial evita que o operador confunda regras do iFood, 99Food e aiqfome.
 */
export const TEMA_PLATAFORMA: Record<
  CanalPublicacao,
  {
    nome: string;
    logo: string;
    cor: string;
    corTexto: string;
    fundoSuave: string;
    bordaSuave: string;
    subtitulo: string;
  }
> = {
  IFOOD: {
    nome: 'iFood',
    logo: logoIfood,
    cor: '#EA1D2C',
    corTexto: '#FFFFFF',
    fundoSuave: '#FEF2F2',
    bordaSuave: '#FECACA',
    subtitulo: 'Avisos obrigatórios e padrões do iFood',
  },
  '99FOOD': {
    nome: '99Food',
    logo: logo99,
    cor: '#FFD400',
    corTexto: '#111111',
    fundoSuave: '#FEFCE8',
    bordaSuave: '#FDE047',
    subtitulo: 'Avisos obrigatórios e padrões da 99Food',
  },
  AIQFOME: {
    nome: 'aiqfome',
    logo: logoAiqfome,
    cor: '#7A1FA2',
    corTexto: '#FFFFFF',
    fundoSuave: '#FAF5FF',
    bordaSuave: '#D8B4FE',
    subtitulo: 'Avisos obrigatórios, limitações da API e padrões do aiqfome',
  },
};

const PADROES_IFOOD_INICIAL: PadroesIfood = {
  precificacaoPizza: 'MAIOR_VALOR',
  massaBordaVazia: 'DESATIVADO',
  formatoPizza: 'PIZZA',
  aceiteAutomatico: true,
};

const PADROES_99_INICIAL: Padroes99Food = {
  divisaoPizzaVariada: 'UM_ITEM_POR_TAMANHO',
  massaBordaVazia: 'OMITIR',
  aceiteAutomatico: true,
};

const PADROES_AIQFOME_INICIAL: PadroesAiqfome = {
  culinariaPadrao: 'Pizzas',
  massaBordaVazia: 'OMITIR',
  modoLeituraPedidos: 'MANUAL',
  substituicaoCardapio: 'CONFIRMAR_ANTES',
};

const ETAPAS_POR_CANAL: Record<CanalPublicacao, string[]> = {
  IFOOD: ['1. Conexão', '2. Pizza & Preço', '3. Pedidos & Disputas', '4. Acordo'],
  '99FOOD': ['1. Conexão & Fila', '2. Meia Pizza', '3. Cancelamento & Reembolso', '4. Acordo'],
  AIQFOME: ['1. Conexão & Culinária', '2. Cardápio & Pizza', '3. Limitações de Pedidos', '4. Acordo'],
};

/**
 * Modal guiado por etapas horizontais para conectar uma loja (iFood, 99Food ou aiqfome).
 *
 * Motivo de exigir este fluxo antes de vincular a loja:
 * - No iFood, o lojista precisa configurar no Portal do Parceiro a regra de precificacao de pizza
 *   (maior valor vs soma), senao o valor cobrado do cliente diverge do ERP.
 * - Sem massa/borda cadastrada, os grupos CRUST/EDGE vao desativados (UNAVAILABLE) para nao exibir "Tradicional".
 * - Na 99Food, sabores com preco diferente por tamanho viram um item por tamanho (SKU~TAM) e ha limite de 1 leitura/min.
 * - No aiqfome, e IMPOSSIVEL recusar pedido novo ou cancelar pedido aceito pela API; a importacao substitui o cardapio inteiro.
 * - O termo final registra que o operador leu todos os avisos e definiu os padroes.
 */
export function ModalConexaoPlataforma({
  plataforma,
  padroesSalvos,
  aoFechar,
  aoConcluir,
  notificar,
}: {
  plataforma: CanalPublicacao;
  padroesSalvos?: PadroesConexao;
  aoFechar: () => void;
  aoConcluir: (plataforma: CanalPublicacao) => void;
  notificar: (tipo: 'ok' | 'erro', msg: string) => void;
}) {
  const tema = TEMA_PLATAFORMA[plataforma];
  const etapas = ETAPAS_POR_CANAL[plataforma];
  const [etapa, setEtapa] = useState(0);
  const [salvando, setSalvando] = useState(false);

  const [ifood, setIfood] = useState<PadroesIfood>(() => ({
    ...PADROES_IFOOD_INICIAL,
    ...(padroesSalvos?.IFOOD?.padroes ?? {}),
  }));
  const [ninenine, setNinenine] = useState<Padroes99Food>(() => ({
    ...PADROES_99_INICIAL,
    ...(padroesSalvos?.['99FOOD']?.padroes ?? {}),
  }));
  const [aiqfome, setAiqfome] = useState<PadroesAiqfome>(() => ({
    ...PADROES_AIQFOME_INICIAL,
    ...(padroesSalvos?.AIQFOME?.padroes ?? {}),
  }));

  const jaAceitoAntes = !!padroesSalvos?.[plataforma]?.aceitoEm;
  const [liTudo, setLiTudo] = useState(jaAceitoAntes);

  async function finalizar() {
    if (!liTudo) return;
    setSalvando(true);
    try {
      const padroes = plataforma === 'IFOOD' ? ifood : plataforma === '99FOOD' ? ninenine : aiqfome;
      await erpApi.salvarPadroes(plataforma, padroes, true);
      notificar('ok', `Padrões e ciência de ${tema.nome} registrados.`);
      aoConcluir(plataforma);
    } catch (err) {
      notificar('erro', mensagemDe(err, `Falha ao salvar padrões de ${tema.nome}.`));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal aoFechar={aoFechar}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-label={`Conexão ${tema.nome}`} style={{ maxWidth: 640, padding: 0, overflow: 'hidden' }}>
        {/* Cabecalho com logo e cor oficial da plataforma */}
        <div
          style={{
            background: tema.cor,
            color: tema.corTexto,
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img
              src={tema.logo}
              alt={`Logo ${tema.nome}`}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                objectFit: 'cover',
                border: '2px solid rgba(255,255,255,0.45)',
                background: '#fff',
              }}
            />
            <div>
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Conectar {tema.nome}</h3>
              <div style={{ fontSize: 12, opacity: 0.9 }}>{tema.subtitulo}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={aoFechar}
            title="Fechar"
            aria-label="Fechar"
            style={{ color: tema.corTexto }}
          >
            <IconeFechar />
          </button>
        </div>

        {/* Barra de etapas horizontais (navegacao instantanea 0ms) */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${etapas.length}, 1fr)`,
            gap: 4,
            padding: '10px 20px',
            background: 'var(--bg-subtle, #f8fafc)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          {etapas.map((rotulo, idx) => {
            const ativo = idx === etapa;
            const concluida = idx < etapa;
            return (
              <button
                key={rotulo}
                type="button"
                onClick={() => setEtapa(idx)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: '6px 4px',
                  cursor: 'pointer',
                  textAlign: 'left',
                  borderBottom: `3px solid ${ativo ? tema.cor : concluida ? tema.bordaSuave : 'transparent'}`,
                  fontWeight: ativo ? 700 : 500,
                  fontSize: 12,
                  color: ativo ? 'var(--text)' : 'var(--text-muted)',
                }}
              >
                {rotulo}
              </button>
            );
          })}
        </div>

        {/* Conteudo da etapa atual */}
        <div className="modal-body" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '62vh', overflowY: 'auto' }}>
          {plataforma === 'IFOOD' && etapa === 0 && (
            <>
              <div className="banner" style={{ background: tema.fundoSuave, borderColor: tema.bordaSuave, color: '#1f2937' }}>
                <strong>1. Autenticação e Loja Única por Conexão</strong>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                  O vínculo é feito com o Merchant ID autorizado no Portal do Parceiro iFood. Cada loja iFood só pode ficar ativa em uma conexão por vez.
                </p>
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.55 }}>
                <p style={{ margin: '0 0 8px' }}>
                  <strong>O que você precisa saber antes de vincular:</strong>
                </p>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <li>
                    <strong>Código externo (SKU):</strong> o Hub gera UUIDs estáveis a partir do código do ERP. Se um item for excluído manualmente no Portal do iFood, o Hub gera um sucessor automaticamente.
                  </li>
                  <li>
                    <strong>Pausas e horários:</strong> o iFood controla abertura pelo módulo de disponibilidade/interrupções e suporta turnos (<code>shifts</code>) por item.
                  </li>
                  <li>
                    <strong>Fotos:</strong> são enviadas junto com a publicação em URL HTTPS ou Base64 compatível.
                  </li>
                </ul>
              </div>
            </>
          )}

          {plataforma === 'IFOOD' && etapa === 1 && (
            <>
              <div className="banner" style={{ background: tema.fundoSuave, borderColor: tema.bordaSuave, color: '#1f2937' }}>
                <strong>Atenção obrigatória no Portal do Parceiro (Pizza)</strong>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                  No cadastro de pizza do iFood, você <strong>precisa escolher dentro do Portal do Parceiro iFood</strong> a forma de precificação de pizza multi-sabores (<strong>valor do sabor mais caro</strong> vs <strong>soma proporcional</strong>). Sem configurar no portal, o iFood pode somar os valores das metades!
                </p>
              </div>

              <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                <strong>Massa e Borda opcionais:</strong> quando você cria uma pizza no ERP sem cadastrar massa nem borda, os grupos <code>CRUST</code> e <code>EDGE</code> são enviados como <code>UNAVAILABLE</code> (<strong>desativados</strong>), para nunca aparecer &ldquo;Massa Tradicional&rdquo; ou &ldquo;Sem borda&rdquo; na vitrine.
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>Definir padrões de Pizza no iFood:</div>
                <label className="field">
                  <span className="field-label">Regra de precificação configurada no Portal do Parceiro</span>
                  <select
                    className="input input-sm"
                    value={ifood.precificacaoPizza}
                    onChange={(e) => setIfood({ ...ifood, precificacaoPizza: e.target.value as PadroesIfood['precificacaoPizza'] })}
                  >
                    <option value="MAIOR_VALOR">Valor do sabor mais caro (Recomendado / Padrão Target)</option>
                    <option value="SOMA_FRACOES">Soma proporcional das frações</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Quando pizza não tiver Massa nem Borda cadastrada</span>
                  <select
                    className="input input-sm"
                    value={ifood.massaBordaVazia}
                    onChange={(e) => setIfood({ ...ifood, massaBordaVazia: e.target.value as PadroesIfood['massaBordaVazia'] })}
                  >
                    <option value="DESATIVADO">Manter grupos desativados (UNAVAILABLE) — não exibe Tradicional</option>
                    <option value="TRADICIONAL">Enviar opção padrão ativa (legado)</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Formato padrão de publicação de pizza</span>
                  <select
                    className="input input-sm"
                    value={ifood.formatoPizza}
                    onChange={(e) => setIfood({ ...ifood, formatoPizza: e.target.value as PadroesIfood['formatoPizza'] })}
                  >
                    <option value="PIZZA">Pizza nativa (type PIZZA com Tamanhos e Sabores)</option>
                    <option value="ITENS">Desdobrada em itens comuns por tamanho</option>
                  </select>
                </label>
              </div>
            </>
          )}

          {plataforma === 'IFOOD' && etapa === 2 && (
            <>
              <div style={{ fontSize: 13, lineHeight: 1.55 }}>
                <strong>Operação de Pedidos, Entrega e Disputas no iFood:</strong>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <li>
                    <strong>Aceite e Preparo:</strong> o pedido chega como <code>PLACED</code> e tem prazo curto de confirmação. Pedidos confirmados avançam para preparo.
                  </li>
                  <li>
                    <strong>Entrega própria com código:</strong> quando o iFood envia <code>DELIVERY_DROP_CODE_REQUESTED</code>, a conclusão da entrega exige validar o código de 4 dígitos informado pelo cliente.
                  </li>
                  <li>
                    <strong>Disputas (<code>HANDSHAKE_DISPUTE</code>):</strong> reclamações do cliente têm prazo regressivo curto; se não responder no prazo, o iFood aplica a ação padrão (<code>timeoutAction</code>).
                  </li>
                  <li>
                    <strong>Cancelamento:</strong> permitido via API informando um dos motivos oficiais retornados pelo endpoint de motivos.
                  </li>
                </ul>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 12, border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={ifood.aceiteAutomatico}
                  onChange={(e) => setIfood({ ...ifood, aceiteAutomatico: e.target.checked })}
                />
                <span>
                  <strong>Padrão:</strong> Ativar aceite automático de novos pedidos do iFood ao chegar no ERP
                </span>
              </label>
            </>
          )}

          {plataforma === '99FOOD' && etapa === 0 && (
            <>
              <div className="banner" style={{ background: tema.fundoSuave, borderColor: tema.bordaSuave, color: '#111111' }}>
                <strong>1. Publicação Assíncrona e Limite de Leitura</strong>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                  Na 99Food, o cardápio inteiro é enviado em lote e fica em estado <code>PROCESSANDO</code> até a plataforma concluir. Além disso, a API impõe limite de <strong>1 leitura de cardápio por minuto</strong>.
                </p>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>
                  <strong>Exclusão de item:</strong> quando a 99Food recusa apagar um item (ex: vinculado a promoção ou histórico), o Hub pausa o item automaticamente e registra um aviso.
                </li>
                <li>
                  <strong>Categorias e horários:</strong> suportam grade semanal de turnos por item diretamente no payload da 99Food.
                </li>
              </ul>
            </>
          )}

          {plataforma === '99FOOD' && etapa === 1 && (
            <>
              <div className="banner" style={{ background: tema.fundoSuave, borderColor: tema.bordaSuave, color: '#111111' }}>
                <strong>Como funciona Meia Pizza na 99Food</strong>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                  Diferente do iFood, a 99Food soma proporcionalmente o preço das frações escolhidas pelo cliente. Quando um sabor tem acréscimo diferente por tamanho (ex: 4 fatias vs 8 fatias), o Hub desdobra automaticamente em um item por tamanho (<code>SKU~TAM</code>) para garantir que o cliente pague o valor correto.
                </p>
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                <strong>Massa e Borda opcionais:</strong> se você não cadastrar massa nem borda, esses grupos são <strong>omitidos</strong> na 99Food (nada de grupo vazio ou &ldquo;Tradicional&rdquo;).
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>Definir padrões da 99Food:</div>
                <label className="field">
                  <span className="field-label">Sabores com acréscimo diferente por tamanho</span>
                  <select
                    className="input input-sm"
                    value={ninenine.divisaoPizzaVariada}
                    onChange={(e) => setNinenine({ ...ninenine, divisaoPizzaVariada: e.target.value as Padroes99Food['divisaoPizzaVariada'] })}
                  >
                    <option value="UM_ITEM_POR_TAMANHO">Desdobrar em um item por tamanho (SKU~TAM) — Recomendado</option>
                    <option value="PRECO_UNICO">Manter item único (somente se acréscimo for igual em todos)</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Quando pizza não tiver Massa nem Borda cadastrada</span>
                  <select className="input input-sm" value={ninenine.massaBordaVazia} disabled>
                    <option value="OMITIR">Omitir grupos de Massa e Borda (Padrão automático)</option>
                  </select>
                </label>
              </div>
            </>
          )}

          {plataforma === '99FOOD' && etapa === 2 && (
            <>
              <div style={{ fontSize: 13, lineHeight: 1.55 }}>
                <strong>Regras de Pedidos, Cancelamento e Reembolso na 99Food:</strong>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <li>
                    <strong>Solicitação de cancelamento pelo cliente (<code>orderCancelApply</code>):</strong> se o ERP/loja não responder em <strong>5 minutos</strong>, a 99Food recusa automaticamente.
                  </li>
                  <li>
                    <strong>Solicitação de reembolso (<code>orderRefundApply</code>):</strong> se não houver resposta em <strong>24 horas</strong>, a 99Food aceita o reembolso automaticamente.
                  </li>
                  <li>
                    <strong>Item em falta (<code>adjustItem</code>):</strong> a 99Food permite cancelamento parcial de itens ajustáveis ainda na etapa de preparo.
                  </li>
                  <li>
                    <strong>Pagamento na entrega:</strong> quando o entregador é da plataforma e recebe em dinheiro, é necessário confirmar recebimento (<code>payConfirm</code>).
                  </li>
                </ul>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 12, border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={ninenine.aceiteAutomatico}
                  onChange={(e) => setNinenine({ ...ninenine, aceiteAutomatico: e.target.checked })}
                />
                <span>
                  <strong>Padrão:</strong> Ativar aceite automático de novos pedidos da 99Food
                </span>
              </label>
            </>
          )}

          {plataforma === 'AIQFOME' && etapa === 0 && (
            <>
              <div className="banner" style={{ background: tema.fundoSuave, borderColor: tema.bordaSuave, color: '#1f2937' }}>
                <strong>1. Autenticação OAuth Magalu e Culinária Obrigatória</strong>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                  A loja aiqfome autentica por OAuth do ID Magalu e exige que cada categoria publicada tenha uma <strong>culinária</strong> mapeada (ex: Pizzas, Lanches, Bebidas).
                </p>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>
                  <strong>Taxa de serviço separada:</strong> o aiqfome cobra taxa de serviço da plataforma separada no pedido (<code>itens + entrega + taxa = total</code>). O ERP deve ler o total real sem somar duas vezes.
                </li>
                <li>
                  <strong>Proxy no Hub:</strong> a aiqfome não usa proxy livre; toda operação passa pelos comandos oficiais e pelo pedido unificado do Hub.
                </li>
              </ul>
            </>
          )}

          {plataforma === 'AIQFOME' && etapa === 1 && (
            <>
              <div className="banner" style={{ background: tema.fundoSuave, borderColor: tema.bordaSuave, color: '#1f2937' }}>
                <strong>Cardápio e Pizza no aiqfome (Substituição Completa)</strong>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                  A importação de cardápio do aiqfome <strong>substitui o cardápio inteiro da loja</strong>. Se já houver itens na loja que o sistema não conhece, o envio pede confirmação explícita antes de sobrescrever.
                </p>
              </div>
              <div style={{ fontSize: 13, lineHeight: 1.5 }}>
                <strong>Como funciona Pizza no aiqfome:</strong> tamanhos têm seus próprios grupos obrigatórios (massa/borda apenas se cadastradas — se vazias, <strong>não são enviadas</strong>), sabores vão como itens com preço por tamanho e a cobrança de múltiplos sabores usa o <strong>maior valor</strong>. Fotos são conferidas pelo job contra o cardápio vivo após a importação assíncrona.
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>Definir padrões do aiqfome:</div>
                <label className="field">
                  <span className="field-label">Culinária padrão sugerida para novas categorias</span>
                  <input
                    className="input input-sm"
                    value={aiqfome.culinariaPadrao}
                    onChange={(e) => setAiqfome({ ...aiqfome, culinariaPadrao: e.target.value })}
                    placeholder="Ex: Pizzas"
                  />
                </label>
                <label className="field">
                  <span className="field-label">Substituição do cardápio ao publicar</span>
                  <select
                    className="input input-sm"
                    value={aiqfome.substituicaoCardapio}
                    onChange={(e) => setAiqfome({ ...aiqfome, substituicaoCardapio: e.target.value as PadroesAiqfome['substituicaoCardapio'] })}
                  >
                    <option value="CONFIRMAR_ANTES">Exigir confirmação se houver itens desconhecidos (Recomendado)</option>
                    <option value="AUTOMATICA">Substituir automaticamente pelo cardápio do ERP</option>
                  </select>
                </label>
              </div>
            </>
          )}

          {plataforma === 'AIQFOME' && etapa === 2 && (
            <>
              <div className="banner banner-err" style={{ fontSize: 13 }}>
                <strong>LIMITAÇÃO DA API V2 DO AIQFOME — IMPOSSÍVEL RECUSAR OU CANCELAR PEDIDO VIA API</strong>
                <p style={{ margin: '6px 0 0' }}>
                  A API oficial do aiqfome <strong>não possui endpoint</strong> para recusar um pedido novo nem para cancelar um pedido já aceito. As únicas ações disponíveis via integração são <strong>Aceitar / Marcar como lido</strong> (<code>confirm</code>) e <strong>Marcar como pronto</strong> (<code>readyToPickup</code>).
                </p>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>
                  <strong>Para recusar um pedido novo:</strong> não envie a confirmação de leitura (<code>read</code>). O próprio aiqfome cancela automaticamente por timeout de inatividade.
                </li>
                <li>
                  <strong>Para cancelar um pedido já aceito:</strong> o operador <strong>precisa cancelar manualmente no Geraldo</strong> (painel oficial do aiqfome) ou no chat de suporte. Quando cancelado lá, o aiqfome envia o webhook <code>cancel-order</code> (ou o job de reconciliação busca em pedidos cancelados) e o ERP atualiza automaticamente.
                </li>
              </ul>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                <label className="field">
                  <span className="field-label">Padrão de leitura de novos pedidos do aiqfome</span>
                  <select
                    className="input input-sm"
                    value={aiqfome.modoLeituraPedidos}
                    onChange={(e) => setAiqfome({ ...aiqfome, modoLeituraPedidos: e.target.value as PadroesAiqfome['modoLeituraPedidos'] })}
                  >
                    <option value="MANUAL">Leitura manual no ERP (permite recusar por timeout sem ler) — Recomendado</option>
                    <option value="AUTOMATICO">Marcar como lido automaticamente ao chegar</option>
                  </select>
                </label>
              </div>
            </>
          )}

          {etapa === 3 && (
            <>
              <div className="banner" style={{ background: tema.fundoSuave, borderColor: tema.bordaSuave, color: '#1f2937' }}>
                <strong>Resumo dos Padrões Configurados — {tema.nome}</strong>
                <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13 }}>
                  {plataforma === 'IFOOD' && (
                    <>
                      <li>Precificação no Portal do Parceiro: <strong>{ifood.precificacaoPizza === 'MAIOR_VALOR' ? 'Maior sabor' : 'Soma das frações'}</strong></li>
                      <li>Massa/Borda vazia: <strong>{ifood.massaBordaVazia === 'DESATIVADO' ? 'Desativados (UNAVAILABLE)' : 'Tradicional'}</strong></li>
                      <li>Formato de pizza: <strong>{ifood.formatoPizza}</strong> · Aceite automático: <strong>{ifood.aceiteAutomatico ? 'Sim' : 'Não'}</strong></li>
                    </>
                  )}
                  {plataforma === '99FOOD' && (
                    <>
                      <li>Pizza variada por tamanho: <strong>{ninenine.divisaoPizzaVariada === 'UM_ITEM_POR_TAMANHO' ? 'Um item por tamanho (SKU~TAM)' : 'Item único'}</strong></li>
                      <li>Massa/Borda vazia: <strong>Omitir grupos</strong> · Aceite automático: <strong>{ninenine.aceiteAutomatico ? 'Sim' : 'Não'}</strong></li>
                    </>
                  )}
                  {plataforma === 'AIQFOME' && (
                    <>
                      <li>Culinária padrão: <strong>{aiqfome.culinariaPadrao || 'Não definida'}</strong></li>
                      <li>Substituição de cardápio: <strong>{aiqfome.substituicaoCardapio === 'CONFIRMAR_ANTES' ? 'Confirmar antes' : 'Automática'}</strong></li>
                      <li>Leitura de pedidos: <strong>{aiqfome.modoLeituraPedidos === 'MANUAL' ? 'Manual (permite timeout)' : 'Automática'}</strong></li>
                      <li><strong>Ciente:</strong> impossível recusar ou cancelar pedido pela API do aiqfome (somente via Geraldo).</li>
                    </>
                  )}
                </ul>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: 14,
                  border: `2px solid ${liTudo ? tema.cor : 'var(--border)'}`,
                  borderRadius: 10,
                  background: liTudo ? tema.fundoSuave : 'transparent',
                  cursor: 'pointer',
                  fontSize: 13,
                  lineHeight: 1.45,
                }}
              >
                <input
                  type="checkbox"
                  checked={liTudo}
                  onChange={(e) => setLiTudo(e.target.checked)}
                  style={{ marginTop: 3 }}
                />
                <span>
                  <strong>Eu li tudo e concordo:</strong> li todas as etapas de avisos da plataforma <strong>{tema.nome}</strong>, configurei os padrões acima e estou ciente das regras de pizza, cardápio e limitações operacionais da API (não havendo alegação de falta de aviso posteriormente).
                </span>
              </label>
            </>
          )}
        </div>

        {/* Rodape com navegacao horizontal */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <button type="button" className="btn btn-sm" onClick={() => (etapa > 0 ? setEtapa(etapa - 1) : aoFechar())}>
            {etapa > 0 ? '← Anterior' : 'Cancelar'}
          </button>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Etapa {etapa + 1} de {etapas.length}
          </span>
          {etapa < etapas.length - 1 ? (
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: tema.cor, color: tema.corTexto, borderColor: tema.cor, fontWeight: 600 }}
              onClick={() => setEtapa(etapa + 1)}
            >
              Próximo →
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm"
              disabled={!liTudo || salvando}
              style={{
                background: liTudo ? tema.cor : '#cbd5e1',
                color: liTudo ? tema.corTexto : '#475569',
                borderColor: liTudo ? tema.cor : '#cbd5e1',
                fontWeight: 700,
                cursor: liTudo ? 'pointer' : 'not-allowed',
              }}
              onClick={() => void finalizar()}
            >
              {salvando ? 'Salvando...' : `Concordar e escolher loja ${tema.nome}`}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
