# GS Group - Plataforma Interna de Agentes IA

Fundacao operacional do **Caio V1** com execucao ponta a ponta:

- API Fastify com validacao Zod e persistencia Prisma
- Worker BullMQ processando fila assincrona
- Dashboard Next.js operacional em pt-BR
- Healthcheck real de API, banco, Redis, fila e worker

## Stack

- TypeScript
- Next.js + Tailwind
- Fastify
- BullMQ + Redis
- PostgreSQL (Supabase) + Prisma
- Zod
- Sentry + logs estruturados
- pnpm workspaces + turbo

## Arquitetura

```text
apps/
  dashboard/
  api/
  worker/

packages/
  core/
  schemas/
  db/
  agents/
  workflows/
  shopify/
  observability/
  ui/
```

## Setup local com Supabase + Redis local

### 1. Copiar e preencher o `.env`

```bash
cp .env.example .env
```

Preencha principalmente:

- `DATABASE_URL` (Supabase Session Pooler, porta `5432`, com `sslmode=require`)
- `REDIS_URL` (ou `REDIS_HOST` + `REDIS_PORT`)
- `NEXT_PUBLIC_API_URL`
- `SHOPIFY_SHOP`
- `SHOPIFY_CLIENT_ID`
- `SHOPIFY_CLIENT_SECRET`
- `SHOPIFY_ADMIN_API_VERSION`

Formato recomendado para Prisma (Supabase):

```text
postgresql://prisma.<PROJECT_REF>:<DB_PASSWORD>@<REGION>.pooler.supabase.com:5432/postgres?sslmode=require
```

Observacoes:

- use URL encoding na senha se houver caracteres especiais;
- `prisma.<PROJECT_REF>` e o usuario recomendado para Prisma.

### 2. Subir Redis local

```bash
docker compose up -d
```

Observacao:

- O `docker-compose` deste projeto sobe apenas Redis local.

### 3. Gerar Prisma client

```bash
corepack pnpm db:generate
```

Os comandos `db:*` carregam automaticamente o `.env` da raiz via `scripts/with-root-env.mjs`.

### 4. Aplicar schema no banco (Supabase)

```bash
corepack pnpm db:push
```

### 5. Rodar seed inicial (opcional)

```bash
corepack pnpm db:seed
```

### 6. Subir dashboard + api + worker

```bash
corepack pnpm dev
```

Servicos:

- Dashboard: `http://localhost:3000`
- API: `http://localhost:4000`
- Health simples: `http://localhost:4000/health`
- Health detalhado: `http://localhost:4000/health/detailed`

### 7. Validar infraestrutura

Exemplo:

```bash
curl http://localhost:4000/health/detailed
```

Status semanticos:

- `healthy`: tudo operacional
- `degraded`: API online, mas com degradacao (ex.: sem worker ativo)
- `unavailable`: componente critico indisponivel (banco/Redis/fila)

## Endpoints principais

- `GET /health`
- `GET /health/detailed`
- `GET /shopify/test-connection`
- `POST /caio/jobs`
- `GET /jobs`
- `GET /jobs/:id`
- `GET /projects/:id`
- `GET /stores/:id`

## Teste da integracao Shopify (1 loja via env)

Premissas desta etapa:

- integracao backend/server-to-server (sem app embutido no admin);
- fluxo OAuth usado no codigo: `client_credentials`;
- app e loja precisam estar na mesma organizacao e app instalado na loja.

1. Preencha no `.env`:

- `SHOPIFY_SHOP` no formato `prefixo-da-loja` **ou** `sua-loja.myshopify.com`
- `SHOPIFY_CLIENT_ID`
- `SHOPIFY_CLIENT_SECRET`
- `SHOPIFY_ADMIN_API_VERSION` (ex.: `2025-10`)

Observacao:

- o sistema normaliza `SHOPIFY_SHOP` internamente para dominio completo `*.myshopify.com`;
- evite incluir paths (`/admin`) no valor da variavel.

2. Checklist no Shopify Dev Dashboard (obrigatorio para este fluxo)

1. criar uma nova versao do app;
2. desmarcar **"Incorporar app no admin da Shopify"** para este estagio;
3. definir os escopos necessarios da Admin API;
4. publicar a versao (**Release**);
5. instalar o app na loja alvo em **Home > Install app**;
6. usar no `.env` o `Client ID` e `Client secret` dessa app/version;
7. testar `GET /shopify/test-connection`.

3. Suba API/worker/dashboard:

```bash
corepack pnpm dev
```

4. Teste a conexao:

```bash
curl http://localhost:4000/shopify/test-connection
```

Resposta esperada:

- `status: "connected"` quando autenticacao e query GraphQL funcionarem;
- `status: "not_configured"` quando variaveis Shopify nao estiverem preenchidas;
- `status: "authentication_failed"` para credenciais/app/instalacao invalidas;
- `status: "request_failed"` para erro de requisicao GraphQL/Admin API.

O dashboard tambem exibe um card "Conexao Shopify" na home com status, loja e dominio retornados.

Observacao de arquitetura:

- esta etapa **nao** usa token exchange de app embutido;
- se futuramente o app voltar para embedded, sera necessario migrar para fluxo de token exchange + instalacao gerenciada.

## Guardrails de infraestrutura

- A criacao de job (`POST /caio/jobs`) e bloqueada com `503` quando banco/Redis/fila estao indisponiveis.
- O dashboard exibe estado de infraestrutura e desabilita criacao de execucao quando indisponivel.
- API e worker usam carregamento de `.env` consistente a partir da raiz do monorepo.

## Troubleshooting

### Redis recusando em `127.0.0.1:6379`

1. Confirme container:

```bash
docker compose ps
```

2. Veja logs:

```bash
docker compose logs redis
```

3. Verifique se `REDIS_URL` ou `REDIS_HOST`/`REDIS_PORT` batem com o compose.

4. Teste manual:

```bash
docker exec agentes-ia-redis redis-cli ping
```

### Banco indisponivel (Prisma / Supabase)

1. Valide `DATABASE_URL` no `.env` (sem expor senha).
2. Teste conectividade:

```bash
corepack pnpm db:push
```

3. Se falhar, confira rede/VPN/firewall e status do projeto Supabase.
4. Erro `FATAL: Tenant or user not found` normalmente indica usuario/senha incorretos no pooler.

### `Authentication failed`

1. Confirme se usuario e senha do Session Pooler estao corretos.
2. Para Prisma, prefira o usuario `prisma.<PROJECT_REF>`.
3. Se a senha tiver caracteres especiais, aplique URL encoding na `DATABASE_URL`.
4. Garanta `sslmode=require`.

### Dashboard abre, mas API falha

1. Verifique `NEXT_PUBLIC_API_URL`.
2. Teste API:

```bash
curl http://localhost:4000/health
```

3. Veja logs da API no terminal do `pnpm dev`.

### Job bloqueado por infraestrutura offline

- A API retorna `503` com componentes bloqueantes.
- Corrija banco/Redis/fila e tente novamente.
- Use `/health/detailed` para confirmar recuperacao.

### Shopify: client id/client secret invalidos

- `GET /shopify/test-connection` retorna `authentication_failed`.
- Verifique `SHOPIFY_CLIENT_ID` e `SHOPIFY_CLIENT_SECRET` do app correto.

### Shopify: shop invalido

- Use `SHOPIFY_SHOP` como `prefixo-da-loja` ou `loja.myshopify.com`.
- Evite protocolo (`https://`) e paths extras.

### Shopify: falha ao obter token (`invalid_request`)

- Normalmente indica fluxo OAuth incompativel com `client_credentials`.
- Confirme que o app esta configurado como backend (nao embedded) para esta etapa.
- Confirme que a versao foi publicada (Release) e o app foi instalado na loja.
- Confirme que o adapter esta enviando `application/x-www-form-urlencoded`.
- Confirme `SHOPIFY_SHOP`, `SHOPIFY_CLIENT_ID` e `SHOPIFY_CLIENT_SECRET`.

### Shopify: app nao instalado

- Mesmo com credenciais corretas, a autenticacao pode falhar se o app nao estiver instalado na loja.
- Confirme instalacao/permitir acesso Admin API na loja alvo.

### Shopify: escopos insuficientes

- A query de teste usa `shop { name myshopifyDomain }`.
- Se houver erro de permissao, ajuste os escopos do app no Shopify Dev Dashboard e reinstale se necessario.

## Payloads de exemplo do Caio

### `create_from_scratch`

```json
{
  "mode": "create_from_scratch",
  "requestedByUserId": "operator",
  "projectName": "Projeto Alpha",
  "brandName": "Brand Alpha",
  "market": "US",
  "language": "en",
  "currency": "USD",
  "cloneType": "visual_and_products",
  "notes": "Criacao de loja do zero."
}
```

### `clone_internal_store`

```json
{
  "mode": "clone_internal_store",
  "requestedByUserId": "operator",
  "projectName": "Projeto Beta",
  "brandName": "Brand Beta",
  "market": "BR",
  "language": "pt-BR",
  "currency": "BRL",
  "sourceStoreId": "internal_store_001",
  "cloneType": "visual_and_products"
}
```

### `external_reference_blueprint`

```json
{
  "mode": "external_reference_blueprint",
  "requestedByUserId": "operator",
  "projectName": "Projeto Gamma",
  "brandName": "Brand Gamma",
  "market": "US",
  "language": "en",
  "currency": "USD",
  "sourceUrl": "https://example-store.com",
  "cloneType": "public_visual_only"
}
```

### `setup_and_clone`

```json
{
  "mode": "setup_and_clone",
  "requestedByUserId": "operator",
  "projectName": "Projeto Delta",
  "brandName": "Brand Delta",
  "market": "CA",
  "language": "en",
  "currency": "CAD",
  "sourceStoreId": "internal_store_002",
  "cloneType": "visual_and_products",
  "notes": "Setup padrao + clone."
}
```

## Comandos de qualidade

```bash
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm build
```
