import React, { useEffect, useState } from 'react';
import { ApiErro, CanalPublicacao, Sessao, erpApi, extrairStatusIfood, pedeConfirmacaoDeTroca } from '../api';
import { Confirmacao, Mudanca, useConfirmar } from './Comuns';
import { IconeAtualizar, IconeFechar } from './Icones';
import { MenuTresPontos } from './MenuTresPontos';
import { Modal } from './Modal';
import { ModalConexaoPlataforma, TEMA_PLATAFORMA } from './ModalConexaoPlataforma';

interface LojaLivre {
  plataforma: string;
  loja: string;
  nome?: string;
  ambiente?: 'PRODUCAO' | 'TESTE';
  appId?: string;
  appNome?: string;
}

/** Minutos da pausa imediata; 0 quando o texto nao e inteiro entre 1 e 1440. */
function minutosDaPausa(texto: string): number {
  const t = texto.trim();
  const n = Number(t);
  return /^\d+$/.test(t) && n >= 1 && n <= 1440 ? n : 0;
}

/** Lojas por aplicativo da 99Food, producao primeiro. Resposta sem esses campos vira uma lista unica, sem titulo. */
function agruparLojas(lojas: LojaLivre[]) {
  const grupos = new Map<string, { chave: string; titulo: string; teste: boolean; lojas: LojaLivre[] }>();
  for (const l of lojas) {
    const chave = `${l.ambiente ?? ''}|${l.appId ?? ''}`;
    const ambiente = l.ambiente === 'TESTE' ? 'Teste' : l.ambiente === 'PRODUCAO' ? 'Produção' : '';
    const grupo = grupos.get(chave) ?? { chave, titulo: [ambiente, l.appNome || l.appId].filter(Boolean).join(' · '), teste: l.ambiente === 'TESTE', lojas: [] };
    grupo.lojas.push(l);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].sort((a, b) => Number(a.teste) - Number(b.teste));
}

export function PainelConexao({
  sessao,
  statusLoja,
  notificar,
  aoAtualizarSessao,
  aoAtualizarStatusLoja,
  aoAbrirLogs,
}: {
  sessao: Sessao;
  statusLoja: any;
  notificar: (tipo: 'ok' | 'erro', msg: string) => void;
  aoAtualizarSessao: () => Promise<void>;
  aoAtualizarStatusLoja: (avisar?: boolean) => Promise<void>;
  aoAbrirLogs: () => void;
}) {
  const [cnpj, setCnpj] = useState(sessao.cnpj || '');
  const [nome, setNome] = useState(sessao.nomeLoja || '');
  const [transporte, setTransporte] = useState<'PULL' | 'PUSH'>(sessao.transporte === 'PULL' ? 'PULL' : 'PUSH');
  const [webhookUrl, setWebhookUrl] = useState(sessao.webhookUrl || 'https://delivery.targetx.com.br/erp-simulador/api/webhook');
  const [salvandoCnpj, setSalvandoCnpj] = useState(false);

  const [livresIfood, setLivresIfood] = useState<any[]>([]);
  const [livres99, setLivres99] = useState<any[]>([]);
  const [livresAiqfome, setLivresAiqfome] = useState<any[]>([]);
  const [buscandoLivres, setBuscandoLivres] = useState(false);
  const [modalPlat, setModalPlat] = useState<CanalPublicacao | null>(null);
  const [modalOnboarding, setModalOnboarding] = useState<CanalPublicacao | null>(null);
  const [linkAuth, setLinkAuth] = useState<{ url: string; tipo: string; instrucao: string; validoPorDias?: number; userCode?: string } | null>(null);
  const [gerandoLink, setGerandoLink] = useState(false);
  const [mostrarListaAdmin, setMostrarListaAdmin] = useState(false);
  const [erroLojas, setErroLojas] = useState('');
  const conectada = !!sessao.cnpj && sessao.temTokenConexao && !sessao.conexaoEncerrada;
  const [ocupadoLoja, setOcupadoLoja] = useState<string | null>(null);
  const [entregas, setEntregas] = useState<any[]>([]);
  const [carregandoEntregas, setCarregandoEntregas] = useState(false);

  const [pausaDesc, setPausaDesc] = useState('Pausa operacional');
  /** Texto do campo: vazio ou fora da faixa e recusado ao enviar, nunca convertido em outro valor. */
  const [pausaMin, setPausaMin] = useState('30');
  /** Pausa a criar ou remover, esperando o operador confirmar. */
  const [confirmarPausa, setConfirmarPausa] = useState<{ remover?: { id: string; nome: string } } | null>(null);
  const [enviandoPausa, setEnviandoPausa] = useState(false);
  const [mostrarDetalhesTecnicos, setMostrarDetalhesTecnicos] = useState(false);
  const [mostrarHomologacaoHub, setMostrarHomologacaoHub] = useState(false);
  const { pedir, dialogo } = useConfirmar();

  async function carregarEntregas(avisar = false) {
    if (!conectada) return setEntregas([]);
    setCarregandoEntregas(true);
    try {
      const lista = await erpApi.listarEntregas();
      setEntregas(Array.isArray(lista) ? lista.slice(0, 15) : []);
    } catch (err) {
      if (avisar) notificar('erro', err instanceof ApiErro ? err.message : 'Erro ao consultar a fila PUSH.');
    } finally {
      setCarregandoEntregas(false);
    }
  }

  function iniciarConexaoPlataforma(plat: CanalPublicacao) {
    if (!conectada) {
      notificar('erro', sessao.conexaoEncerrada ? 'Conexão encerrada. Clique em "Conectar de novo".' : 'Conecte o CNPJ da empresa primeiro.');
      return;
    }
    setModalOnboarding(plat);
  }

  async function abrirModalPlataforma(plat: CanalPublicacao) {
    if (!conectada) {
      notificar('erro', sessao.conexaoEncerrada ? 'Conexão encerrada. Clique em "Conectar de novo".' : 'Conecte o CNPJ da empresa primeiro.');
      return;
    }
    setModalPlat(plat);
    setErroLojas('');
    setLinkAuth(null);
    setMostrarListaAdmin(false);
    setLivresIfood([]);
    setLivres99([]);
    setLivresAiqfome([]);
    setBuscandoLivres(true);
    try {
      const r = await erpApi.lojasLivres(plat);
      const lista = Array.isArray(r)
        ? r
        : plat === 'IFOOD'
          ? (Array.isArray(r?.ifood) ? r.ifood : [])
          : plat === '99FOOD'
            ? (Array.isArray(r?.ninenine) ? r.ninenine : [])
            : (Array.isArray(r?.aiqfome) ? r.aiqfome : []);
      if (plat === 'IFOOD') setLivresIfood(lista);
      else if (plat === '99FOOD') setLivres99(lista);
      else setLivresAiqfome(lista);
    } catch (err) {
      setErroLojas(err instanceof ApiErro ? err.message : `Erro ao consultar lojas disponíveis (${plat}).`);
    } finally {
      setBuscandoLivres(false);
    }
  }

  async function gerarLinkParaLoja(plat: CanalPublicacao) {
    setGerandoLink(true);
    setErroLojas('');
    try {
      const r = await erpApi.gerarLinkAutorizacao(plat);
      setLinkAuth(r);
    } catch (err) {
      setErroLojas(err instanceof ApiErro ? err.message : `Não foi possível gerar o link de autorização (${plat}).`);
    } finally {
      setGerandoLink(false);
    }
  }

  useEffect(() => {
    setCnpj(sessao.cnpj || '');
    setNome(sessao.nomeLoja || '');
    setTransporte(sessao.transporte === 'PULL' ? 'PULL' : 'PUSH');
    if (sessao.webhookUrl) setWebhookUrl(sessao.webhookUrl);
  }, [sessao.cnpj, sessao.nomeLoja, sessao.transporte, sessao.webhookUrl]);

  useEffect(() => {
    if (sessao.conexaoEncerrada) setModalPlat(null);
    void carregarEntregas();
  }, [sessao.conexaoId, conectada]);

  async function conectarCnpj(e?: React.FormEvent, confirmarTroca = false): Promise<void> {
    e?.preventDefault();
    setSalvandoCnpj(true);
    try {
      await erpApi.conectarCnpj({
        cnpj,
        nome,
        transporte,
        ...(transporte === 'PUSH' && webhookUrl ? { webhookUrl } : {}),
        confirmarTroca,
      });
      notificar('ok', `Empresa conectada via ${transporte}. Escolha agora o iFood e/ou 99Food para vincular.`);
      await aoAtualizarSessao();
    } catch (err) {
      if (pedeConfirmacaoDeTroca(err)) {
        return pedir({
          titulo: 'Trocar a empresa conectada?',
          confirmar: 'Trocar e arquivar pedidos',
          aviso: err.message,
          perigo: true,
          conteudo: <Mudanca rotulo="CNPJ" de={sessao.cnpj} para={cnpj.replace(/\D/g, '')} />,
          acao: () => conectarCnpj(undefined, true),
        });
      }
      notificar('erro', err instanceof ApiErro ? err.message : 'Erro ao conectar CNPJ.');
      await aoAtualizarSessao();
    } finally {
      setSalvandoCnpj(false);
    }
  }

  async function vincular(plataforma: string, loja: string) {
    setOcupadoLoja(loja);
    try {
      const r = await erpApi.vincularLoja(plataforma, loja);
      // O Hub responde 200 mesmo com o vinculo ainda pendente: mostra a situacao real
      const vinculo = r?.lojas?.find((l) => l.plataforma === plataforma);
      if (vinculo && vinculo.estado !== 'ATIVA') notificar('erro', `Loja ${plataforma} ainda não está ativa: ${vinculo.pendencias?.map((p) => p.mensagem).join(' ') || vinculo.estado}`);
      else notificar('ok', `Loja ${plataforma} vinculada.`);
      setModalPlat(null);
      await aoAtualizarSessao();
      await aoAtualizarStatusLoja();
    } catch (err) {
      const msg = err instanceof ApiErro ? err.message : 'Falha ao vincular loja.';
      setErroLojas(msg);
      notificar('erro', msg);
      await aoAtualizarSessao();
    } finally {
      setOcupadoLoja(null);
    }
  }

  async function liberar(plataforma: string, loja: string) {
    setOcupadoLoja(loja);
    try {
      await erpApi.liberarLoja(plataforma, loja);
      notificar('ok', `Loja ${plataforma} desvinculada.`);
      await aoAtualizarSessao();
      await aoAtualizarStatusLoja();
    } catch (err) {
      notificar('erro', err instanceof ApiErro ? err.message : 'Falha ao desvincular loja.');
    } finally {
      setOcupadoLoja(null);
    }
  }

  const noCanal = (p: string) => (p === '99FOOD' ? 'na 99Food' : 'no iFood');
  const doCanal = (p: string) => (p === '99FOOD' ? 'da 99Food' : 'do iFood');
  const lojaAtual = (p: string) => sessao.lojas.find((l) => l.plataforma === p && l.estado === 'ATIVA');
  const empresa = `${sessao.nomeLoja || 'Empresa'} (CNPJ ${sessao.cnpj})`;

  const confirmarVinculo = (l: LojaLivre) => {
    const atual = lojaAtual(l.plataforma);
    pedir({
      titulo: `Vincular loja ${doCanal(l.plataforma)}?`,
      confirmar: 'Vincular loja',
      aviso: 'Pedidos e cardápio deste ERP passam a valer na loja escolhida.',
      conteudo: (
        <>
          <span>{empresa}</span>
          <Mudanca rotulo={`Loja ${noCanal(l.plataforma)}`} de={atual ? atual.nome || atual.loja : 'nenhuma'} para={`${l.nome || l.loja}${l.ambiente === 'TESTE' ? ' (teste)' : ''}`} />
          <span className="suave">ID {String(l.loja)}</span>
        </>
      ),
      acao: () => vincular(l.plataforma, String(l.loja)),
    });
  };

  const confirmarDesvinculo = (plataforma: string, loja: string, rotulo: string) =>
    pedir({
      titulo: `Desvincular loja ${doCanal(plataforma)}?`,
      confirmar: 'Desvincular',
      aviso: 'Pedidos e cardápio desta plataforma param de funcionar neste ERP.',
      perigo: true,
      conteudo: (
        <>
          <span>{empresa}</span>
          <Mudanca rotulo={`Loja ${noCanal(plataforma)}`} de={rotulo} para="nenhuma" />
        </>
      ),
      acao: () => liberar(plataforma, loja),
    });

  async function gerarNovoToken() {
    try {
      await erpApi.recuperarToken();
      await aoAtualizarSessao();
      notificar('ok', 'Novo token da loja gravado. O anterior deixou de valer.');
    } catch (err) {
      notificar('erro', err instanceof ApiErro ? err.message : 'Erro ao recuperar token.');
    }
  }

  async function enviarPausa() {
    setEnviandoPausa(true);
    if (confirmarPausa?.remover) await removerPausa(confirmarPausa.remover.id);
    else await criarPausa();
    setEnviandoPausa(false);
    setConfirmarPausa(null);
  }

  async function criarPausa() {
    const minutos = minutosDaPausa(pausaMin);
    if (!minutos) return notificar('erro', 'Duração da pausa: informe um número inteiro de 1 a 1440 minutos.');
    try {
      await erpApi.criarInterrupcao({ description: pausaDesc, durationMinutes: minutos });
      notificar('ok', `Loja pausada no iFood por ${minutos} min.`);
      await aoAtualizarStatusLoja();
    } catch (err) {
      notificar('erro', err instanceof ApiErro ? err.message : 'Erro ao criar pausa.');
    }
  }

  async function removerPausa(id: string) {
    try {
      await erpApi.removerInterrupcao(id);
      notificar('ok', 'Pausa removida e loja retomada.');
      await aoAtualizarStatusLoja();
    } catch (err) {
      notificar('erro', err instanceof ApiErro ? err.message : 'Erro ao remover pausa.');
    }
  }

  const interrupcoes: any[] = Array.isArray(statusLoja?.ifood?.interrupcoes) ? statusLoja.ifood.interrupcoes : [];
  const stIfood = extrairStatusIfood(statusLoja);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Passo 1: Empresa */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>1. Empresa Vinculada</h2>
            {/* Um integrador pode ter varios CNPJs, cada um com a sua conexao e token; este exemplo opera um por vez */}
          </div>
          <MenuTresPontos
            titulo="Opções técnicas da conexão"
            itens={[
              {
                rotulo: mostrarDetalhesTecnicos ? 'Ocultar dados técnicos' : 'Mostrar Conexão ID e detalhes técnicos',
                aoClicar: () => setMostrarDetalhesTecnicos((v) => !v),
              },
              {
                rotulo: 'Gerar novo token desta conexão (invalida o anterior)',
                aoClicar: () =>
                  pedir({
                    titulo: 'Gerar novo token desta conexão?',
                    confirmar: 'Gerar novo token',
                    aviso: 'O token anterior deixa de valer na hora, inclusive em outros sistemas que o usem.',
                    perigo: true,
                    conteudo: <span>{empresa}</span>,
                    acao: gerarNovoToken,
                  }),
              },
              { rotulo: 'Abrir logs HTTP SQLite', separadorAntes: true, aoClicar: aoAbrirLogs },
            ]}
          />
        </div>

        <form onSubmit={conectarCnpj} className="grid-2">
          <div className="field">
            <label className="field-label">CNPJ da Loja</label>
            <input className="input" placeholder="Ex: 11111111000191" value={cnpj} onChange={(e) => setCnpj(e.target.value)} required />
          </div>
          <div className="field">
            <label className="field-label">Nome Fantasia / Identificação</label>
            <input className="input" placeholder="Ex: Lanchonete Target Testes" value={nome} onChange={(e) => setNome(e.target.value)} required />
          </div>
          <div className="field">
            <label className="field-label">Recebimento de pedidos</label>
            <select className="select" value={transporte} onChange={(e) => setTransporte(e.target.value as 'PULL' | 'PUSH')}>
              {/* PUSH: o Hub chama o webhook com HMAC. PULL: o ERP busca em /hub/v1/eventos e confirma o cursor */}
              <option value="PUSH">PUSH (webhook)</option>
              <option value="PULL">PULL (consulta)</option>
            </select>
          </div>
          {transporte === 'PUSH' ? (
            <div className="field">
              <label className="field-label">URL do webhook</label>
              <input className="input" placeholder="https://delivery.targetx.com.br/erp-simulador/api/webhook" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} />
            </div>
          ) : null}
          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={salvandoCnpj}>
              {salvandoCnpj ? 'Conectando...' : sessao.conexaoEncerrada ? 'Conectar de novo' : sessao.cnpj ? 'Atualizar Empresa Conectada' : 'Conectar Empresa ao Hub'}
            </button>
          </div>
        </form>

        {mostrarDetalhesTecnicos ? (
          <pre className="code-block" style={{ marginTop: 12 }}>
            {JSON.stringify(
              {
                integradorCodigo: sessao.integradorCodigo,
                conexaoId: sessao.conexaoId,
                estadoConexao: sessao.estadoConexao,
                temTokenConexao: sessao.temTokenConexao,
                baseUrl: sessao.baseUrl,
              },
              null,
              2,
            )}
          </pre>
        ) : null}
      </div>

      {/* Passo 2: Lojas */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>2. Lojas iFood, 99Food e aiqfome</h2>
            {/* Uma loja ativa por plataforma. Antes de vincular, o operador passa pelo modal de avisos, padroes e acordo. */}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['IFOOD', '99FOOD', 'AIQFOME'] as const).map((plat) => {
              const tema = TEMA_PLATAFORMA[plat];
              return (
                <button
                  key={plat}
                  type="button"
                  className="btn btn-sm"
                  style={{
                    background: tema.cor,
                    color: tema.corTexto,
                    borderColor: tema.cor,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 600,
                  }}
                  onClick={() => iniciarConexaoPlataforma(plat)}
                  disabled={!conectada}
                >
                  <img src={tema.logo} alt="" style={{ width: 16, height: 16, borderRadius: 4, objectFit: 'cover', background: '#fff' }} />
                  Conectar {tema.nome}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="field-label" style={{ marginBottom: 6 }}>
            Lojas Conectadas Nesta Empresa ({sessao.lojas.filter((l) => l.estado === 'ATIVA').length})
          </div>
          {sessao.lojas.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Nenhuma loja vinculada ainda. Use os botões acima para escolher iFood ou 99Food.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {sessao.lojas.map((l) => (
                <div
                  key={`${l.plataforma}-${l.loja || l.estado}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 10,
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {l.nome || (l.loja ? l.loja : 'Aguardando seleção manual')}
                      {(() => {
                        const plat = l.plataforma === '99FOOD' || l.plataforma === 'AIQFOME' ? l.plataforma : 'IFOOD';
                        const t = TEMA_PLATAFORMA[plat];
                        return (
                          <span className="pill" style={{ background: t.cor, color: t.corTexto, borderColor: t.cor, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <img src={t.logo} alt="" style={{ width: 13, height: 13, borderRadius: 3, objectFit: 'cover', background: '#fff' }} />
                            {t.nome}
                          </span>
                        );
                      })()}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Status: {l.estado} {l.loja ? `· ID: ${l.loja}` : ''} {l.lojaExterna ? `· ID na 99Food: ${l.lojaExterna}` : ''}
                    </div>
                    {/* ASSOCIACAO_PENDENTE so significa "escolha a loja": o botao ao lado basta e o texto fica em Logs */}
                    {l.pendencias?.filter((p) => p.codigo !== 'ASSOCIACAO_PENDENTE').map((p) => (
                      <div key={p.codigo} style={{ fontSize: 12, color: 'var(--warn)' }}>
                        {p.mensagem}
                      </div>
                    ))}
                  </div>
                  {l.loja && l.estado === 'ATIVA' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      disabled={!!ocupadoLoja}
                      onClick={() => confirmarDesvinculo(l.plataforma, l.loja, l.nome || l.loja)}
                    >
                      Desvincular
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={!sessao.cnpj}
                      onClick={() => iniciarConexaoPlataforma(l.plataforma === '99FOOD' ? '99FOOD' : l.plataforma === 'AIQFOME' ? 'AIQFOME' : 'IFOOD')}
                    >
                      Escolher loja
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {modalOnboarding ? (
        <ModalConexaoPlataforma
          plataforma={modalOnboarding}
          padroesSalvos={sessao.padroes}
          aoFechar={() => setModalOnboarding(null)}
          notificar={notificar}
          aoConcluir={async (plat) => {
            setModalOnboarding(null);
            await aoAtualizarSessao();
            await abrirModalPlataforma(plat);
          }}
        />
      ) : null}

      {modalPlat ? (
        <Modal aoFechar={() => setModalPlat(null)}>
          <div className="modal-panel" role="dialog" aria-modal="true" aria-label="Lojas disponíveis" style={{ maxWidth: 520 }}>
            <div className="modal-head" style={{ background: TEMA_PLATAFORMA[modalPlat].cor, color: TEMA_PLATAFORMA[modalPlat].corTexto }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <img src={TEMA_PLATAFORMA[modalPlat].logo} alt="" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover', background: '#fff' }} />
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    Lojas disponíveis — {TEMA_PLATAFORMA[modalPlat].nome}
                  </h3>
                  <span style={{ fontSize: 12, opacity: 0.9 }}>
                    Escolha qual loja autorizada deseja vincular a este CNPJ.
                  </span>
                </div>
              </div>
              <button type="button" className="btn-icon" onClick={() => setModalPlat(null)} title="Fechar" aria-label="Fechar" style={{ color: TEMA_PLATAFORMA[modalPlat].corTexto }}>
                <IconeFechar />
              </button>
            </div>
            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Fluxo principal para o usuario normal: Link de Vinculacao Self-Service */}
              <div
                style={{
                  padding: 12,
                  borderRadius: 8,
                  background: TEMA_PLATAFORMA[modalPlat].fundoSuave,
                  border: `1px solid ${TEMA_PLATAFORMA[modalPlat].bordaSuave}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13 }}>
                    {modalPlat === 'AIQFOME'
                      ? 'Link de vinculação — Login com ID Magalu'
                      : modalPlat === '99FOOD'
                        ? 'Link de vinculação — 99Food (válido por 7 dias)'
                        : 'iFood — Aplicativo Centralizado (sem link de ativação)'}
                  </strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {modalPlat !== 'IFOOD' ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ background: TEMA_PLATAFORMA[modalPlat].cor, color: TEMA_PLATAFORMA[modalPlat].corTexto, borderColor: TEMA_PLATAFORMA[modalPlat].cor, fontWeight: 600 }}
                        disabled={gerandoLink}
                        onClick={() => void gerarLinkParaLoja(modalPlat)}
                      >
                        {gerandoLink
                          ? 'Gerando...'
                          : modalPlat === 'AIQFOME'
                            ? 'Gerar link Magalu ID'
                            : 'Gerar link 99Food'}
                      </button>
                    ) : (
                      <a
                        href="https://portal.ifood.com.br"
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm"
                        style={{ background: TEMA_PLATAFORMA.IFOOD.cor, color: TEMA_PLATAFORMA.IFOOD.corTexto, borderColor: TEMA_PLATAFORMA.IFOOD.cor, fontWeight: 600, textDecoration: 'none' }}
                      >
                        Abrir Portal do Parceiro
                      </a>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: 12, color: '#374151' }}>
                  {modalPlat === 'IFOOD' ? (
                    <>
                      O aplicativo da Target no iFood é <strong>Centralizado</strong> (<code>client_credentials</code>), por isso o iFood <strong>não gera link de ativação self-service</strong> (<code>userCode</code> retorna 400). A loja deve ser autorizada no Portal do Parceiro e vinculada pela <strong>lista Admin</strong> abaixo.
                    </>
                  ) : (
                    <>
                      <strong>Regra para o usuário final:</strong> no ERP em produção, o lojista comum deve receber apenas o <strong>link de vinculação</strong> abaixo — nunca a lista global de lojas disponíveis do aplicativo.
                    </>
                  )}
                </div>
                {linkAuth ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
                    <div style={{ fontSize: 12, color: '#1f2937' }}>{linkAuth.instrucao}</div>
                    {linkAuth.userCode ? (
                      <div style={{ fontSize: 12, fontFamily: 'monospace', fontWeight: 700 }}>
                        Código iFood (userCode): {linkAuth.userCode}
                      </div>
                    ) : null}
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <a
                        href={linkAuth.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm btn-primary"
                        style={{ textDecoration: 'none' }}
                      >
                        Abrir link de vinculação
                      </a>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          void navigator.clipboard?.writeText(linkAuth.url);
                          notificar('ok', 'Link copiado para a área de transferência.');
                        }}
                      >
                        Copiar link
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Lista de lojas disponiveis: restrita ao Admin / Homologacao */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border)' }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Área Admin / Homologação (lista global de lojas livres)
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setMostrarListaAdmin((v) => !v)}
                  >
                    {mostrarListaAdmin ? 'Ocultar lista Admin' : 'Mostrar lista Admin'}
                  </button>
                  {mostrarListaAdmin ? (
                    <button type="button" className="btn btn-sm" disabled={buscandoLivres} onClick={() => void abrirModalPlataforma(modalPlat)}>
                      Atualizar lista
                    </button>
                  ) : null}
                </div>
              </div>

              {erroLojas ? (
                <div className="banner banner-err" role="alert">
                  {erroLojas}
                </div>
              ) : null}
              {!mostrarListaAdmin ? null : buscandoLivres ? (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '12px 0' }}>
                  Consultando lojas disponíveis na plataforma {TEMA_PLATAFORMA[modalPlat].nome}...
                </div>
              ) : (modalPlat === 'IFOOD' ? livresIfood : modalPlat === '99FOOD' ? livres99 : livresAiqfome).length === 0 ? (
                erroLojas ? null : (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '12px 0' }}>
                  Nenhuma loja livre para {TEMA_PLATAFORMA[modalPlat].nome}. Autorize o aplicativo da Target no portal da plataforma e abra esta lista de novo.
                </div>
                )
              ) : (
                agruparLojas(modalPlat === 'IFOOD' ? livresIfood : modalPlat === '99FOOD' ? livres99 : livresAiqfome).map((g) => (
                  <React.Fragment key={g.chave}>
                    {g.titulo ? (
                      <div className="field-label" style={{ marginTop: 4 }}>
                        {g.titulo}
                      </div>
                    ) : null}
                    {g.lojas.map((l) => (
                      <div
                        key={`${l.plataforma}-${l.loja}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: 10,
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600 }}>{l.nome || l.loja}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace', wordBreak: 'break-all' }}>{l.loja}</div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={!!ocupadoLoja}
                          onClick={() => confirmarVinculo(l)}
                        >
                          {ocupadoLoja === l.loja ? 'Vinculando...' : 'Vincular'}
                        </button>
                      </div>
                    ))}
                  </React.Fragment>
                ))
              )}
            </div>
          </div>
        </Modal>
      ) : null}
      {dialogo}

      {/* Passo 3: Status e Pausas Programadas */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>3. Horário e pausa imediata (iFood)</h2>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Estado atual: {stIfood.carregado ? stIfood.titulo : sessao.lojas.some((l) => l.estado === 'ATIVA') ? 'Não consultado' : 'Nenhuma loja ativa'}
            </span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => void aoAtualizarStatusLoja(true)}>
            <IconeAtualizar size={14} /> Verificar status
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!minutosDaPausa(pausaMin)) return notificar('erro', 'Duração da pausa: informe um número inteiro de 1 a 1440 minutos.');
            setConfirmarPausa({});
          }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end', marginBottom: 12 }}
        >
          <div className="field" style={{ flex: 1, minWidth: 200 }}>
            <label className="field-label">Motivo da pausa</label>
            <input className="input input-sm" value={pausaDesc} onChange={(e) => setPausaDesc(e.target.value)} required />
          </div>
          <div className="field" style={{ width: 140 }}>
            <label className="field-label">Duração (min)</label>
            <input
              type="number"
              min={1}
              max={1440}
              inputMode="numeric"
              className="input input-sm"
              value={pausaMin}
              onChange={(e) => setPausaMin(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-sm btn-danger">
            Pausar loja agora
          </button>
        </form>

        {interrupcoes.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {interrupcoes.map((it: any) => (
              <div
                key={it.id}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, border: '1px solid var(--border)', borderRadius: 6 }}
              >
                <span style={{ fontSize: 13 }}>{it.description || 'Pausa ativa'}</span>
                <button type="button" className="btn btn-sm" onClick={() => setConfirmarPausa({ remover: { id: it.id, nome: it.description || 'Pausa ativa' } })}>
                  Retomar / Remover
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {confirmarPausa ? (
        <Confirmacao
          titulo={confirmarPausa.remover ? 'Remover a pausa?' : 'Pausar a loja no iFood?'}
          confirmar={confirmarPausa.remover ? 'Remover pausa' : 'Pausar loja agora'}
          perigo={!confirmarPausa.remover}
          ocupado={enviandoPausa}
          aoConfirmar={() => void enviarPausa()}
          aoCancelar={() => setConfirmarPausa(null)}
        >
          <strong>iFood: {sessao.lojas.find((l) => l.plataforma === 'IFOOD')?.nome || 'loja desta conexão'}</strong>
          <span>{confirmarPausa.remover ? `"${confirmarPausa.remover.nome}" será removida e a loja volta a receber pedidos dentro do horário.` : `"${pausaDesc}", por ${minutosDaPausa(pausaMin)} minutos.`}</span>
        </Confirmacao>
      ) : null}

      {/* Passo 4: Webhook & Homologação (Inspeção interna - apenas para testes, não vai para tela final do lojista) */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 16 }}>4. Webhook PUSH & Ferramentas de Homologação</h2>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Transporte: <strong>{sessao.transporte || 'PUSH'}</strong> · Assinatura HMAC: {sessao.temWebhookSegredo ? 'Ativa' : 'Pendente'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={async () => {
                try {
                  const r = await erpApi.avaliarPedido();
                  notificar('ok', `Pedido ${r.pedido?.codigoExibicao || r.pedidoId} disparado via Webhook PUSH.`);
                  if (mostrarHomologacaoHub) setTimeout(() => void carregarEntregas(), 400);
                } catch (err) {
                  notificar('erro', err instanceof ApiErro ? err.message : 'Erro ao disparar avaliação.');
                }
              }}
              disabled={!sessao.cnpj}
            >
              Testar Webhook (Pedido Completo)
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const prox = !mostrarHomologacaoHub;
                setMostrarHomologacaoHub(prox);
                if (prox) void carregarEntregas(true);
              }}
            >
              {mostrarHomologacaoHub ? 'Ocultar fila interna' : 'Inspecionar fila PUSH'}
            </button>
          </div>
        </div>

        {mostrarHomologacaoHub ? (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
              {/* Fila de entregas vista pelo Hub: apoio de homologacao. Um ERP real confia no proprio receptor de webhook */}
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Entregas do Hub</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={async () => {
                    try {
                      await erpApi.reativarPush();
                      const r = await erpApi.reprocessarEntregas();
                      notificar('ok', `PUSH reativado. Reprocessadas: ${r.reprocessadas}.`);
                      await carregarEntregas(true);
                    } catch (err) {
                      notificar('erro', err instanceof ApiErro ? err.message : 'Erro ao reativar o PUSH.');
                    }
                  }}
                  disabled={!sessao.cnpj}
                >
                  Reativar / Reprocessar PUSH
                </button>
                <button type="button" className="btn btn-sm" onClick={() => void carregarEntregas(true)} disabled={carregandoEntregas || !sessao.cnpj}>
                  <IconeAtualizar size={14} /> {carregandoEntregas ? 'Carregando...' : 'Atualizar'}
                </button>
              </div>
            </div>

            {entregas.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Nenhuma entrega PUSH registrada ainda nesta conexão.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="item-table">
                  <thead>
                    <tr>
                      <th>Seq</th>
                      <th>Canal / Tipo</th>
                      <th>Pedido</th>
                      <th>Estado</th>
                      <th>HTTP / Tentativas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entregas.map((en: any) => (
                      <tr key={en.notificacaoId || en.evento}>
                        <td>#{en.seq}</td>
                        <td>
                          <span className="pill">{en.plataforma}</span> {en.tipo}
                        </td>
                        <td style={{ fontSize: 12, fontFamily: 'monospace' }}>{en.pedido || '-'}</td>
                        <td>
                          <span className={`pill ${en.estado === 'DELIVERED' ? 'pill-ok' : en.estado === 'DEAD' ? 'pill-err' : 'pill-warn'}`}>
                            {en.estado}
                          </span>
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          HTTP {en.ultimoStatus ?? '-'} · {en.tentativas}x {en.ultimoErro ? `(${en.ultimoErro})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
