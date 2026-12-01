# Tutorial: operacoes de loja no Hub V1

Passo a passo para o desenvolvedor do ERP consumir as rotas de loja do Hub V1: abrir, fechar, pausar, alterar horarios e dados, e gerenciar areas de entrega e categorias da 99Food. O tutorial cobre somente as rotas de loja (`/hub/v1/conexao/loja/...`). Pedidos, cardapio e conexao tem documentos proprios, listados na secao 8.

Referencias principais:

- Guia rapido: `docs/06-integracoes/hub/GUIA-RAPIDO-ERP-1-1.md`
- OpenAPI do integrador: `docs/06-integracoes/hub/openapi-integrador-v1.json`
- Codigo de referencia do consumo (simulador do ERP): `/var/www/app-balanço/erp-simulador/src/server/conexao/rotas.ts`, com a validacao local em `/var/www/app-balanço/erp-simulador/src/server/conexao/validacao.ts`

Convencao usada nos exemplos:

- `<TOKEN_INTEGRACAO_HUBP>`: token da integracao (`hubp_...`), usado somente para conectar e recuperar o token da conexao.
- `<TOKEN_CONEXAO_HUBI>`: token operacional da conexao (`hubi_...`), usado em todas as rotas de loja.
- `<SEU_ERP>/<VERSAO>`: identificacao do seu sistema no `User-Agent`.
- Nenhum valor real aparece neste documento. Os exemplos usam placeholders.

---

## 1. Pre-requisitos

### 1.1 Chaves e onde guardar

| Chave | Prefixo | Para que serve | Onde guardar |
|---|---|---|---|
| Token da integracao | `hubp_` | Conectar o CNPJ e recuperar o token da conexao | Cofre de segredos ou variavel de ambiente do servidor |
| Token da conexao | `hubi_` | Todas as rotas deste tutorial | Cofre de segredos ou variavel de ambiente do servidor |

Regras obrigatorias:

- Nunca escreva token em codigo, em teste, em log, em commit ou em documentacao. Use variavel de ambiente ou cofre.
- Repositorio com `.env` deve ignorar esse arquivo no git.
- Quando o token vazar, troque pelo endpoint de recuperacao (secao 1.3). O token anterior deixa de valer na hora.
- Os logs do seu sistema devem registrar o `requestId` e o `codigo` do erro, nunca o cabecalho `Authorization`.

Exemplo de configuracao local (valores de exemplo, sem segredos):

```bash
export HUB_BASE="https://delivery.targetx.com.br/api/v1"
export HUB_TOKEN="<TOKEN_CONEXAO_HUBI>"
```

### 1.2 Conexao e loja vinculada

Antes de qualquer rota de loja, a conexao precisa existir e ter uma loja vinculada. O fluxo completo esta no Passo 1 e no Passo 2 do guia rapido. Resumo:

1. Conectar o CNPJ com o token da integracao: `POST /hub/v1/integracao/conectar`, com `Authorization: Bearer <TOKEN_INTEGRACAO_HUBP>`.
2. Listar lojas livres: `GET /hub/v1/conexao/lojas-disponiveis`, com o token da conexao.
3. Vincular a loja: `POST /hub/v1/conexao/lojas`.

Sem loja vinculada, as rotas de loja respondem `404 LOJA_NAO_ENCONTRADA` (a correcao de 28/11 precisa estar publicada no ambiente; versoes anteriores respondem `200` vazio em `GET loja/status`, ver secao 3.1).

### 1.3 Obter o token da conexao

Se o token `hubi_` ainda nao existe ou foi perdido:

```bash
curl -X POST "$HUB_BASE/hub/v1/integracao/recuperar-token" \
  -H "Authorization: Bearer <TOKEN_INTEGRACAO_HUBP>" \
  -H "Content-Type: application/json" \
  -H "User-Agent: <SEU_ERP>/<VERSAO>" \
  -d '{"cnpj":"<CNPJ_DA_CONEXAO>"}'
```

Se houver mais de uma conexao ativa, o Hub responde `409 CONEXAO_AMBIGUA` com a lista em `detalhes.conexoes`. Repita informando `"conexaoId": "<ID_CONEXAO>"`.

### 1.4 Cabecalhos e ambiente

- Todas as rotas usam `Authorization: Bearer <TOKEN_CONEXAO_HUBI>`.
- Envie um `User-Agent` proprio. A protecao de borda pode responder `403` com `error code: 1010` a alguns User-Agents padrao de bibliotecas; essa resposta nao segue o formato de erro do Hub.
- Corpo em JSON, com `Content-Type: application/json`. O limite e 1 MB.
- Ambiente de teste: use somente a loja de teste da conexao de homologacao. Nunca use loja de cliente real para simular pedido, alterar cardapio ou testar pausa.

---

## 2. Mapa de rotas de loja

Todas as rotas abaixo ficam sob `https://delivery.targetx.com.br/api/v1` e usam o token da conexao.

| # | Metodo e caminho | Plataforma | Para que serve |
|---|---|---|---|
| 1 | `GET /hub/v1/conexao/loja/status` (`?plataforma=`) | iFood e 99Food | Estado atual e pausas ativas |
| 2 | `POST /hub/v1/conexao/loja/status` | Somente 99Food | Abrir, fechar, pausar ou reabrir (rota antiga) |
| 3 | `POST /hub/v1/conexao/loja/interrupcoes` | Somente iFood | Criar pausa programada |
| 4 | `DELETE /hub/v1/conexao/loja/interrupcoes/{interrupcaoId}` | Somente iFood | Remover pausa |
| 5 | `GET /hub/v1/conexao/loja/horarios` | Somente iFood | Ler horarios no formato original (`shifts`) |
| 6 | `PUT /hub/v1/conexao/loja/horarios` | Somente iFood | Gravar horarios no formato original (uso legado) |
| 7 | `GET /hub/v1/conexao/loja/dados` (`?plataforma=`) | iFood e 99Food | Ler dados e horarios por plataforma |
| 8 | `PATCH /hub/v1/conexao/loja/dados` (`?plataforma=`) | iFood e 99Food | Alterar horarios, preparo, telefones, feriados e outros |
| 9 | `POST /hub/v1/conexao/loja/funcionamento` (`?plataforma=`) | iFood e 99Food | Abrir, fechar, pausar, modo ocupado e normal |
| 10 | `GET /hub/v1/conexao/loja/categorias` | Somente 99Food | Categorias aceitas pela 99Food |
| 11 | `GET /hub/v1/conexao/loja/areas-entrega` | Somente 99Food | Listar areas de entrega |
| 12 | `POST /hub/v1/conexao/loja/areas-entrega` | Somente 99Food | Criar area de entrega |
| 13 | `PUT /hub/v1/conexao/loja/areas-entrega` | Somente 99Food | Alterar area de entrega (exige `ids`) |
| 14 | `DELETE /hub/v1/conexao/loja/areas-entrega?ids=a,b` | Somente 99Food | Remover areas (ate 50 ids) |

Escolha recomendada para um ERP novo:

- Para status, abrir, fechar, pausar e modo ocupado: use as rotas 1, 7 e 9, que atendem os dois canais com a mesma semantica.
- Para horarios, telefones, tempo de preparo e feriados: use a rota 8 (`PATCH dados`).
- As rotas 2 a 6 continuam validas por compatibilidade. Use-as somente se o sistema ja as usa.

Regra de plataforma: `?plataforma=IFOOD` ou `?plataforma=99FOOD` limita a operacao a uma plataforma. Sem o parametro, a operacao vale para todas as lojas ativas da conexao. A loja e sempre a da conexao; nao existe parametro de loja.

Ids de loja no corpo (`storeId`, `merchantId`, `shop_id` e similares) nao devem ser enviados. `PATCH loja/dados`, `POST loja/funcionamento` e `POST loja/interrupcoes` recusam o corpo com `400 REQUISICAO_INVALIDA`, e a mensagem diz qual chave foi recusada. Em `PUT loja/horarios` o `storeId` e ignorado.

---

## 3. Operacoes, uma por uma

Cada operacao traz o que faz, um exemplo de corpo com placeholders, a resposta esperada e os erros possiveis com o codigo. Todo erro segue o formato:

```json
{ "erro": "<MENSAGEM>", "codigo": "<CODIGO>", "detalhes": {}, "requestId": "<REQUEST_ID>" }
```

Trate sempre o campo `codigo`. Os nomes de campos de resposta abaixo foram observados nos testes de 28/11 e no guia rapido. Valide-os contra a sua conexao antes de fixar o parser.

### 3.1 GET `/conexao/loja/status`

Faz: le o estado da loja e as pausas ativas do iFood. Sem `?plataforma`, traz as duas plataformas.

```bash
curl "$HUB_BASE/hub/v1/conexao/loja/status?plataforma=IFOOD" \
  -H "Authorization: Bearer $HUB_TOKEN" \
  -H "User-Agent: <SEU_ERP>/<VERSAO>"
```

Resposta: `200` com um objeto por plataforma. Para o iFood, a lista de interrupcoes traz `id`, `descricao`, `inicio` e `fim`. Guarde o `id` para remover a pausa depois.

Erros:

| HTTP e codigo | Quando |
|---|---|
| `401 TOKEN_INVALIDO` | Token ausente, errado ou revogado |
| `404 LOJA_NAO_ENCONTRADA` | Conexao sem loja ativa (versoes sem a correcao de 28/11 respondem `200` vazio) |
| `400 PLATAFORMA_INVALIDA` | Valor de `plataforma` diferente de `IFOOD` ou `99FOOD` |
| `429` | Limite de chamadas; respeite `Retry-After` |
| `502` / `503` | Falha da plataforma ou Hub indisponivel; pode repetir |

### 3.2 POST `/conexao/loja/status` (somente 99Food, rota antiga)

Faz: altera o status da loja na 99Food. A rota nova equivalente e a 9 (`POST funcionamento`). Use esta somente se o sistema ja a usa.

Corpo:

```json
{ "acao": "PAUSAR", "pauseTime": 1, "pauseReasonCode": 1002 }
```

- `acao`: `ABRIR`, `FECHAR`, `PAUSAR` ou `REABRIR`.
- `pauseTime` (obrigatorio em `PAUSAR`): `1` = 10 minutos, `2` = 20 minutos, `3` = 30 minutos, `4` = ate o fim do dia (valores da documentacao oficial da 99Food).
- `pauseReasonCode` (obrigatorio em `PAUSAR`): de `1001` a `1006` (1001 falha de equipamento, 1002 falta temporaria de equipe, 1003 falta de insumos, 1004 proximidade do fechamento, 1005 excesso de salao, 1006 outro motivo).

Resposta: `200`. Confira o estado por plataforma no corpo, e valide o formato no OpenAPI. Limite: 1 comando por minuto por loja.

Erros:

| HTTP e codigo | Quando |
|---|---|
| `400 REQUISICAO_INVALIDA` | `acao` fora da lista ou `pauseTime`/`pauseReasonCode` ausente em `PAUSAR` |
| `400 PLATAFORMA_INVALIDA` | Chamada com `?plataforma=IFOOD` (use a rota 3) |
| `422 NAO_SUPORTADO_NA_PLATAFORMA` | Acao nao permitida pela 99Food no estado atual |
| `429` | Limite de 1 comando por minuto; respeite `Retry-After` |
| `504 COMANDO_RESULTADO_INCERTO` | A 99Food nao respondeu; o comando pode ter sido aplicado. Consulte `GET status` antes de repetir |

### 3.3 POST `/conexao/loja/interrupcoes` (somente iFood)

Faz: cria uma pausa programada no iFood. Sem `start`, a pausa comeca agora.

Corpo:

```json
{
  "description": "<MOTIVO_DA_PAUSA>",
  "durationMinutes": 30,
  "start": "<AAAA-MM-DDTHH:mm:ss>",
  "end": "<AAAA-MM-DDTHH:mm:ss>"
}
```

- `durationMinutes`: inteiro de 1 a 10080. Padrao: 30.
- `start` e `end`: opcionais, no horario de Brasilia, formato `AAAA-MM-DDTHH:mm:ss`. `end` deve ser depois de `start`. Se informar `end`, nao precisa de `durationMinutes`.
- Campos fora do esquema sao recusados com `400`.

Resposta: `200`. Guarde o `id` da pausa para o `DELETE`. `GET status` lista o `id` de cada pausa ativa, e use esse dado se a resposta do `POST` nao trouxer o `id`.

Erros:

| HTTP e codigo | Quando |
|---|---|
| `400 REQUISICAO_INVALIDA` | `durationMinutes` fora da faixa, formato de `start`/`end` invalido, `end` antes de `start`, ou campo desconhecido |
| `409 IFOOD_PAUSA_JA_EXISTE` | Ja existe pausa cobrindo o periodo. Consulte `GET status` e, se for o caso, envie `ABRIR` antes |
| `401`, `404` | Token ou loja |
| `429` | Limite de chamadas |
| `502`, `503`, `504` | Falha da plataforma. No `504`, consulte antes de repetir |

### 3.4 DELETE `/conexao/loja/interrupcoes/{interrupcaoId}` (somente iFood)

Faz: remove uma pausa pelo `id`. Substitua `<ID_INTERRUPCAO>` pelo id obtido em `GET status` ou no `POST`.

```bash
curl -X DELETE "$HUB_BASE/hub/v1/conexao/loja/interrupcoes/<ID_INTERRUPCAO>" \
  -H "Authorization: Bearer $HUB_TOKEN" \
  -H "User-Agent: <SEU_ERP>/<VERSAO>"
```

O `id` aceita letras, numeros, `_` e `-`, com no maximo 64 caracteres. Outro formato recebe `400`.

Resposta: `200`. Se o iFood informar que a pausa ja nao existe, a resposta ainda e `200` com `jaRemovida: true`. Trate esse caso como sucesso.

Erros:

| HTTP e codigo | Quando |
|---|---|
| `400 REQUISICAO_INVALIDA` | `id` com formato invalido |
| `429 IFOOD_PAUSA_RECEM_CRIADA` | Pausa criada ha poucos segundos. Espere e tente de novo |
| `409`, `502`, `503`, `504` | Conflito, falha da plataforma ou resultado incerto |

### 3.5 GET `/conexao/loja/horarios` (somente iFood)

Faz: le os horarios no formato original do iFood (`shifts`). Use a rota 7 para o formato unificado.

Resposta: `200` com a lista de turnos do iFood. Erros: `401`, `404`, `429`, `502`, `503`.

### 3.6 PUT `/conexao/loja/horarios` (somente iFood, uso legado)

Faz: grava horarios no formato original do iFood. Prefira a rota 8.

Corpo: no formato `shifts` da API do iFood. Este corpo nao tem esquema validado no servidor. Erros de formato chegam como erro do iFood, nao como erro do Hub. O `storeId` enviado e ignorado.

Erros: `400`, `401`, `404`, `409`, `429`, `502`, `503`, `504`.

### 3.7 GET `/conexao/loja/dados`

Faz: le os dados e horarios da loja por plataforma. Use antes de alterar, para guardar o estado inicial.

```bash
curl "$HUB_BASE/hub/v1/conexao/loja/dados?plataforma=99FOOD" \
  -H "Authorization: Bearer $HUB_TOKEN" \
  -H "User-Agent: <SEU_ERP>/<VERSAO>"
```

Resposta: `200` com `plataformas.<PLATAFORMA>` contendo `ok`, `loja`, `dados`, `editaveis`, `naoEditaveis`, `recursos`, `funcionamento`, `observacoes` e `falhas`. Quando uma secao nao veio, a plataforma informa em `falhas`. Campo `null` significa que a plataforma nao informa aquele dado.

Erros: `400 PLATAFORMA_INVALIDA`, `401`, `404`, `409`, `422`, `429`, `502`, `503`.

### 3.8 PATCH `/conexao/loja/dados`

Faz: altera horarios e dados editaveis da loja. Envie somente os campos que mudam. Esta e a rota recomendada para horarios.

```bash
curl -X PATCH "$HUB_BASE/hub/v1/conexao/loja/dados?plataforma=99FOOD" \
  -H "Authorization: Bearer $HUB_TOKEN" \
  -H "Content-Type: application/json" \
  -H "User-Agent: <SEU_ERP>/<VERSAO>" \
  -d '{
    "horarios": [
      { "dia": 1, "faixas": [ { "inicio": "11:00", "fim": "15:00" }, { "inicio": "18:00", "fim": "23:00" } ] },
      { "dia": 6, "faixas": [ { "inicio": "00:00", "fim": "24:00" } ] }
    ],
    "tempoPreparoMinutos": 30,
    "telefones": [ { "ddi": "55", "numero": "<TELEFONE_DA_LOJA>", "tipo": "CELULAR" } ],
    "feriados": [ { "data": "<AAAA-MM-DD>", "fechado": true } ]
  }'
```

Corpo: campos aceitos: `horarios`, `feriados`, `tempoPreparoMinutos`, `telefones`, `imagens`, `categorias`, `aceitePedidos` e `solicitacoesCliente`. O que nao e editavel por API (nome, endereco, localizacao, modalidade de entrega) e recusado com `CAMPO_NAO_EDITAVEL`. Campo fora da lista e recusado com `CAMPO_DESCONHECIDO`.

Regras de horario:

- `dia`: `1` = segunda ate `7` = domingo. `horarios` substitui a semana inteira: dia ausente fica fechado. Dia repetido e recusado.
- `fim` menor que `inicio` passa da meia-noite. `fim` pode ser `24:00`.
- Faixa com `inicio` igual a `fim` e recusada. A faixa de `23:59` ate `24:00` e recusada.
- `tempoPreparoMinutos`: de 1 a 180 (aplicado na 99Food).
- `feriados`: sem remocao. Para reabrir uma data, reenvie com `fechado: false` e as faixas. `fechado: true` nao leva faixas, e `fechado: false` exige faixas. A 99Food nao devolve feriados na consulta.
- `imagens`: voltam como `EM_ANALISE`. Confira depois em `dados.imagens`.
- `aceitePedidos`: `API` (so o seu sistema confirma) ou `APP_E_API` (o app da loja tambem confirma).

Resposta: `200` quando ao menos uma plataforma teve sucesso. Confira `ok` e `parcial`. `ok` e `true` quando tudo que foi pedido entrou em ao menos uma plataforma e nada falhou. `NAO_SUPORTADO` nao e falha.

```json
{ "ok": false, "parcial": true,
  "plataformas": {
    "IFOOD":  { "estado": "APLICADO",
                "campos": { "horarios": { "estado": "APLICADO" }, "tempoPreparoMinutos": { "estado": "NAO_SUPORTADO", "motivo": "<MOTIVO>" } } },
    "99FOOD": { "estado": "FALHOU",
                "campos": { "horarios": { "estado": "FALHOU", "erro": { "status": 429, "codigo": "PLATAFORMA_ERRNO_10005", "retryAfterSegundos": 42 } } } } } }
```

Sem nenhuma plataforma com sucesso, o HTTP e o do erro, e o detalhe vem em `detalhes.plataformas`. Repita somente as plataformas que falharam, com `?plataforma=`.

Erros:

| HTTP e codigo | Quando |
|---|---|
| `400 CAMPO_NAO_EDITAVEL` | Campo que so se altera no portal do parceiro ou da 99Food |
| `400 CAMPO_DESCONHECIDO` | Chave fora do esquema |
| `400 REQUISICAO_INVALIDA` | Valor invalido (`detalhes.campo`), ou corpo vazio |
| `400 PLATAFORMA_INVALIDA` | `plataforma` diferente de `IFOOD` ou `99FOOD` |
| `400 PLATAFORMA_HTTP_400`, `PLATAFORMA_ERRNO_<n>` | Recusa da plataforma (detalhe em `detalhes`) |
| `422 NAO_SUPORTADO_NA_PLATAFORMA` | Nenhuma plataforma da requisicao permite o que foi pedido. Nada foi enviado |
| `429` | Limite de chamadas; respeite `Retry-After` |
| `504 COMANDO_RESULTADO_INCERTO` | Pode ter sido aplicado. Consulte `GET dados` antes de repetir |

### 3.9 POST `/conexao/loja/funcionamento`

Faz: abre, fecha, pausa, coloca em modo ocupado ou normaliza a loja. Esta e a rota principal de operacao.

```bash
curl -X POST "$HUB_BASE/hub/v1/conexao/loja/funcionamento?plataforma=IFOOD" \
  -H "Authorization: Bearer $HUB_TOKEN" \
  -H "Content-Type: application/json" \
  -H "User-Agent: <SEU_ERP>/<VERSAO>" \
  -d '{ "acao": "PAUSAR", "duracaoMinutos": 30, "descricao": "<MOTIVO>" }'
```

Campos:

- `acao` (obrigatorio): `ABRIR`, `FECHAR`, `PAUSAR`, `OCUPADO` ou `NORMAL`.
- `duracaoMinutos`: de 1 a 10080 no iFood; ate 30 na 99Food (valores de 10 em 10 minutos, mais o fim do dia). Em `PAUSAR`, envie `duracaoMinutos` ou `ateFimDoDia: true`, nunca os dois.
- `ateFimDoDia`: `true` pausa ate o fim do dia.
- `descricao`: ate 255 caracteres (iFood).
- `codigoMotivo`: de 1001 a 1006 (99Food).
- `acrescimoPreparoMinutos`: de 1 a 30, somente em `OCUPADO` (99Food).
- `duracaoMinutos` em `OCUPADO`: de 1 a 180, padrao 60 (99Food).
- `aberturaAutomatica`: boolean, somente 99Food, padrao `true`.

Efeito por plataforma:

| Acao | iFood | 99Food |
|---|---|---|
| `ABRIR` | Remove as pausas em vigor. Pausas agendadas ficam. Fora do horario, a loja continua fechada | Abre, ou revoga o fechamento. Depende do cardapio aceito e de itens a venda |
| `FECHAR` | Cria pausa de 7 dias (secao 4.2) | Fecha ate um novo `ABRIR` |
| `PAUSAR` | Cria pausa pelo tempo informado | Pausa de 10, 20 ou 30 minutos, ou ate o fim do dia. So com a loja aberta |
| `OCUPADO` / `NORMAL` | Nao existe | Modo ocupado e volta ao normal |

Resposta: `200` com `acao` e, por plataforma, `estado`:

- `APLICADO`: a plataforma aplicou.
- `ENVIADO`: a 99Food aceitou. A situacao final chega no evento `shopStatus`, e voce deve conferir com `GET status`.
- `FALHOU`: a plataforma recusou. Veja o motivo no detalhe.
- `NAO_SUPORTADO`: a plataforma nao faz a operacao. Nao e falha.

Erros:

| HTTP e codigo | Quando |
|---|---|
| `400 REQUISICAO_INVALIDA` | Campo invalido, ou `PAUSAR` sem duracao ou sem `ateFimDoDia` |
| `400 NINENINE_DURACAO_NAO_SUPORTADA` | Pausa de 99Food acima de 30 minutos sem `ateFimDoDia` |
| `400` com ids no corpo | Chave de id de loja recusada |
| `409 IFOOD_PAUSA_JA_EXISTE` | Ja existe pausa no periodo. Envie `ABRIR` antes |
| `422 NAO_SUPORTADO_NA_PLATAFORMA` | Acao nao permitida pela plataforma no estado atual |
| `422` | Recusa da 99Food sem corpo detalhado (ver a secao 4.3) |
| `429 IFOOD_PAUSA_RECEM_CRIADA` | Pausa criada ha poucos segundos. Espere |
| `429` | Limite de chamadas. Respeite `Retry-After` |
| `502 PLATAFORMA_HTTP_<5xx>` | Falha da plataforma; pode repetir depois de consultar |
| `504 COMANDO_RESULTADO_INCERTO` | Resultado incerto. Consulte `GET status` antes de repetir |

### 3.10 GET `/conexao/loja/categorias` (somente 99Food)

Faz: lista as categorias aceitas pela 99Food, para usar em `categorias` no `PATCH dados`.

Resposta: `200` com a lista de categorias. Erros: `401`, `404`, `409`, `422`, `429`, `502`, `503`.

### 3.11 GET `/conexao/loja/areas-entrega` (somente 99Food)

Faz: lista as areas de entrega da loja. Vale somente para loja com entrega propria.

Resposta: `200` com a lista de areas e os `ids`. Os `ids` servem para `PUT` e `DELETE`.

Erros: `401`, `404`, `409`, `422`, `429`, `502`, `503`. O `422` aparece quando o aplicativo nao tem permissao da 99Food para a API de areas (mensagem "This app does not have the permission to call this API"). Nesse caso, trate o problema com a 99Food antes de tentar de novo.

### 3.12 POST `/conexao/loja/areas-entrega` (somente 99Food)

Faz: cria uma area de entrega.

Corpo (circulo):

```json
{
  "tipo": "CIRCULO",
  "raioKm": 5,
  "tempoEntregaMinutos": 40,
  "horarios": [ { "inicio": "11:00", "fim": "23:00" } ],
  "taxaEntrega": 7.9
}
```

- `tipo`: `CIRCULO` ou `POLIGONO`. Em `CIRCULO`, use `raioKm`. Em `POLIGONO`, use `pontos` com 3 ou mais itens: `[{ "latitude": <LAT>, "longitude": <LON> }]`, ate 500.
- `tempoEntregaMinutos`: ate 240.
- `taxaEntrega`: em reais, de 0 a 1000.
- `horarios`: obrigatorio.
- Nao envie `ids` neste metodo. A chave `ids` existe somente em `PUT`. Se enviar, a resposta e `400` com a chave recusada.
- Limite da 99Food: 10 criacoes por minuto.

Erros: `400 REQUISICAO_INVALIDA` (inclui chave desconhecida), `401`, `404`, `409`, `422`, `429`, `502`, `503`, `504`.

### 3.13 PUT `/conexao/loja/areas-entrega` (somente 99Food)

Faz: altera uma area existente. O corpo traz `ids` (da listagem da rota 11) e a configuracao completa.

Corpo: mesmos campos da criacao, mais `ids`:

```json
{
  "ids": [ "<ID_AREA>" ],
  "tipo": "CIRCULO",
  "raioKm": 6,
  "tempoEntregaMinutos": 40,
  "horarios": [ { "inicio": "11:00", "fim": "23:00" } ],
  "taxaEntrega": 8.5
}
```

Limite da 99Food: 10 alteracoes por minuto. Erros: os mesmos do `POST`.

### 3.14 DELETE `/conexao/loja/areas-entrega?ids=a,b` (somente 99Food)

Faz: remove uma ou mais areas. Os `ids` vao separados por virgula na query, com no maximo 50.

```bash
curl -X DELETE "$HUB_BASE/hub/v1/conexao/loja/areas-entrega?ids=<ID_AREA_1>,<ID_AREA_2>" \
  -H "Authorization: Bearer $HUB_TOKEN" \
  -H "User-Agent: <SEU_ERP>/<VERSAO>"
```

Limite da 99Food: 3 remocoes por minuto. Erros: os mesmos do `POST`, mais `400 REQUISICAO_INVALIDA` quando passa de 50 ids.

---

## 4. Cuidados

### 4.1 Limites da 99Food

A 99Food limita as chamadas por loja. O Hub repassa o limite e devolve `429` com `Retry-After`. Regras para o seu ERP:

- Consulta da loja (`GET status`, `GET dados`): 1 por minuto. A leitura pode levar ate 2 minutos para refletir uma mudanca recente.
- Dados e horarios (`PATCH dados`): 1 chamada por minuto. Aceite de pedidos, solicitacoes de cliente e situacao sao outras chamadas, cada uma com seu limite. Um unico `PATCH` por minuto com as partes juntas gasta menos limite do que varios.
- Areas de entrega: 10 criacoes e 10 alteracoes por minuto; 3 listagens e 3 remocoes por minuto.
- Comandos de status (`POST funcionamento` na 99Food): 1 comando por minuto.
- Na pratica, espere pelo menos 65 segundos entre duas chamadas de escrita da mesma loja. Use esse intervalo como padrao do seu ERP, nao como excecao.
- Resposta `429`: aguarde `Retry-After` (ou `retryAfterSegundos` no detalhe) antes de qualquer nova chamada. Reenviar antes do prazo gera novo `429`.
- Os limites valem por loja no Hub. A documentacao oficial da 99Food descreve o limite por aplicacao. A duvida de escopo esta aberta com a 99Food; ate la, respeite o limite mais restritivo.
- Detalhe de loja: o Hub guarda a leitura por 55 segundos. Uma leitura feita perto do limite pode ainda receber `10005`. Trate `10005` na leitura como "use o dado anterior", sem registrar falha.

### 4.2 Pausa de 7 dias do iFood

No iFood, `FECHAR` cria uma pausa de duracao fixa de 7 dias. Pontos de atencao:

- O Hub nao renova a pausa sozinho. Depois de 7 dias o iFood reabre a loja, mas o seu ERP continua mostrando fechado ate a proxima leitura de status.
- Para manter a loja fechada por mais tempo, renove antes do vencimento: envie `ABRIR` e depois `FECHAR` (ou crie nova pausa). Recomendacao: renove a cada 6 dias. Entre os dois comandos a loja fica aberta por alguns segundos.
- Antes de criar pausa, consulte `GET status`. Nao crie outra se ja houver uma pausa cobrindo o periodo. O iFood aceita pausas sobrepostas, e as pausas se acumulam. Por isso, `ABRIR` remove as pausas em vigor, mas um teste de 28/11 registrou pausa que nao sumiu depois de abrir (ver secao 7).
- Pausa curta: use `POST interrupcoes` com `durationMinutes` ou `POST funcionamento` com `PAUSAR`. A duracao aceita pelo Hub vai de 1 minuto a 7 dias.
- O `DELETE` de pausa recente (criada ha poucos segundos) responde `429 IFOOD_PAUSA_RECEM_CRIADA`. Espere e tente de novo.

### 4.3 99Food: pausar, fechar, abrir e reabrir

A 99Food recusa algumas operacoes conforme o estado da loja. Os casos abaixo vem da documentacao oficial da 99Food (`docs/oficiais/99food/store.md`) e dos testes de 28/11.

- `PAUSAR` so funciona com a loja aberta. Pausada, a loja so aceita ser fechada, nao o contrario sem abrir antes.
- `ABRIR` pode ser recusado por cardapio nao aceito (codigo 11040) ou por falta de itens a venda (codigo 10001). Nos testes de 28/11, `ABRIR` e `REABRIR` retornaram `422` sem corpo detalhado, e a loja continuou fechada. Antes de reabrir pela API, confira se o cardapio foi aceito e se ha itens a venda.
- Abrir fora do horario de funcionamento nao e permitido.
- Loja fechada manualmente pelo app ou pelo portal da 99Food so reabre pelo app ou pelo portal. A API pode nao surtir efeito (Manual Override). Deixe um caminho de reabertura manual no seu processo operacional.
- Modo ocupado (`OCUPADO`): duracao de 1 a 180 minutos, acrescimo de preparo de 1 a 30 minutos. Volte ao normal com `NORMAL`.
- Fechar (`FECHAR`) na 99Food nao e o mesmo que pausar ate o fim do dia. `FECHAR` exige reabertura manual, e `PAUSAR` com `ateFimDoDia` volta sozinho no inicio do proximo horario de funcionamento. Confira a regra na primeira vez com `GET status`.

### 4.4 Outros cuidados

- Resultado incerto (`504 COMANDO_RESULTADO_INCERTO`): a plataforma pode ter aplicado o comando. Consulte o estado antes de repetir. Repetir abrir ou fechar sem consultar pode desfazer uma mudanca feita.
- Escolha a plataforma com `?plataforma=` em toda operacao. Sem o parametro, a operacao vale para todas as lojas da conexao.
- `PATCH dados` sem `?plataforma=` envia horarios, preparo e telefones para as duas plataformas na mesma chamada. Se uma delas recusar, o resultado e parcial. Quando quiser mudar uma so, use `?plataforma=`.
- Horarios substituem a semana inteira. Envie todos os dias que devem ter funcionamento.
- Feriados nao sao removidos por API. Para reabrir uma data, reenvie com `fechado: false` e as faixas.
- Nao envie ids de loja no corpo.
- Erros `5xx` e `429` podem repetir, mas somente depois de consultar o estado e respeitar o intervalo.

---

## 5. Fluxo recomendado

Vale para todas as operacoes abaixo:

1. Leia o estado atual: `GET /conexao/loja/status?plataforma=<PLATAFORMA>` e `GET /conexao/loja/dados?plataforma=<PLATAFORMA>`. Guarde o resultado.
2. Envie a operacao com `?plataforma=` explicito.
3. Leia a resposta por plataforma (`estado`). Nao trate `200` como sucesso total sem olhar cada plataforma.
4. Confira o efeito depois do intervalo: iFood costuma refletir na hora; a 99Food pode levar ate 2 minutos. Use `GET status`.
5. Em `429`, espere `Retry-After`. Em `504`, consulte antes de repetir.

### 5.1 Fechar a loja

- iFood: `POST funcionamento` com `{ "acao": "FECHAR" }` e `?plataforma=IFOOD`. Cria pausa de 7 dias. Guarde a data de fim e agende a renovacao (secao 4.2).
- 99Food: `POST funcionamento` com `{ "acao": "FECHAR" }` e `?plataforma=99FOOD`. A loja so volta com `ABRIR`. Se a intencao for fechar so pelo restante do dia, use `{ "acao": "PAUSAR", "ateFimDoDia": true, "codigoMotivo": <CODIGO> }`.
- Confira com `GET status`. Nao repita `FECHAR` sem consultar.

### 5.2 Abrir a loja

- iFood: `POST funcionamento` com `{ "acao": "ABRIR" }` e `?plataforma=IFOOD`. Remove as pausas em vigor. Se a loja estiver fora do horario, ela continua fechada.
- 99Food: `POST funcionamento` com `{ "acao": "ABRIR" }` e `?plataforma=99FOOD`. Se responder `422`, confira o cardapio aceito e os itens a venda. Se a loja continuar fechada ("Fechada (reabertura manual)"), abra pelo app ou portal da 99Food.
- Confira com `GET status`.

### 5.3 Pausar a loja

- Antes: `GET status`. Nao crie pausa se ja houver uma cobrindo o periodo.
- iFood: `POST interrupcoes` com `durationMinutes` (e `description`), ou `POST funcionamento` com `PAUSAR` e `duracaoMinutos`. Guarde o `id` retornado.
- 99Food: `POST funcionamento` com `PAUSAR`, `duracaoMinutos` de 10, 20 ou 30 (ou `ateFimDoDia: true`), e `codigoMotivo`. So com a loja aberta.
- Para remover uma pausa do iFood antes do prazo: `DELETE interrupcoes/{id}`. Se a pausa acabou de ser criada, a resposta pode ser `429 IFOOD_PAUSA_RECEM_CRIADA`; espere e tente de novo.

### 5.4 Mudar horario

1. `GET dados?plataforma=<PLATAFORMA>` e guarde o estado atual de `horarios`.
2. Monte o `horarios` completo da semana (ele substitui tudo).
3. `PATCH dados?plataforma=<PLATAFORMA>` com `horarios`, e somente os outros campos que mudam.
4. Leia `plataformas.<PLATAFORMA>.campos.horarios.estado` na resposta. Se for `FALHOU`, veja `erro`.
5. `GET dados` para confirmar. Espere 65 segundos antes de qualquer outra escrita na 99Food da mesma loja.

---

## 6. Referencias de codigo

- Rotas de loja no Hub: `apps/api/src/modules/hub-integracoes/controllers/hub-conexao.controller.ts`, a partir da rota `loja/status`.
- Esquemas de validacao: `apps/api/src/modules/hub-integracoes/conexao/loja-dados.schema.ts` (dados, funcionamento e areas) e `apps/api/src/modules/hub-integracoes/conexao/conexao.dto.ts` (status da 99Food).
- Consumo de referencia pelo simulador do ERP: `/var/www/app-balanço/erp-simulador/src/server/conexao/rotas.ts`. O mapeamento `/loja/*` esta nesse arquivo, e a validacao local em `/var/www/app-balanço/erp-simulador/src/server/conexao/validacao.ts`.

## 7. Resultados dos testes

Resultados da homologacao de 28/11/2026, com as lojas de teste autorizadas (iFood e 99Food). Os registros vem do arquivo `resultados.jsonl` da homologacao. Esses testes rodaram antes das correcoes de validacao de 28/11 (pausa do iFood, status sem loja, ids de loja no corpo e areas de entrega). As correcoes ainda nao tem reteste ao vivo, e ele e pendente.

Fonte: `/root/backup-homologacao-2811/resultados.jsonl` (execucao de 28/11/2026, horario do servidor). Total de 180 registros, 179 casos distintos (alguns casos aparecem mais de uma vez, por reteste ou conferencia), 165 OK e 15 FALHA. Cada linha abaixo e um registro do arquivo, na ordem original. O detalhe foi resumido: UUIDs viraram `<id>` e nomes de itens e categorias de lojas reais viraram marcadores.

| Hora | Caso | Resultado | Detalhe |
|---|---|---|---|
| 04:33:52 | conexao ativa nas duas plataformas | OK | [('IFOOD', 'ATIVA', 'Teste - Target Client'), ('99FOOD', 'ATIVA', 'Target Delivery Teste')] |
| 04:33:52 | IFOOD leitura dos dados da loja | OK |  |
| 04:33:52 | 99FOOD leitura dos dados da loja | OK |  |
| 04:34:12 | recusa horario invalido | OK | 400 REQUISICAO_INVALIDA Campo invalido: horarios.0.faixas.0.inicio. |
| 04:34:12 | recusa dia repetido | OK | 400 REQUISICAO_INVALIDA Campo invalido: horarios. |
| 04:34:12 | recusa campo desconhecido | OK | 400 CAMPO_NAO_EDITAVEL Sem alteracao por API: nome. Altere no portal do parceiro (iFood) ou no portal da 99... |
| 04:34:12 | recusa corpo vazio | OK | 400 REQUISICAO_INVALIDA Informe ao menos um campo para alterar. |
| 04:34:12 | recusa pausa sem duracao | OK | 400 REQUISICAO_INVALIDA Campo invalido: duracaoMinutos. |
| 04:34:12 | recusa acao desconhecida | OK | 400 REQUISICAO_INVALIDA Campo invalido: acao. |
| 04:34:12 | recusa loja no corpo | OK | 400 REQUISICAO_INVALIDA Campo invalido: corpo. |
| 04:34:12 | iFood nao altera telefone | OK | 422 NAO_SUPORTADO_NA_PLATAFORMA Nenhuma plataforma desta requisicao permite o que foi pedido; nada foi envi... |
| 04:34:12 | plataforma invalida | OK | 400 PLATAFORMA_INVALIDA plataforma deve ser IFOOD ou 99FOOD. |
| 04:34:12 | token invalido responde 401 | OK | 401 TOKEN_INVALIDO |
| 04:34:12 | iFood altera horarios (duas faixas, fim de semana fechado) | OK | (200, 'APLICADO') |
| 04:34:20 | iFood horarios lidos iguais aos enviados | OK | [{'dia': 1, 'faixas': [{'inicio': '10:00', 'fim': '14:00'}, {'inicio': '18:00', 'fim': '22:00'}]}, {'dia': ... |
| 04:34:21 | iFood restaura horarios originais | OK | (200, '') |
| 04:34:29 | iFood horarios originais conferidos | OK | [{'dia': 1, 'faixas': [{'inicio': '00:00', 'fim': '23:59'}]}, {'dia': 2, 'faixas': [{'inicio': '00:00', 'fi... |
| 04:34:30 | iFood pausa por 10 minutos | OK | (200, {'IFOOD': {'loja': {'id': '<id>', 'nome': 'Teste - Target Client'}, 'estado': 'APLICADO', 'pausa': {'... |
| 04:34:48 | iFood pausa aparece nos dados | OK | [{'id': '<id>', 'descricao': 'Teste de homologacao', 'inicio': '2026-11-28T01:34:29', 'fim': '2026-11-28T01... |
| 04:34:48 | iFood recusa segunda pausa com motivo | FALHA | 200 None |
| 04:34:48 | iFood reabre removendo a pausa | OK | (200, {'IFOOD': {'loja': {'id': '<id>', 'nome': 'Teste - Target Client'}, 'estado': 'APLICADO', 'pausasRemo... |
| 04:35:07 | iFood sem pausas apos abrir | FALHA | [{'id': '<id>', 'descricao': 'Pausa pelo Hub', 'inicio': '2026-11-28T01:34:48', 'fim': '2026-11-28T01:39:48... |
| 04:35:07 | iFood fecha (pausa longa) | OK | (200, {'IFOOD': {'loja': {'id': '<id>', 'nome': 'Teste - Target Client'}, 'estado': 'APLICADO', 'pausa': {'... |
| 04:35:25 | iFood fechado registrado | FALHA | [{'id': '<id>', 'descricao': 'Pausa pelo Hub', 'inicio': '2026-11-28T01:34:48', 'fim': '2026-11-28T01:39:48... |
| 04:35:26 | iFood reabre apos fechar | OK | (200, '') |
| 04:35:46 | iFood voltou ao estado inicial (sem pausa) | OK | ([], {'aberta': True, 'codigo': 'OK', 'titulo': 'Loja aberta', 'motivos': []}) |
| 04:35:48 | rota loja/status | OK | (200, ['ninenine', 'ifood', 'unificado']) |
| 04:35:48 | rota loja/horarios | OK | 200 |
| 04:36:15 | 99 recusa preparo fora da faixa | OK | 400 REQUISICAO_INVALIDA Campo invalido: tempoPreparoMinutos. |
| 04:36:15 | 99 recusa telefone curto | OK | 400 REQUISICAO_INVALIDA Campo invalido: telefones.0.numero. |
| 04:36:15 | 99 recusa imagem sem https | OK | 400 REQUISICAO_INVALIDA Campo invalido: imagens.logo. |
| 04:36:15 | 99 recusa pausa acima de 30 minutos com motivo | OK | 400 NINENINE_DURACAO_NAO_SUPORTADA A 99Food pausa por 10, 20 ou 30 minutos, ou ate o fim do dia: envie dura... |
| 04:36:16 | 99 lista categorias de loja | OK | (200, 40) |
| 04:36:16 | 99 lista areas de entrega (ou diz por que nao) | OK | (422, "{'erro': '99Food: This app does not have the permission to call this API. Please contact the platfor... |
| 04:36:16 | 99 altera horarios, preparo e telefone juntos (pedido inicial) | OK | 200 ok=True estado=APLICADO horarios=APLICADO tempoPreparoMinutos=APLICADO telefones=APLICADO |
| 04:38:28 | 99 horarios aplicados | OK | [{'dia': 1, 'faixas': [{'inicio': '08:00', 'fim': '22:00'}]}, {'dia': 2, 'faixas': [{'inicio': '08:00', 'fi... |
| 04:38:28 | 99 preparo aplicado | OK | 25 |
| 04:38:28 | 99 telefone aplicado | OK | [{'ddi': '55', 'numero': '18999990000', 'tipo': 'CELULAR'}] |
| 04:39:46 | recusa produto sem categoria | OK | (400, 'PRODUTO_INVALIDO', 'Campo categoria: informe o nome da categoria do cardapio (ate 100 caracteres); s... |
| 04:39:46 | recusa produto sem nome | OK | (400, 'PRODUTO_INVALIDO', 'Campo nome: o minimo e 1 caractere(s).') |
| 04:39:46 | recusa preco negativo | OK | (400, 'PRODUTO_INVALIDO', 'Campo preco: o minimo e 0.') |
| 04:39:47 | foto pequena demais e avisada | OK | (200, "{'ok': False, 'resultados': [{'codigo': 'HOM-FOTO-RUIM', 'nome': 'Homologacao lanche', 'tipo': 'SIMP... |
| 04:39:47 | consulta de produto inexistente 404 | OK | 404 |
| 04:39:48 | cria categoria nas duas plataformas | OK | (200, {'IFOOD': 'JA_EXISTE', '99FOOD': 'PROCESSANDO'}) |
| 04:39:48 | categoria repetida (acento e caixa) nao duplica | OK | (200, {'IFOOD': 'JA_EXISTE', '99FOOD': 'ERRO'}) |
| 04:39:57 | publica lote de 3 (lanche, pizza, combo) numa chamada | OK | (200, '9s', '') |
| 04:39:57 | iFood aceita HOM-LANCHE | OK | ('PUBLICADO', None) |
| 04:39:57 | iFood aceita HOM-PIZZA | OK | ('PUBLICADO', None) |
| 04:39:57 | iFood aceita HOM-COMBO | OK | ('PUBLICADO', None) |
| 04:40:12 | IFOOD pedido simulado criado | OK | (201, 'simhub-bae9ab86') |
| 04:40:13 | IFOOD pedido chega no ERP por PUSH | OK | 1.0s status=NOVO |
| 04:40:13 | IFOOD pedido com itens, adicionais e total | OK | (83.8, 2) |
| 04:40:14 | IFOOD acao confirm (simulada) atualiza o ERP | OK | (200, '', 'status no app=PREPARO 1.0s') |
| 04:40:15 | IFOOD acao readyToPickup (simulada) atualiza o ERP | OK | (200, '', 'status no app=PRONTO 1.0s') |
| 04:40:16 | IFOOD acao dispatch (simulada) atualiza o ERP | OK | (200, '', 'status no app=ENTREGA 1.0s') |
| 04:40:17 | IFOOD acao conclude (simulada) atualiza o ERP | OK | (200, '', 'status no app=CONCLUIDO 1.0s') |
| 04:40:17 | 99FOOD pedido simulado criado | OK | (201, 'simhub-baa3a364') |
| 04:40:18 | 99FOOD pedido chega no ERP por PUSH | OK | 1.0s status=NOVO |
| 04:40:18 | 99FOOD pedido com itens, adicionais e total | OK | (83.8, 2) |
| 04:40:19 | 99FOOD acao confirm (simulada) atualiza o ERP | OK | (200, '', 'status no app=PREPARO 1.0s') |
| 04:40:20 | 99FOOD acao readyToPickup (simulada) atualiza o ERP | OK | (200, '', 'status no app=PRONTO 1.0s') |
| 04:40:21 | 99FOOD acao dispatch (simulada) atualiza o ERP | OK | (200, '', 'status no app=ENTREGA 1.0s') |
| 04:40:22 | 99FOOD acao conclude (simulada) atualiza o ERP | OK | (200, '', 'status no app=CONCLUIDO 1.0s') |
| 04:40:22 | solicitacao de cancelamento simulada | OK | 201 |
| 04:40:23 | solicitacao de cancelamento chega no ERP | OK | ('PREPARO', 'CANCELLATION_REQUESTED') |
| 04:40:23 | ERP recusa o cancelamento (simulado) | OK | (200, '') |
| 04:40:23 | pedido cancelado simulado | OK | 201 |
| 04:40:24 | cancelamento chega no ERP | OK | ('CANCELADO', 'CANCELLED') |
| 04:40:24 | acao invalida recusada | OK | (400, 'ACAO_INVALIDA') |
| 04:40:24 | pedido inexistente responde erro claro | OK | (409, 'PEDIDO_OU_LOJA_NAO_E_SEU') |
| 04:40:24 | acao em pedido inexistente recusada | OK | (409, 'PEDIDO_OU_LOJA_NAO_E_SEU') |
| 04:40:24 | lista de pedidos da conexao | OK | (200, 0) |
| 04:40:24 | PULL bloqueado enquanto o transporte e PUSH | OK | (409, 'TRANSPORTE_PUSH_ATIVO') |
| 04:40:24 | evento de teste enfileirado | OK | (202, {'seq': 17, 'eventoId': '<id>'}) |
| 04:40:36 | entregas PUSH confirmadas pelo ERP | OK | (200, ['DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERE... |
| 04:40:36 | conexao com token errado 401 | OK | 401 |
| 04:41:01 | 99 publica HOM-LANCHE | OK | ('PUBLICADO', None, '73s apos o envio') |
| 04:41:01 | 99 publica HOM-PIZZA | OK | ('PUBLICADO', None, '73s apos o envio') |
| 04:41:01 | 99 publica HOM-COMBO | OK | ('PUBLICADO', None, '73s apos o envio') |
| 04:41:02 | iFood no ar HOM-LANCHE: categoria, preco, descricao, foto | OK | ('Homologacao Lanches', 25, 'Lanche com adicionais', True) |
| 04:41:02 | iFood no ar HOM-COMBO: categoria, preco, descricao, foto | OK | ('Homologacao Combos', 35, 'Lanche mais bebida', True) |
| 04:41:02 | iFood pizza no ar na categoria | OK | [('Homologacao pizza', 30)] |
| 04:41:02 | 99 no ar HOM-LANCHE: categoria, preco, descricao, grupos | OK | ('Homologacao Lanches', 27.0, 'Lanche com adicionais', 2, 'foto') |
| 04:41:02 | 99 no ar HOM-COMBO: categoria, preco, descricao, grupos | OK | ('Homologacao Combos', 35.0, 'Lanche mais bebida', 2, 'foto') |
| 04:41:02 | 99 pizza no ar com sabores, massa e borda | OK | [('HOM-PIZZA', 30.0, 'Homologacao Pizzas', 4)] |
| 04:41:02 | 99 adicional com preco proprio | OK | {'HOM-BACON': 5.0, 'HOM-QUEIJO': 3.0} |
| 04:41:02 | 99 mantem o item que ja existia (<item existente>) | OK | ['HOM-BACON', 'HOM-BEM', 'HOM-BORDA', 'HOM-CB', 'HOM-COMBO', 'HOM-CX', 'HOM-LANCHE', 'HOM-MAL', 'HOM-MASSA'... |
| 04:41:10 | altera preco (combo) | OK | (200, {'IFOOD': 'PUBLICADO', '99FOOD': 'PROCESSANDO'}) |
| 04:41:11 | pausa produto (pizza) | OK | (200, {'IFOOD': ('PUBLICADO', None), '99FOOD': ('PUBLICADO', None)}) |
| 04:41:13 | pausa adicional (queijo) | OK | (200, {'IFOOD': ('PUBLICADO', None), '99FOOD': ('PUBLICADO', None)}) |
| 04:41:16 | edita produto: descricao e troca de categoria | OK | (200, '') |
| 04:41:16 | recusa adicional inexistente com motivo | FALHA | (200, None) |
| 04:41:57 | 99 aplica alteracoes de HOM-LANCHE | OK | ('PUBLICADO', None, '40s') |
| 04:41:57 | 99 aplica alteracoes de HOM-PIZZA | OK | ('PUBLICADO', None, '40s') |
| 04:41:57 | 99 aplica alteracoes de HOM-COMBO | OK | ('PUBLICADO', None, '40s') |
| 04:41:57 | iFood sem erro em HOM-LANCHE | FALHA | ('ERRO', 'Adicional NAO-EXISTE nao pertence ao produto HOM-LANCHE.') |
| 04:41:57 | iFood sem erro em HOM-PIZZA | OK | ('PUBLICADO', None) |
| 04:41:57 | iFood sem erro em HOM-COMBO | OK | ('PUBLICADO', None) |
| 04:41:57 | iFood preco novo do combo | OK | 39.9 |
| 04:41:57 | iFood lanche na categoria nova com descricao nova | OK | ('Homologacao Especiais', 'Lanche atualizado') |
| 04:41:57 | iFood nao duplicou o lanche | OK | ['Homologacao pizza', 'Homologacao combo', 'Homologacao lanche'] |
| 04:41:57 | iFood pizza pausada | OK | {'Homologacao pizza': 'UNAVAILABLE', 'Homologacao combo': 'AVAILABLE', 'Homologacao lanche': 'AVAILABLE'} |
| 04:41:57 | 99 preco novo do combo | OK | 3990 |
| 04:41:57 | 99 pizza pausada | OK | {'HOM-PIZZA': 2} |
| 04:41:57 | 99 adicional pausado | OK | 2 |
| 04:41:57 | 99 lanche na categoria nova com descricao nova | OK | ('Homologacao Especiais', 'Lanche atualizado') |
| 04:41:57 | reativa produto (pizza) | OK | 200 |
| 04:41:58 | 99 restaurado: horarios | OK | [{'dia': 1, 'faixas': [{'inicio': '00:00', 'fim': '23:00'}]}, {'dia': 2, 'faixas': [{'inicio': '00:00', 'fi... |
| 04:41:58 | 99 restaurado: tempoPreparoMinutos | OK | 5 |
| 04:41:58 | 99 restaurado: telefones | OK | [{'ddi': '55', 'numero': '18991506781', 'tipo': 'CELULAR'}] |
| 04:41:58 | reativa adicional | OK | 200 |
| 04:41:58 | cardapio unificado responde com as duas plataformas | OK | (200, ['99Food: cardapio lido em 2026-11-28T04:41:54.377Z; a cota de leitura da loja esta ocupada. Consulte... |
| 04:41:59 | consulta de categorias por plataforma | OK | (200, [('Homologacao Combos', []), ('Homologacao Especiais', []), ('Homologacao Lanches', ['99FOOD']), ('Ho... |
| 04:42:12 | 99 abrir (envio) | FALHA | (422, None) |
| 04:44:34 | 99 abrir (conferido na loja) | FALHA | ({'aberta': False, 'codigo': 3, 'titulo': 'Fechada (reabertura manual)', 'disponivel': True, 'motivoIndispo... |
| 04:44:34 | 99 pausar 10 min (envio) | FALHA | (502, None) |
| 04:45:20 | RETESTE iFood abrir logo apos pausar remove a pausa | OK | (200, []) |
| 04:45:20 | RETESTE adicional inexistente responde 404 | OK | (404, 'NAO_ENCONTRADO', 'Adicional NAO-EXISTE nao pertence ao produto HOM-LANCHE.') |
| 04:45:21 | RETESTE adicional valido volta o produto a publicado no iFood | OK | (200, 'PUBLICADO') |
| 04:45:24 | RETESTE categoria repetida durante o envio nao responde erro na 99 | OK | ('PROCESSANDO', 'PROCESSANDO', None) |
| 04:45:51 | 99 pausar 10 min (conferido na loja) | OK | ({'aberta': False, 'codigo': 3, 'titulo': 'Fechada (reabertura manual)', 'disponivel': True, 'motivoIndispo... |
| 04:45:51 | 99 reabrir apos pausa (envio) | FALHA | (422, None) |
| 04:48:15 | 99 reabrir apos pausa (conferido na loja) | FALHA | ({'aberta': False, 'codigo': 3, 'titulo': 'Fechada (reabertura manual)', 'disponivel': True, 'motivoIndispo... |
| 04:49:36 | 99 abrir de novo com cardapio estavel (envio) | FALHA | (422, None) |
| 04:51:59 | 99 abrir de novo com cardapio estavel (conferido na loja) | FALHA | ({'aberta': False, 'codigo': 3, 'titulo': 'Fechada (reabertura manual)', 'disponivel': True, 'motivoIndispo... |
| 04:51:59 | 99 modo ocupado (envio) | OK | (200, {'acao': 'OCUPADO', 'busyDurationMinutes': 15, 'busyCookDelayMinutes': 10}) |
| 04:53:15 | 99 modo ocupado (conferido na loja) | OK | ({'aberta': False, 'codigo': 3, 'titulo': 'Fechada (reabertura manual)', 'disponivel': True, 'motivoIndispo... |
| 04:53:16 | 99 voltar ao normal (envio) | OK | (200, {'acao': 'NORMAL'}) |
| 04:54:32 | 99 voltar ao normal (conferido na loja) | OK | ({'aberta': False, 'codigo': 3, 'titulo': 'Fechada (reabertura manual)', 'disponivel': True, 'motivoIndispo... |
| 04:54:33 | 99 fechar (estado original) (envio) | OK | (200, {'acao': 'FECHAR'}) |
| 04:55:49 | 99 fechar (estado original) (conferido na loja) | OK | ({'aberta': False, 'codigo': 3, 'titulo': 'Fechada (reabertura manual)', 'disponivel': True, 'motivoIndispo... |
| 04:57:21 | exclui HOM-LANCHE | OK | (200, {'IFOOD': 'REMOVIDO', '99FOOD': 'PROCESSANDO'}) |
| 04:57:22 | exclui HOM-PIZZA | OK | (200, {'IFOOD': 'REMOVIDO', '99FOOD': 'PROCESSANDO'}) |
| 04:57:24 | exclui HOM-COMBO | OK | (200, {'IFOOD': 'REMOVIDO', '99FOOD': 'PROCESSANDO'}) |
| 04:57:24 | excluir inexistente 404 | OK | 404 |
| 04:58:31 | troca PUSH para PULL | OK | (200, '') |
| 04:58:31 | PULL entrega o evento | OK | (200, 1) |
| 04:58:31 | PULL confirma o cursor | OK | (200, {'cursor': 22}) |
| 04:58:31 | evento confirmado nao volta | OK | (200, 0) |
| 04:58:31 | volta para PUSH no mesmo endereco | OK | (200, 'PUSH') |
| 04:58:36 | 99 conclui exclusao de HOM-LANCHE | OK | ('REMOVIDO', None, '76s') |
| 04:58:36 | 99 conclui exclusao de HOM-PIZZA | OK | ('REMOVIDO', None, '76s') |
| 04:58:36 | 99 conclui exclusao de HOM-COMBO | OK | ('REMOVIDO', None, '76s') |
| 04:58:36 | iFood sem os produtos excluidos | OK | [] |
| 04:58:45 | PUSH volta a entregar e o ERP confere a assinatura | OK | [('DELIVERED', 200, None), ('DELIVERED', 200, None), ('DELIVERED', 200, None)] |
| 04:58:45 | rota do integrador recusa token de conexao invalido | OK | 401 |
| 04:59:40 | 99 sem os produtos excluidos e so o item anterior | OK | (['TESTE-POP-1'], ['Homologacao Repetida', "Pizzas <categoria existente>"]) |
| 04:59:40 | excluir de novo e seguro (idempotente) | OK | (200, {'IFOOD': 'REMOVIDO', '99FOOD': 'REMOVIDO'}) |
| 04:59:49 | exclui o ultimo item da loja | OK | (200, {'IFOOD': 'ERRO', '99FOOD': 'PROCESSANDO'}) |
| 04:59:57 | 99 ultimo item: concluido sem erro, com aviso | OK | ('REMOVIDO', None, None, '8s') |
| 05:03:40 | 99 ultimo item ficou indisponivel (ou o cardapio esvaziou) | OK | {} |
| 05:03:40 | republica o item que existia (restauracao) | FALHA | 400 |
| 05:03:40 | 99 item restaurado e publicado | FALHA | ('REMOVIDO', None, '0s') |
| 05:07:24 | 99 cardapio final igual ao inicial | FALHA | ({}, []) |
| 05:07:28 | iFood volta ao estado inicial (cardapio vazio) | OK | (200, []) |
| 05:09:45 | RETESTE aceita "pizza": null | OK | (200, {'IFOOD': 'PUBLICADO', '99FOOD': 'PROCESSANDO'}) |
| 05:09:53 | 99 item que existia foi restaurado | OK | ('PUBLICADO', '8s') |
| 05:10:06 | RETESTE excluir produto ja apagado no portal do iFood | OK | (200, {'secaoPropria': False, 'itemId': '<id>', 'produtoId': '<id>', 'categoriaId': '<id>', 'opcoes': {}, '... |
| 05:10:54 | 99 exclui o produto do reteste | OK | REMOVIDO |
| 05:14:06 | 99 cardapio final igual ao inicial | OK | ([('TESTE-POP-1', 3800, 1, True)], ["Pizzas <categoria existente>"]) |
| 05:14:06 | iFood cardapio final vazio como no inicio | OK | (200, []) |
| 05:14:07 | IFOOD final igual ao inicial: horarios | OK |  |
| 05:14:07 | IFOOD final igual ao inicial: pausas | OK |  |
| 05:14:07 | IFOOD final igual ao inicial: situacao | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: horarios | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: tempoPreparoMinutos | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: telefones | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: feriados | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: modoOcupado | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: aberturaAutomatica | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: aceitePedidos | OK |  |
| 05:14:07 | 99FOOD final igual ao inicial: situacao | OK |  |
| 05:14:07 | pedidos simulados removidos do simulador | OK | 4 pedidos, 13 eventos |
| 05:23:43 | CATEGORIA cria nas duas | OK | (200, {'IFOOD': 'CRIADA', '99FOOD': 'PROCESSANDO'}) |
| 05:24:59 | CATEGORIA com produto nao e excluida na 99 | OK | (409, 'CATEGORIA_COM_PRODUTOS', "A categoria pizzas <categoria existente> tem 1 produto(s): exclua ou mude ... |
| 05:26:11 | CATEGORIA vazia excluida nas duas | OK | (200, {'IFOOD': 'EXCLUIDA', '99FOOD': 'PROCESSANDO'}) |
| 05:27:32 | CATEGORIA sumiu das duas lojas | OK | {"Pizzas <categoria existente>": ['99FOOD']} |
| 05:27:32 | CATEGORIA inexistente responde 404 | OK | (404, 'NAO_ENCONTRADO') |
| 05:27:32 | CATEGORIA sem nome responde 400 | OK | (400, 'PARAMETRO_INVALIDO') |
| 05:28:38 | CATEGORIA estado final igual ao inicial | OK | {"Pizzas <categoria existente>": ['99FOOD']} |

Casos com FALHA no registro (para revisar antes de usar a rota em producao):

- 04:34:48 - iFood recusa segunda pausa com motivo
- 04:35:07 - iFood sem pausas apos abrir
- 04:35:25 - iFood fechado registrado
- 04:41:16 - recusa adicional inexistente com motivo
- 04:41:57 - iFood sem erro em HOM-LANCHE
- 04:42:12 - 99 abrir (envio)
- 04:44:34 - 99 abrir (conferido na loja)
- 04:44:34 - 99 pausar 10 min (envio)
- 04:45:51 - 99 reabrir apos pausa (envio)
- 04:48:15 - 99 reabrir apos pausa (conferido na loja)
- 04:49:36 - 99 abrir de novo com cardapio estavel (envio)
- 04:51:59 - 99 abrir de novo com cardapio estavel (conferido na loja)
- 05:03:40 - republica o item que existia (restauracao)
- 05:03:40 - 99 item restaurado e publicado
- 05:07:24 - 99 cardapio final igual ao inicial

## 8. Documentos relacionados

- Guia rapido: `docs/06-integracoes/hub/GUIA-RAPIDO-ERP-1-1.md`
- Contrato OpenAPI do integrador: `docs/06-integracoes/hub/openapi-integrador-v1.json`
- Conexoes e conexao com o Hub: `docs/06-integracoes/hub/conexoes-v1.md`
- Homologacao de pedidos e cardapio: `docs/06-integracoes/hub/homologacao-v1.md`
- Resultado da homologacao de 28/11: `docs/06-integracoes/hub/homologacao-resultado-2811.md`
