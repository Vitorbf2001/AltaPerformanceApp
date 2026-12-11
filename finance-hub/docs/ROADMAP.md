# Roadmap, status e como testar

Legenda: ✅ pronto e ligado ao banco · 🟡 parcial · ⏳ pendente (aparece como "em breve" no menu, sem botão funcional falso)

## Fase 1 — Fundação ✅
- ✅ Projeto Next.js 16 + TS estrito + Tailwind v4 + componentes padrão shadcn/ui (Radix), tema claro/escuro.
- ✅ Esquema PostgreSQL completo com RLS em todas as tabelas, triggers de validação, auditoria e bloqueio de meses fechados.
- ✅ Autenticação Supabase (cadastro, login, recuperação de senha, callback), `proxy.ts` protegendo rotas.
- ✅ Espaço financeiro compartilhado, pessoas, convite por link, papéis (administrador / edição / leitura) e permissão de ver dados pessoais do outro.
- ✅ Layout responsivo: sidebar no desktop; navegação inferior (Início, Transações, Planejamento, Relatórios) + botão "+" no celular.
- ✅ PWA instalável (manifest, ícones, service worker sem cache de dados financeiros, página offline).

## Fase 2 — MVP financeiro ✅
- ✅ Contas bancárias (corrente, poupança, investimento, dinheiro, cartão), saldo inicial, saldo atual calculado, titular, finalidade, pessoal/compartilhada. Conta "Nubank — Apartamento" criada no exemplo.
- ✅ Categorias com natureza (consumo fixo/variável, receita, reserva, meta, transferência), arquivamento quando em uso.
- ✅ Transações: receita, despesa, transferência, ajuste; todas as datas (transação, competência, vencimento, pagamento); status; forma de pagamento; tags; observações. Criar, editar, excluir (uma ou parcelas futuras), duplicar, pesquisar, filtrar, agrupar por categoria, marcar como pago, pagamento parcial, estorno.
- ✅ Registro rápido: "Mercado 185,90 nubank hoje".
- ✅ Parcelamentos e alerta de possível duplicidade.
- ✅ Despesas recorrentes: frequências, valor fixo/variável, reajuste com histórico, débito automático (sem marcar pago), geração idempotente e vínculo com lançamento manual existente.
- ✅ Orçamento mensal por categoria (planejado, realizado, comprometido, saldo, %, média de meses completos, variação), copiar mês anterior, rendas por pessoa com vigência.
- ✅ Dashboard: 11 indicadores com explicação de cada número, 7 gráficos, filtros (mês, pessoa, conta, categoria), próximos vencimentos.
- ✅ Finanças do Casal: rendas, participação, regras de divisão (50/50, proporcional, %, valor fixo) com vigência, contribuição, pendente, sobra por pessoa, transferência necessária para a conta da casa, fechamento mensal com snapshot.
- ✅ Exportação CSV/Excel (transações e orçamento) e exportação de dados pessoais (JSON).

## Fase 3 — Gestão avançada ✅
- ✅ **Cartões** (`/cartoes`): limite, uso e limite disponível com alerta (≥ 80%), fatura atual, faturas futuras, situação (aberta/fechada/parcial/paga/vencida), pagamento da fatura (total ou parcial, como transferência), compras por fatura, por categoria e por responsável, parcelamentos em andamento e **simulador de compra parcelada** (não grava nada até confirmar).
- ✅ **Assinaturas** (`/assinaturas`): serviço, valor, ciclo, próxima cobrança, meio de pagamento, responsável, categoria, status, início; totais mensal/anual equivalentes, ativas, próximos vencimentos, histórico de reajustes, canceladas com motivo, economia com cancelamentos e simulação de economia potencial; alerta de renovação anual.
- ✅ **Metas e reservas** (`/metas`): valor, saldo inicial, prazo, aporte mensal, responsáveis, conta vinculada, aportes e retiradas (transferências), histórico, progresso, projeção de conclusão, aporte necessário para o prazo, gráfico de evolução. **Reserva de emergência** de 3 a 6 meses de despesas essenciais (ou valor personalizado).
- ✅ **Calendário financeiro** (`/calendario`): visão mensal e lista; contas a vencer e vencidas, recebimentos, fechamento e vencimento de cartões, assinaturas, recorrências ainda não geradas (com botão para gerar), prazos de metas e aportes planejados; marcar como pago e ações da transação.
- ✅ **Alertas dentro do app** (sino no topo): vencidas, a vencer, renovações anuais, faturas, limite do cartão, categorias acima do orçamento.
- ✅ **Comprovantes**: anexar ao criar ou editar, ver (link temporário) e remover; ícone na lista de transações.
- ✅ **Relatórios**: comparativos mês/trimestre/ano/planejado, por pessoa, patrimônio, valor comprometido com assinaturas. Dashboard passa a mostrar o total guardado em metas e o saldo da reserva de emergência.

## Fase 4 — Inteligência financeira
- 🟡 Previsão de fechamento do mês (pronta no dashboard). **Falta:** projeção 3/6/12 meses.
- ⏳ Simulador de cenários.
- ⏳ Importação CSV/OFX (a deduplicação por impressão digital já existe no banco: `transactions_unique_import`).
- 🟡 Alertas: central de alertas dentro do app pronta (Fase 3). **Falta:** notificações push.
- ⏳ Exclusão de conta pelo próprio usuário (hoje: exportação dos dados; exclusão exige ação administrativa no Supabase).
- ⏳ Envio do convite por e-mail (hoje: link para copiar e enviar).

## Como testar

```bash
cd finance-hub
npm install
npm test           # 126 testes (cálculos + Postgres real via PGlite: migração, RLS, regras)
npm run typecheck
npm run lint
npm run build
```

Testes de destaque:
- `tests/plan.test.ts` — caso inicial 5.449,00 / 3.229,75 / 2.219,25 / alocação total.
- `tests/split.test.ts` — divisão proporcional (68.048 + 71.927 centavos = 1.399,75), mudança de renda com vigência.
- `tests/ledger.test.ts` — transferência não é receita, cartão sem contagem dupla, estorno, pagamento parcial.
- `tests/schedule.test.ts` — recorrências, dia 31, parcelas, faturas.
- `tests/forecast-couple.test.ts` — previsão de saldo, contribuição do casal, transferência para a conta do apartamento.
- `tests/phase3.test.ts` — faturas (FIFO, parcial, vencida), limite, simulador, metas e projeção, reserva de emergência, assinaturas (anual x caixa, cancelamento, reajustes), calendário sem duplicidade e alertas.
- `tests/db/rls.test.ts` — isolamento entre espaços, transações pessoais invisíveis ao parceiro sem permissão, leitor não escreve, duplicidade de recorrência, mês fechado, reserva não pode ser despesa.

Teste manual: configure o Supabase (README), crie a conta, crie o espaço com o plano de exemplo e confira o Planejamento (renda 5.449,00, despesas 3.229,75, não alocado 0,00).

### Limitação conhecida da verificação
Os testes de integração rodam contra um Postgres real (PGlite) com as migrações reais (inclusive metas, assinaturas e comprovantes), mas **a interface autenticada não foi testada ponta a ponta contra um Supabase em execução** neste ambiente (as imagens/binários do Supabase não puderam ser baixados). Foram verificados: build de produção, redirecionamento de rotas protegidas, cabeçalhos de segurança e renderização das telas de login/cadastro e das telas da Fase 3 (com dados fictícios, sem banco) em desktop e celular. O envio de comprovantes depende do Storage do Supabase e não pôde ser exercitado aqui.
