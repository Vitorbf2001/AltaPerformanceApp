# Decisões técnicas

| # | Decisão | Motivo |
|---|---|---|
| 1 | App em `finance-hub/` dentro do repositório existente | O repositório já contém outro app (AltaPerformance, Vite) com deploy próprio. Isolar evita quebrá-lo; na Vercel basta outro projeto com Root Directory `finance-hub`. |
| 2 | Next.js 16 + React 19 + TypeScript 6.0 (não 7) | `eslint-config-next` 16 exige `typescript < 6.1`; TS 7 (nativo) ainda não é suportado pela cadeia do Next. |
| 3 | `proxy.ts` em vez de `middleware.ts` | Convenção nova do Next 16 (middleware foi depreciado). |
| 4 | Componentes no padrão shadcn/ui escritos no repositório | O CLI do shadcn baixa do registro deles; aqui os componentes foram escritos diretamente sobre Radix (`radix-ui`) + CVA + tailwind-merge, mesmo padrão e API. |
| 5 | Centavos inteiros (`bigint`) | Precisão exata; sem erros de ponto flutuante. |
| 6 | "Vencido" derivado, não armazenado | Evita job agendado e dados desatualizados. |
| 7 | Pessoas (`space_members`) desacopladas de usuários | Permite planejar com a Giulia antes de ela criar conta; o convite apenas vincula o login à pessoa. |
| 8 | Autorização 100% no Postgres (RLS) | Uma única fonte de verdade; o app não usa `service_role`. |
| 9 | Regras financeiras como funções puras | Testáveis sem banco/UI; a mesma função alimenta dashboard, planejamento e fechamento. |
| 10 | Testes de banco com PGlite | Postgres real em WASM: as migrações e as políticas RLS são executadas de verdade nos testes, sem Docker. |
| 11 | Saldos calculados no servidor a partir de todas as transações visíveis | Volume de um casal é pequeno (milhares de linhas); evita inconsistência entre visões. Otimização futura: views materializadas/`security_invoker`. |
| 12 | Convite por link (copiar e enviar) | Envio de e-mail transacional exige provedor SMTP configurado; o link é amarrado ao e-mail convidado e expira. |
| 13 | Gráficos de barras horizontais em vez de pizza | Comparação de categorias mais legível; paleta categórica fixa validada para daltonismo; vermelho reservado para "acima do orçamento". |
| 14 | Service worker sem cache de dados | Dados financeiros sempre da rede; nada sensível fica no aparelho. |
| 15 | Mês fechado bloqueado por trigger | Garante histórico imutável; correções entram como ajuste/estorno em mês aberto. |
| 16 | Assinaturas como recorrências marcadas (`is_subscription`) | Reaproveita geração idempotente, reajustes e prevenção de duplicidade; o caixa reflete só o mês da cobrança. |
| 17 | Situação da fatura calculada (FIFO), sem tabela de faturas | Evita estado duplicado e inconsistências; pagamento continua sendo uma transferência comum. |
| 18 | Metas com conta vinculada; aporte = transferência com `goal_id` | O dinheiro permanece no patrimônio e nunca vira consumo; o banco rejeita despesa vinculada a meta. |
| 19 | Reserva de emergência com alvo dinâmico | Meses × despesas essenciais (histórico ou orçamento), recalculado automaticamente; valor fixo opcional. |
| 20 | Alertas calculados, não armazenados | Sempre coerentes com os dados; push fica para etapa posterior. |
| 21 | Upload de comprovante direto do navegador ao Storage | O arquivo não passa pelo servidor do app; RLS do Storage + validação do caminho no banco garantem isolamento. |
