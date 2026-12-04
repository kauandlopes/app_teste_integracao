# Guia Técnico de Atualização do ERP — Mudanças da Última Semana (iFood, 99Food e aiqfome)

> **Propósito deste documento:** servir como especificação completa e verbal para que outra IA ou equipe de engenharia atualize o ERP de produção usando o `erp-simulador` e o `Hub V1` como referência fiel. Todos os pontos abaixo explicam **o motivo técnico e operacional** de cada decisão.

---

## 1. Produto de Referência Chumbado no Código (`MEIA_PIZZA_TESTE`)

O produto oficial de referência está codificado em `src/shared/exemplos/meia-pizza-teste.ts` (`SKU 000016` — **Meia Pizza**, extraído da loja de testes).

Por que ele é a referência principal:
1. **Sem massa e sem borda (`massas: []`, `bordas: []`, `bordaObrigatoria: false`)**:
   - **Motivo:** quando o restaurante não trabalha com escolha de massa nem borda, o sistema **não deve** exibir "Massa Tradicional" nem "Sem borda" para o cliente final.
   - **No iFood (`type: PIZZA`):** o schema do Catalog v2 exige os 4 grupos tipados (`SIZE`, `CRUST`, `EDGE`, `TOPPING`). O Hub envia os placeholders técnicos de `CRUST` e `EDGE`, porém com `status: "UNAVAILABLE"` tanto no grupo quanto na opção (e `min: 0`). Resultado: o grupo fica **desativado** e oculto na vitrine do iFood.
   - **Na 99Food e no aiqfome:** os grupos de massa e borda simplesmente **não são enviados** quando vazios.
2. **Acréscimo por tamanho separado por plataforma (`acrescimoPorTamanhoPlataforma`)**:
   - **Motivo:** o iFood e a 99Food calculam meia pizza de formas opostas.
   - **iFood (`MAIOR_VALOR`):** quando a loja ativa no Portal do Parceiro a regra de cobrar pelo **sabor mais caro**, o Hub envia o preço cheio do sabor em cada tamanho dentro de `contextModifiers`.
   - **99Food:** soma proporcionalmente as frações; sabores com acréscimo variável por tamanho são desdobrados em um item por tamanho (`SKU~TAM`).

---

## 2. Integração com o aiqfome (Regras, Capacidades e Limitações Críticas)

### 2.1. O que é IMPOSSÍVEL na API V2 do aiqfome
A API oficial do aiqfome (`plataforma.aiqfome.com` / `developer.aiqfome.com`) possui restrições estruturais que o ERP **precisa** respeitar e deixar explícitas para o operador:
1. **Impossível recusar pedido novo via API:** não existe endpoint `reject` ou `refuse`. Se o restaurante não puder atender um pedido novo, a única saída automática é **não enviar a confirmação de leitura (`confirm` / `read`)** e deixar o pedido expirar por timeout no aiqfome (o aiqfome cancela sozinho e envia o webhook `cancel-order`).
2. **Impossível cancelar pedido já aceito via API:** não existe endpoint `POST /orders/:id/cancel` para o restaurante. Cancelamentos após a leitura precisam ser feitos manualmente pelo lojista no painel oficial (**Geraldo**) ou via suporte do aiqfome. Quando cancelado lá, o Hub recebe via webhook `cancel-order` ou pelo job de reconciliação (`GET /orders/search?status=cancelled`) e atualiza o pedido no ERP.
3. **Ações suportadas via API:** apenas `confirm` (marcar como lido quando em `NOVO`) e `readyToPickup` (marcar como pronto quando em `PREPARO`). Qualquer outra ação retorna `409 CAPACIDADE_AUSENTE` no Hub.
4. **Sem proxy livre no Hub:** `/hub/v1/proxy/aiqfome/*` retorna `409 CAPACIDADE_AUSENTE` porque o aiqfome autentica via OAuth do ID Magalu por loja. Toda operação usa os comandos unificados.

### 2.2. Pedidos e Financeiro do aiqfome
- **Taxa de serviço da plataforma separada:** o total pago pelo cliente no aiqfome segue `itens + entrega + taxa de serviço = total`. O ERP deve armazenar/exibir essa taxa separada para não gerar diferença de caixa nem duplicar valor nos itens.

### 2.3. Cardápio e Pizza no aiqfome
- **Substituição completa:** a importação de cardápio no aiqfome substitui o cardápio inteiro da loja. Se houver itens desconhecidos já ativos no aiqfome, o sistema exige confirmação antes de sobrescrever.
- **Culinária obrigatória:** cada categoria precisa de uma culinária válida configurada no canal.
- **Fotos e Gateway Azion:** SKUs de tamanho e URLs de imagem são normalizados/codificados para aceitação pelo gateway da Azion; como a importação assíncrona recria os itens sem foto, um job de conferência reenvia as fotos contra o cardápio vivo após a publicação.
- **Pausa/Reativação:** pausar ou alterar item reconcilia o UUID com o cardápio vivo antes de enviar.

---

## 3. Fluxo de Onboarding Guiado na Conexão da Loja (`ModalConexaoPlataforma`)

Ao conectar uma loja no ERP (`iFood`, `99Food` ou `aiqfome`), o operador passa por um **modal em etapas horizontais** com a logo e as cores oficiais da plataforma:
- **iFood (`#EA1D2C`):** alerta obrigatório sobre configurar no Portal do Parceiro a regra de precificação de pizza (`MAIOR_VALOR` vs `SOMA_FRACOES`), explica que massa/borda vazia vai `UNAVAILABLE`, define padrões de formato/aceite e exige o aceite do termo **"Eu li tudo e concordo"**.
- **99Food (`#FFD400` / `#111111`):** explica publicação assíncrona (`PROCESSANDO`), limite de 1 leitura/min, desdobramento `SKU~TAM` na meia pizza, prazos de `orderCancelApply` (5 min) e `orderRefundApply` (24 h), define padrões e exige o aceite final.
- **aiqfome (`#7A1FA2`):** explica OAuth Magalu, culinária obrigatória, substituição do cardápio inteiro, taxa de serviço separada e dá destaque máximo à **impossibilidade de recusar ou cancelar pedido pela API** (somente via Geraldo ou timeout sem leitura), define padrão de leitura (`MANUAL` recomendado) e exige o aceite final.

Os padrões e a data/hora do termo aceito são persistidos em `POST /api/padroes` (tabela `ajustes`, chave `padroesConexao`) e retornados em `GET /api/sessao`.

### 3.1. Regra de Visibilidade na Conexão (Admin vs Usuário Normal) e Links Self-Service
- **Lista global de lojas disponíveis (`/hub/v1/conexao/lojas-disponiveis`):** deve ser exibida **apenas para Administradores / Homologação**. Nunca expor lojas de outros estabelecimentos para o lojista final.
- **Usuário normal (lojista):** usa o endpoint `POST /hub/v1/conexao/lojas/autorizar-link` para gerar um **link de vinculação self-service**:
  - **aiqfome:** gera URL OAuth do **ID Magalu** (`state` com nonce ligado à empresa). Ao concluir o login, o callback vincula as lojas automaticamente.
  - **99Food:** gera URL de autoatendimento válida por **7 dias** para o dono da loja autorizar o app.
  - **iFood (Centralizado vs Distribuído):** quando o app no Portal do Desenvolvedor iFood está no modo **Centralizado** (`client_credentials`), não existe link OAuth por loja — o lojista autoriza no Portal do Parceiro. Para gerar link direto sem o dev intervir (`https://portal.ifood.com.br/apps/code?c=USER_CODE`), o aplicativo no Portal do Desenvolvedor iFood precisa estar cadastrado como **Aplicativo Distribuído** (que libera `POST /authentication/v1.0/oauth/userCode` + troca do `authorizationCode` retornado ao lojista).

---

## 4. Resumo de Outras Melhorias da Semana no Hub e Simulador

- **Toggles dinâmicos de canais ("Vender em")** no editor de produtos (`IFOOD`, `99FOOD`, `AIQFOME`, `KEETA`) e preços/acréscimos separados por plataforma.
- **Grade semanal de horários em 7 colunas** e turnos de venda (`shifts`) por item no iFood e na 99Food.
- **Validação de loja antes de enviar:** bloqueia envio com dados inconsistentes e mostra o motivo exato das recusas por canal.
- **Exclusão recusada na 99Food:** quando a 99Food recusa apagar o item, o item é pausado e o aviso é persistido em `avisosCatalogo` mesmo após o produto sair do ERP.
