# Arquitetura

## Visão geral

```
Navegador (PWA)                     Vercel (Next.js 16)                         Supabase
┌──────────────────┐   RSC/HTML   ┌────────────────────────────────┐  HTTPS   ┌──────────────────────┐
│ Client components│◀────────────│ Server Components (leitura)    │─────────▶│ PostgREST (RLS)      │
│ (formulários,    │  Server      │ Server Actions (escrita, zod)  │  JWT do  │ PostgreSQL 15+       │
│  gráficos)       │──Actions────▶│ proxy.ts (sessão + proteção)   │  usuário │ Auth (e-mail/senha)  │
└──────────────────┘              │ Route handlers (export CSV/XLSX│          │ Storage (comprovantes│
                                  └────────────────────────────────┘          └──────────────────────┘
```

- **Sem API própria com privilégios**: o servidor Next usa a sessão do próprio usuário (cookie) e a chave anon. Toda autorização acontece no **Postgres via RLS**. Mesmo que alguém chame o Supabase diretamente com sua sessão, só verá o que as políticas permitem.
- **Leitura** em Server Components (`src/lib/data/*`), **escrita** em Server Actions (`src/lib/actions/*`) seguidas de `revalidatePath` + `router.refresh()` — sem recarregar a página.
- **Regras financeiras puras** em `src/lib/finance/*` (sem I/O), 100% testadas. A interface e as ações apenas chamam essas funções.

## Estrutura de pastas

```
finance-hub/
├─ supabase/migrations/        # SQL versionado (esquema, RLS, RPCs, auditoria, storage)
├─ src/
│  ├─ proxy.ts                 # renova sessão Supabase e redireciona não autenticados
│  ├─ app/
│  │  ├─ (auth)/entrar|cadastro
│  │  ├─ onboarding/           # cria espaço (+ planejamento de exemplo opcional)
│  │  ├─ convite/[token]/      # aceite de convite
│  │  ├─ (app)/                # área logada: layout com sidebar / navegação inferior
│  │  │  ├─ inicio/            # dashboard
│  │  │  ├─ transacoes/        # CRUD, busca, filtros, agrupamento, export
│  │  │  ├─ planejamento/      # rendas + orçamento por categoria
│  │  │  ├─ recorrentes/       # despesas fixas e recorrentes
│  │  │  ├─ contas/            # contas bancárias, dinheiro, cartões (básico)
│  │  │  ├─ casal/             # divisão, prestação de contas, fechamento mensal
│  │  │  ├─ relatorios/        # indicadores e comparativos
│  │  │  └─ configuracoes/     # pessoas, convites, permissões, categorias, auditoria
│  │  └─ api/exportar|meus-dados
│  ├─ components/ui/           # design system (padrão shadcn/ui sobre Radix)
│  ├─ components/app/          # shell, formulário de transação, gráficos, cards
│  └─ lib/
│     ├─ finance/              # regras de negócio puras (dinheiro, datas, ledger, orçamento, divisão,
│     │                        #   recorrência, parcelas, cartão, previsão, registro rápido, duplicidade)
│     ├─ data/                 # contexto da sessão, consultas, montagem dos números do mês
│     ├─ actions/              # Server Actions validadas com zod
│     └─ supabase/             # clientes server/browser
└─ tests/                      # unidade (lib/finance) + integração do banco (tests/db)
```

## Modelo de dados

| Tabela | Finalidade |
|---|---|
| `profiles` | Nome do usuário (criado por trigger no cadastro) |
| `spaces` | Espaço financeiro (ex.: "Casa") |
| `space_members` | Pessoas do espaço. Podem existir **sem login** (ex.: Giulia antes do convite). `role` = owner/editor/viewer; `share_personal` autoriza os demais a VER seus dados pessoais |
| `space_invites` | Convite por e-mail com token aleatório (64 hex), expira em 14 dias |
| `accounts` | Contas: corrente, poupança, dinheiro, investimento, cartão, outra. `scope` pessoal/compartilhada; titular; saldo inicial; limite/fechamento/vencimento para cartão |
| `categories` | `kind` (income/expense/reserve/goal/transfer) define a contabilidade; `nature` fixa/variável; `essential`; subcategorias via `parent_id` |
| `transactions` | Lançamentos. Datas: transação, competência, vencimento, pagamento. Status armazenado: previsto/pendente/pago/cancelado (**vencido é derivado**). Parcelas (`installment_group_id`), recorrência (`recurring_rule_id` + `occurrence_date`), estorno (`reversal_of`), importação (`import_fingerprint`) |
| `recurring_rules` + `recurring_rule_amounts` | Regras de recorrência e histórico de reajustes. Assinaturas são regras com `is_subscription` (+ `cancelled_on`, `cancel_reason`) |
| `goals` | Metas e reserva de emergência (`kind`): valor desejado (ou meses × despesas essenciais), saldo inicial, aporte mensal, prazo, conta onde o dinheiro fica, responsáveis. Movimentos = transações com `goal_id` |
| `member_incomes` | Renda líquida planejada por pessoa, com vigência mensal (histórico) |
| `split_rules` | Regra de divisão com vigência mensal (histórico) |
| `budget_items` | Orçamento por mês e categoria, com seção (despesas / distribuição) e ordem |
| `month_closings` | Fechamento mensal: snapshot imutável da regra, rendas e prestação de contas |
| `audit_log` | Auditoria automática (trigger) de inserções, edições e exclusões |
| `imports` | Histórico de importações de extrato (arquivo, conta, linhas importadas, repetidas e ignoradas). Lançamentos importados têm `import_id` |

Dinheiro: **`bigint` em centavos** em todas as colunas. Datas financeiras: `date` (sem fuso); "hoje" é calculado em `America/Bahia`.

### Garantias no banco (além do código)

- `CHECK`: valor ≠ 0 e positivo (exceto ajuste/estorno), transferência com origem ≠ destino, pago exige data de pagamento, parcelas consistentes, conta pessoal com titular, cartão com fechamento/vencimento.
- Trigger `validate_transaction`: categoria compatível com o tipo (despesa só com categoria de consumo; aporte em reserva só como transferência), referências do mesmo espaço.
- `UNIQUE (recurring_rule_id, occurrence_date)`: impossível gerar a mesma obrigação duas vezes.
- `UNIQUE (space_id, import_fingerprint)`: impossível importar a mesma linha de extrato duas vezes.
- Trigger `validate_transaction` (Fase 3): transação com `goal_id` só pode ser transferência que entra/sai da conta da meta; `receipt_path` precisa estar em `<espaço>/<transação>/`.
- `goals`: no máximo uma reserva de emergência ativa por espaço (índice único parcial); conta da meta não pode ser cartão; categoria só de reserva/meta.
- Assinatura cancelada não pode continuar ativa (`recurring_cancel_consistent`).
- Trigger `guard_closed_month`: meses fechados não aceitam inserção/edição/exclusão.
- Trigger `guard_member_update`: só administradores mudam papéis; o espaço sempre mantém um administrador.

## Segurança

- **RLS em todas as tabelas.** Funções `security definer` (`is_member`, `can_write`, `is_admin`, `can_view_owned`, `can_edit_owned`) evitam recursão e centralizam a regra.
- **Privacidade pessoal:** transações/contas/recorrências `personal` só são visíveis ao dono (ou a todos se ele ativar `share_personal`) e só editáveis pelo dono. Para uma pessoa ainda sem login, o administrador gerencia os dados dela até o convite ser aceito.
- **Convites:** `accept_invite` exige que o e-mail do usuário logado seja o e-mail convidado; token aleatório, expiração e revogação.
- **Auditoria** visível aos membros, mas filtrada para não vazar dados pessoais de terceiros.
- **Comprovantes:** bucket privado; leitura só se a transação dona do arquivo for visível ao usuário (RLS), limite de 5 MB e tipos permitidos.
- **Headers:** CSP restritiva (somente o próprio domínio e o Supabase), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- **Validação** com zod nas Server Actions + constraints no banco. Exportação CSV neutraliza injeção de fórmulas.
- **Exclusão de conta:** `account_deletion_preview()` e `delete_my_account('EXCLUIR')` (security definer) apagam os dados do próprio usuário e o login; comprovantes são removidos do Storage antes.
- **Sem segredos no cliente:** apenas URL e chave anon (públicas por design). Nenhuma `service_role` no app.
- **Service worker** não armazena dados financeiros em cache (apenas assets estáticos e a página offline).

## Telas e navegação

- **Seções:** Início, Transações, Planejamento, Calendário, Fixas e recorrentes, Assinaturas, Contas, Cartões, Metas e reservas, Finanças do Casal, Relatórios, Previsão e simulador, Importar extrato, Configurações.
- **Alertas (sino no topo):** calculados a cada carregamento — contas vencidas e a vencer (antecedência da regra), renovações anuais, faturas a vencer/vencidas, uso do limite ≥ 80%, categorias acima do orçamento. Notificações push: etapa posterior.
- **Desktop:** sidebar com todas as seções, botão "Nova transação", seletor de espaço, tema.
- **Celular:** barra inferior com Início, Transações, **+** (registrar), Planejamento, Relatórios; menu superior para as demais seções.
- **Seletor de visão** (topo): Individual (meus lançamentos pessoais) · Casal (compartilhados) · Consolidada (tudo que tenho permissão de ver).
- **Registro rápido:** o botão + abre o formulário com foco no valor; o campo "registro rápido" interpreta `Mercado — R$ 185,90 — Nubank — Hoje` (também `ontem`, `05/12`, `10x`, `+2649` para receita).
- Cada número do dashboard tem um ícone ⓘ explicando o cálculo.
