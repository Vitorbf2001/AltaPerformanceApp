# Finance Hub

Gestão financeira pessoal e do casal: transações, contas, orçamento, despesas recorrentes, divisão de despesas e previsão de fechamento do mês. PWA responsiva, em português, com dados em **Supabase (PostgreSQL + Auth + RLS)**.

> Status: **Fases 1 a 4 concluídas** (fundação, MVP financeiro, gestão avançada e inteligência financeira). Notificações push ficam para uma próxima etapa. Veja [`docs/ROADMAP.md`](docs/ROADMAP.md) para o que está pronto, o que falta e como testar.

## Stack

| Camada | Escolha | Versão |
|---|---|---|
| Framework | Next.js (App Router, Server Actions, `proxy.ts`) | 16.5 |
| UI | React + TypeScript (strict) | 19.3 / 6.0 |
| Estilo | Tailwind CSS v4 + componentes no padrão shadcn/ui (Radix) | 4.3 |
| Dados/Auth | Supabase (`@supabase/ssr`), RLS em todas as tabelas | 2.120 |
| Gráficos | Recharts | 3.11 |
| Datas | date-fns + `@date-fns/tz` (America/Bahia) | 4.4 |
| Validação | zod (cliente e servidor) + constraints/triggers no banco | 4.6 |
| Testes | Vitest + PGlite (Postgres real em WASM para testar migrações e RLS) | 5.1 |

## Rodando localmente

```bash
cd finance-hub
npm install
cp .env.example .env.local   # preencha URL e chave anon do Supabase
npm run dev                  # http://localhost:3000
```

### Banco de dados

1. Crie um projeto no [Supabase](https://supabase.com) (região São Paulo recomendada).
2. Aplique as migrações, em ordem:
   - `supabase/migrations/20261211000001_init.sql` — esquema, RLS, funções, auditoria.
   - `supabase/migrations/20261211000002_storage.sql` — bucket privado de comprovantes.
   - `supabase/migrations/20261212000001_fase3.sql` — metas, assinaturas, validação de comprovantes.
   - `supabase/migrations/20261213000001_fase4.sql` — histórico de importações, exclusão da própria conta.

   Pelo CLI: `npx supabase link --project-ref <ref>` e `npx supabase db push`. Ou cole os arquivos no SQL Editor.
3. Em **Authentication → URL Configuration**, defina o *Site URL* (ex.: `https://seu-app.vercel.app`) e adicione `https://seu-app.vercel.app/**` às *Redirect URLs*.
4. (Opcional, para convites por e-mail) veja [`docs/CONFIGURACAO-EMAIL.md`](docs/CONFIGURACAO-EMAIL.md): SMTP próprio e modelos de e-mail.

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e execução de produção |
| `npm test` | 147 testes: cálculos financeiros + integração do banco (RLS, regras contábeis) |
| `npm run typecheck` | TypeScript estrito |
| `npm run lint` | ESLint (config do Next) |

## Deploy na Vercel

Este diretório vive dentro do repositório `AltaPerformanceApp`. Crie um **novo projeto** na Vercel apontando para o mesmo repositório com **Root Directory = `finance-hub`** (o app existente na raiz não é afetado). Variáveis de ambiente: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`. Nenhuma chave de serviço é usada pelo app.

## Documentação

- [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) — arquitetura, banco de dados, segurança, telas e fluxos.
- [`docs/REGRAS-FINANCEIRAS.md`](docs/REGRAS-FINANCEIRAS.md) — regras contábeis (o que é despesa, competência x caixa, cartão, reservas...).
- [`docs/ROADMAP.md`](docs/ROADMAP.md) — fases, status, como testar, pendências.
- [`docs/DECISOES.md`](docs/DECISOES.md) — registro de decisões técnicas.
- [`docs/CONFIGURACAO-EMAIL.md`](docs/CONFIGURACAO-EMAIL.md) — envio de convites por e-mail (SMTP e modelos).
