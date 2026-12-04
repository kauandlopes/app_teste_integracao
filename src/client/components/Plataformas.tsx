import React, { useEffect, useState } from 'react';
import { casasDemais, CategoriaCriada, CategoriaEspelho, erpApi, formatarMoeda, GrupoEspelho, ItemEspelho, lerPreco, LojaVinculada, mensagemDe, nomeCanal, ResultadoCategoria } from '../api';
import { Contagem, Mudanca, useConfirmar } from './Comuns';
import { IconeAtualizar, IconeSeta } from './Icones';

const CRIACAO: Record<CategoriaCriada['estado'], [string, string]> = {
  CRIADA: ['Criada', 'pill-ok'],
  JA_EXISTE: ['Já existia', 'pill-ok'],
  PROCESSANDO: ['Enviada, processando', 'pill-info'],
  PENDENTE: ['Nasce com o primeiro produto', 'pill-warn'],
  SEM_LOJA: ['Sem loja vinculada', 'pill-warn'],
  ERRO: ['Erro', 'pill-err'],
};

/** O que esta publicado em cada plataforma, com ajustes rapidos para itens que nao sao cadastrados no ERP. */
export function PrecoEditavel({ valor, desabilitado, aoSalvar }: { valor: number; desabilitado?: boolean; aoSalvar: (novo: number) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  const [invalido, setInvalido] = useState('');
  // O campo fica aberto ate o valor mudar: cancelar a confirmacao ou falhar no envio nao apaga o que foi digitado
  useEffect(() => setTexto(null), [valor]);
  if (texto === null) {
    return (
      <button type="button" className="btn btn-sm" disabled={desabilitado} title="Alterar preço" onClick={() => setTexto(String(valor).replace('.', ','))}>
        {formatarMoeda(valor)}
      </button>
    );
  }
  const salvar = () => {
    const novo = lerPreco(texto);
    // Campo vazio nao vira preco zero
    if (!texto.trim() || !Number.isFinite(novo) || novo < 0) return setInvalido('Preço inválido. Use um valor como 10,99.');
    if (casasDemais(novo)) return setInvalido('Use no máximo duas casas decimais.');
    setInvalido('');
    if (novo === valor) setTexto(null);
    else aoSalvar(novo);
  };
  return (
    <span className="linha">
      <input
        className="input input-sm preco"
        autoFocus
        inputMode="decimal"
        aria-label="Novo preço"
        aria-invalid={!!invalido}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            // Sem isto o mesmo Enter acionaria o botao focado na confirmacao que abre
            e.preventDefault();
            salvar();
          }
          if (e.key === 'Escape') setTexto(null);
        }}
      />
      <button type="button" className="btn btn-sm btn-primary" disabled={desabilitado} onClick={salvar}>
        Salvar
      </button>
      <button type="button" className="btn btn-sm" onClick={() => setTexto(null)}>
        Cancelar
      </button>
      {invalido ? <span className="observacao">{invalido}</span> : null}
    </span>
  );
}

export const BotaoDisponivel = ({ disponivel, desabilitado, aoClicar }: { disponivel: boolean; desabilitado?: boolean; aoClicar: () => void }) => (
  <button type="button" className={`pill ${disponivel ? 'pill-ok' : 'pill-err'}`} disabled={desabilitado} onClick={aoClicar} title={disponivel ? 'Pausar' : 'Reativar'}>
    <span className="dot" />
    {disponivel ? 'Disponível' : 'Pausado'}
  </button>
);

export function Plataformas({
  lojas,
  skusDoErp,
  notificar,
  aoAbrirNoErp,
  aoCadastrarNoErp,
}: {
  lojas: LojaVinculada[];
  skusDoErp: Set<string>;
  notificar: (tipo: 'ok' | 'erro', msg: string) => void;
  aoAbrirNoErp: (sku: string) => void;
  aoCadastrarNoErp: (rascunho: { codigo: string; nome: string; categoria: string; descricao: string; preco: number; tipo: 'SIMPLES' | 'PIZZA'; foto?: string }) => void;
}) {
  const [categorias, setCategorias] = useState<CategoriaEspelho[]>([]);
  const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [canal, setCanal] = useState<'IFOOD' | '99FOOD'>('IFOOD');
  const [somenteSemVinculo, setSomenteSemVinculo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [edicaoCategoria, setEdicaoCategoria] = useState<{ id: string | null; nome: string } | null>(null);
  const [diagnostico, setDiagnostico] = useState('');
  const [criada, setCriada] = useState<ResultadoCategoria | null>(null);
  const { pedir, dialogo } = useConfirmar();

  async function carregar(atualizar = false) {
    const r = await erpApi.plataformas(atualizar);
    setCategorias(r.categorias);
    setAtualizadoEm(r.atualizadoEm);
    if (atualizar) setAvisos(r.avisos);
  }
  useEffect(() => {
    void carregar().catch(() => undefined);
  }, []);

  async function executar(tarefa: () => Promise<unknown>, sucesso: string) {
    setOcupado(true);
    try {
      await tarefa();
      await carregar();
      notificar('ok', sucesso);
    } catch (err) {
      notificar('erro', mensagemDe(err, 'Falha na operação.'));
    } finally {
      setOcupado(false);
    }
  }

  /** Sem nova leitura do cardapio: a 99Food aceita 1 por minuto. */
  async function criarNasDuas(nome: string) {
    setOcupado(true);
    setCriada(null);
    try {
      const r = await erpApi.criarCategoria(nome);
      setCriada(r);
      setEdicaoCategoria(null);
      await carregar();
      if (r.ok) notificar('ok', 'Categoria enviada. Veja o resultado por plataforma.');
      else notificar('erro', 'Uma plataforma recusou a categoria. Veja o resultado.');
    } catch (err) {
      notificar('erro', mensagemDe(err, 'Falha ao criar a categoria.'));
    } finally {
      setOcupado(false);
    }
  }

  const doCanal = categorias.filter((c) => c.plataforma === canal);
  const totalSemVinculo = doCanal.reduce((acc, c) => acc + c.itens.filter((it) => !skusDoErp.has(it.sku)).length, 0);
  const categoriasVisiveis = somenteSemVinculo
    ? doCanal.map((c) => ({ ...c, itens: c.itens.filter((it) => !skusDoErp.has(it.sku)) })).filter((c) => c.itens.length > 0)
    : doCanal;
  const loja = lojas.find((l) => l.plataforma === canal && l.estado === 'ATIVA');

  /** Mudanca direta na plataforma: mostra o valor atual, o novo e a loja antes de enviar. */
  const confirmarMudanca = (nome: string, rotulo: string, de: string, para: string, tarefa: () => Promise<unknown>, sucesso: string) =>
    pedir({
      titulo: `Alterar ${rotulo.toLowerCase()} de ${nome}?`,
      confirmar: `Confirmar ${canal === 'IFOOD' ? 'no iFood' : 'na 99Food'}`,
      conteudo: (
        <>
          <strong>
            {nomeCanal(canal)}: {loja?.nome || loja?.loja || 'loja desta conexão'}
          </strong>
          <Mudanca rotulo={rotulo} de={de} para={para} />
          <span className="suave">A mudança vale somente {canal === 'IFOOD' ? 'no iFood' : 'na 99Food'}.</span>
        </>
      ),
      acao: () => executar(tarefa, sucesso),
    });
  const situacao = (status: string) => (status === 'UNAVAILABLE' ? 'Pausado' : 'Disponível');
  const inverso = (status: string) => (status === 'UNAVAILABLE' ? 'AVAILABLE' : 'UNAVAILABLE');

  function grupos(lista: GrupoEspelho[], item: ItemEspelho, nivel = 0): React.ReactNode {
    const doErp = skusDoErp.has(item.sku);
    return lista.map((g) => (
      <div key={g.id} className="grupo-espelho" style={{ marginLeft: nivel * 16 }}>
        <div className="field-label">
          {g.nome} · mínimo {g.min}, máximo {g.max}
          {g.tipoGrupo && g.tipoGrupo !== 'DEFAULT' ? ` · ${g.tipoGrupo}` : ''}
        </div>
        {g.opcoes.map((o) => (
          <React.Fragment key={o.id}>
            <div className="linha linha-espelho">
              <span style={{ flex: 1, minWidth: 140 }}>
                {o.nome}
                {o.sku ? <span className="suave"> · {o.sku}</span> : null}
              </span>
              {o.precosPorTamanho?.length ? (
                <span className="suave" style={{ fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                  {o.precosPorTamanho.map((t) => formatarMoeda(t.preco)).join(' / ')}
                </span>
              ) : (
                <PrecoEditavel
                  valor={o.preco}
                  desabilitado={ocupado || doErp}
                  aoSalvar={(preco) =>
                    confirmarMudanca(o.nome, 'Preço', formatarMoeda(o.preco), formatarMoeda(preco), () => erpApi.ajustarOpcaoPlataforma({ plataforma: canal, optionId: o.id, groupId: g.id, preco }), `Preço de ${o.nome} atualizado.`)
                  }
                />
              )}
              <BotaoDisponivel
                disponivel={o.status !== 'UNAVAILABLE'}
                desabilitado={ocupado || doErp}
                aoClicar={() =>
                  confirmarMudanca(
                    o.nome,
                    'Disponibilidade',
                    situacao(o.status),
                    situacao(inverso(o.status)),
                    () => erpApi.ajustarOpcaoPlataforma({ plataforma: canal, optionId: o.id, status: inverso(o.status) }),
                    `${o.nome}: disponibilidade alterada.`,
                  )
                }
              />
            </div>
            {o.subgrupos?.length ? grupos(o.subgrupos, item, nivel + 1) : null}
          </React.Fragment>
        ))}
      </div>
    ));
  }

  return (
    <div className="pilha">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <div className="toolbar-group">
          {(['IFOOD', '99FOOD'] as const).map((c) => (
            <button key={c} type="button" className={`btn btn-sm ${canal === c ? 'btn-primary' : ''}`} onClick={() => setCanal(c)}>
              {nomeCanal(c)}
            </button>
          ))}
          <span className="suave">{atualizadoEm ? `Lido em ${new Date(atualizadoEm).toLocaleString('pt-BR')}` : 'Ainda não lido das plataformas'}</span>
        </div>
        <div className="toolbar-group">
          {totalSemVinculo > 0 ? (
            <button type="button" className={`btn btn-sm ${somenteSemVinculo ? 'btn-primary' : ''}`} onClick={() => setSomenteSemVinculo((v) => !v)}>
              Sem vínculo ERP ({totalSemVinculo})
            </button>
          ) : null}
          <button type="button" className="btn btn-sm" onClick={() => setEdicaoCategoria({ id: null, nome: '' })}>
            Nova categoria
          </button>
          {canal === 'IFOOD' ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                void erpApi
                  .naoVendaveis('IFOOD')
                  .then((r) => setDiagnostico(JSON.stringify(r, null, 2)))
                  .catch((err) => notificar('erro', mensagemDe(err, 'Falha na consulta.')))
              }
            >
              Itens não vendáveis
            </button>
          ) : null}
          <button type="button" className="btn btn-sm btn-primary" disabled={ocupado} onClick={() => void executar(() => carregar(true), 'Cardápio lido das plataformas.')}>
            <IconeAtualizar size={14} /> {ocupado ? 'Aguarde...' : 'Puxar das plataformas'}
          </button>
        </div>
      </div>
      {canal === '99FOOD' ? <div className="suave">A 99Food permite uma leitura do cardápio por minuto. Criar ou renomear categoria reenvia o cardápio inteiro da loja.</div> : null}
      {avisos.map((a) => (
        <div className="banner banner-warn" key={a}>
          {a}
        </div>
      ))}
      {diagnostico ? (
        <div className="card">
          <div className="linha">
            <strong>Itens não vendáveis</strong>
            <button type="button" className="btn btn-sm" onClick={() => setDiagnostico('')}>
              Fechar
            </button>
          </div>
          <pre className="code-block">{diagnostico}</pre>
        </div>
      ) : null}
      {edicaoCategoria ? (
        <form
          className="card linha"
          onSubmit={(e) => {
            e.preventDefault();
            const { id, nome } = edicaoCategoria;
            if (!id) return void criarNasDuas(nome);
            void executar(async () => {
              await erpApi.alterarCategoria(id, { plataforma: canal, nome });
              setEdicaoCategoria(null);
            }, 'Categoria renomeada.');
          }}
        >
          <strong>
            {edicaoCategoria.id ? `Renomear categoria (${nomeCanal(canal)})` : 'Nova categoria (iFood e 99Food)'}
          </strong>
          <input className="input input-sm" style={{ flex: 1, minWidth: 200 }} autoFocus required value={edicaoCategoria.nome} onChange={(e) => setEdicaoCategoria({ ...edicaoCategoria, nome: e.target.value })} />
          <button type="submit" className="btn btn-sm btn-primary" disabled={ocupado}>
            Salvar
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setEdicaoCategoria(null)}>
            Cancelar
          </button>
        </form>
      ) : null}

      {criada ? (
        <div className="card pilha" role="status">
          <div className="linha">
            <strong style={{ flex: 1 }}>Categoria "{criada.nome}"</strong>
            <button type="button" className="btn btn-sm" onClick={() => setCriada(null)}>
              Fechar
            </button>
          </div>
          {Object.entries(criada.plataformas ?? {}).map(([p, r]) => (
            <div className="linha" key={p}>
              <span>{nomeCanal(p)}</span>
              <span className={`pill ${CRIACAO[r.estado]?.[1] ?? ''}`}>{CRIACAO[r.estado]?.[0] ?? r.estado}</span>
              <span className="suave">
                {r.erro ? `${r.erroCodigo ? `[${r.erroCodigo}] ` : ''}${r.erro}` : r.aviso} {r.retryAfterSegundos ? <Contagem segundos={r.retryAfterSegundos} antes="Pode repetir em" depois="Já pode repetir." /> : null}
              </span>
            </div>
          ))}
          {criada.avisos?.map((a) => (
            <span className="suave" key={a}>
              {a}
            </span>
          ))}
        </div>
      ) : null}

      {!doCanal.length ? <div className="card vazio">Nenhuma categoria em {nomeCanal(canal)}. Use "Puxar das plataformas".</div> : null}
      {doCanal.length > 0 && !categoriasVisiveis.length ? <div className="card vazio">Todos os itens de {nomeCanal(canal)} estão vinculados ao ERP.</div> : null}
      {categoriasVisiveis.map((c, indice) => (
        <div className="card" key={c.id} style={{ padding: 0, overflow: 'hidden' }}>
          <div className="cabecalho-categoria">
            <strong>{c.nome}</strong>
            <div className="linha">
              {canal === 'IFOOD' ? (
                <>
                  <button type="button" className="btn-icon" title="Subir categoria" disabled={ocupado || indice === 0} onClick={() => void executar(() => erpApi.alterarCategoria(c.id, { plataforma: canal, mover: 'subir' }), 'Ordem atualizada.')}>
                <IconeSeta direcao="cima" />
              </button>
              <button type="button" className="btn-icon" title="Descer categoria" disabled={ocupado || indice === doCanal.length - 1} onClick={() => void executar(() => erpApi.alterarCategoria(c.id, { plataforma: canal, mover: 'descer' }), 'Ordem atualizada.')}>
                <IconeSeta direcao="baixo" />
              </button>
                </>
              ) : null}
              <button type="button" className="btn btn-sm" onClick={() => setEdicaoCategoria({ id: c.id, nome: c.nome })}>
                Renomear
              </button>
              {canal === 'IFOOD' ? (
                <BotaoDisponivel
                  disponivel={c.status !== 'UNAVAILABLE'}
                  desabilitado={ocupado}
                  aoClicar={() =>
                    confirmarMudanca(c.nome, 'Disponibilidade', situacao(c.status), situacao(inverso(c.status)), () => erpApi.alterarCategoria(c.id, { plataforma: canal, status: inverso(c.status) }), 'Categoria atualizada.')
                  }
                />
              ) : null}
            </div>
          </div>
          {c.itens.map((it) => {
            const doErp = skusDoErp.has(it.sku);
            const chave = `${c.id}:${it.id}`;
            return (
              <div key={chave} className="item-espelho">
                <div className="linha linha-espelho">
                  {it.imagemUrl?.startsWith('http') ? <img src={it.imagemUrl} alt="" className="miniatura" /> : null}
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <strong>{it.nome}</strong>
                    {it.tipo === 'PIZZA' ? <span className="pill" style={{ marginLeft: 6 }}>Pizza</span> : null}
                    {!doErp ? <span className="pill pill-warn" style={{ marginLeft: 6 }}>Sem vínculo ERP</span> : null}
                    <div className="suave">
                      {it.sku ? `SKU ${it.sku}` : 'Sem SKU'}
                      {!doErp && it.sku ? ' (não encontrado no ERP)' : ''}
                      {it.descricao ? ` · ${it.descricao}` : ''}
                    </div>
                  </div>
                  {doErp ? (
                    <button type="button" className="btn btn-sm" onClick={() => aoAbrirNoErp(it.sku)}>
                      Editar nos produtos do ERP
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        aoCadastrarNoErp({
                          codigo: it.sku || '',
                          nome: it.nome,
                          categoria: c.nome,
                          descricao: it.descricao || '',
                          preco: it.preco,
                          tipo: it.tipo === 'PIZZA' ? 'PIZZA' : 'SIMPLES',
                          foto: it.imagemUrl ?? undefined,
                        })
                      }
                    >
                      Cadastrar no ERP
                    </button>
                  )}
                  {it.grupos?.length ? (
                    <button type="button" className="btn btn-sm" onClick={() => setAberto(aberto === chave ? null : chave)}>
                      {aberto === chave ? 'Ocultar adicionais' : `Adicionais (${it.grupos.length})`}
                    </button>
                  ) : null}
                  <PrecoEditavel
                    valor={it.preco}
                    desabilitado={ocupado || doErp}
                    aoSalvar={(preco) => confirmarMudanca(it.nome, 'Preço', formatarMoeda(it.preco), formatarMoeda(preco), () => erpApi.ajustarItemPlataforma({ plataforma: canal, itemId: it.id, preco }), `Preço de ${it.nome} atualizado.`)}
                  />
                  <BotaoDisponivel
                    disponivel={it.status !== 'UNAVAILABLE'}
                    desabilitado={ocupado || doErp}
                    aoClicar={() =>
                      confirmarMudanca(
                        it.nome,
                        'Disponibilidade',
                        situacao(it.status),
                        situacao(inverso(it.status)),
                        () => erpApi.ajustarItemPlataforma({ plataforma: canal, itemId: it.id, status: inverso(it.status) }),
                        `${it.nome}: disponibilidade alterada.`,
                      )
                    }
                  />
                </div>
                {aberto === chave ? grupos(it.grupos, it) : null}
              </div>
            );
          })}
          {!c.itens.length ? <div className="vazio">Categoria sem itens</div> : null}
        </div>
      ))}
      {dialogo}
    </div>
  );
}
