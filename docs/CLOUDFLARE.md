# Deploy na Cloudflare (Workers)

Desde 2026-12-01 a página também roda na Cloudflare, porque o deploy da Vercel foi desativado por limite do plano.

- URL principal: https://clonar.teteatete.com.br (Custom Domain; secret `PUBLIC_URL` aponta para ela, usada nos links do portal/cadastro)
- Também respondem: https://clonarfredy.leadsteteatete.workers.dev e o domínio *.fredygo.com.br
- Worker: `clonarfredy` (conta `f3e7245919cc3a39981902f7c9d31007`)

## Como funciona

- `public/` sobe como assets estáticos.
- `cloudflare/worker.mjs` recebe todos os pedidos e aplica os mesmos `rewrites` e `headers` do `vercel.json`, que ele lê no build.
- `/api/<nome>` chama a função `api/<nome>.js` sem alteração. O Worker entrega a ela um `req`/`res` no formato do Node, com suporte a streaming (NDJSON do prompt).
- O Worker não tem sistema de arquivos. O `cloudflare/build-templates.mjs` empacota `templates/**` em `cloudflare/templates.gen.mjs`, que fica fora do git. O `wrangler.jsonc` troca `node:fs` e `node:fs/promises` pelos shims de `cloudflare/`, que leem esse pacote.
- A var `VERCEL=1` mantém o `lib/store.js` no modo servidor: Supabase, ou o erro 503 claro, e nunca o arquivo local.
- O código continua igual para a Vercel e para o `node scripts/dev.js`.

## Deploy

No git-bash:

```bash
export CLOUDFLARE_ACCOUNT_ID=f3e7245919cc3a39981902f7c9d31007
node cloudflare/build-templates.mjs && wrangler deploy
```

Também dá para rodar `npm run cf:deploy`, se o npm estiver liberado. **Rode o build dos templates antes de todo deploy**, senão o Worker sobe com os templates antigos.

## Segredos

Cadastre cada um com `wrangler secret put NOME`. Os nomes são os mesmos da tabela de variáveis do README:

`WTS_MODEL_TOKEN`, `WTS_MODEL_TOKEN_DUDA`, `APP_PASSWORD`, `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `HELENA_PARTNER_TOKEN`, `HELENA_PARTNER_TOKEN_DUDA`, `ANTHROPIC_API_KEY`, `PRE_SIGNUP_SECRET`, `N8N_BASE_URL`, `N8N_API_KEY` e, se usar, `PUBLIC_URL`, `SIGNUP_WEBHOOK_URL` e `DATA_SECRET`.

Para conferir: `wrangler secret list`.

## Testar localmente como na Cloudflare

1. Crie um `.dev.vars` com as variáveis. Ele fica fora do git.
2. Rode `node cloudflare/build-templates.mjs && wrangler dev`.
