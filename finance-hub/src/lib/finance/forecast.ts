import { sumCents, type Cents } from "./money";
import { monthEnd, type ISODate, type MonthKey } from "./dates";
import { accountBalances, consolidatedBalance, openCashFlows, isAssetAccount } from "./ledger";
import { unpaidInvoicesDueUntil } from "./creditCard";
import type { Account, Transaction } from "./types";

export interface MonthForecast {
  /** Saldo hoje em contas de ativo (cartão excluído). */
  currentBalance: Cents;
  expectedInflows: Cents;
  expectedOutflows: Cents;
  /** Faturas de cartão a vencer até o fim do mês que ainda não têm pagamento lançado. */
  cardInvoicesDue: Cents;
  /** Orçamento variável ainda não gasto (estimativa de gastos até o fim do mês). */
  estimatedVariableSpending: Cents;
  /** Saldo projetado ANTES dos aportes planejados ainda não realizados. */
  projectedBeforeContributions: Cents;
  pendingContributions: Cents;
  /** Dinheiro livre após todas as obrigações e aportes. */
  projectedAfterAll: Cents;
}

export interface ForecastInput {
  accounts: Account[];
  txs: Transaction[];
  today: ISODate;
  month: MonthKey;
  /** Soma do que ainda resta no orçamento de categorias VARIÁVEIS (planejado − realizado − comprometido, mínimo 0). */
  remainingVariableBudget: Cents;
  /** Aportes planejados para o mês ainda não realizados (planejado − realizado, mínimo 0). */
  pendingContributions: Cents;
}

/**
 * Previsão de fechamento do mês (fluxo de caixa).
 * saldo atual + entradas previstas − saídas previstas − faturas a vencer − gastos variáveis estimados.
 * Transferências entre contas de ativo não alteram o consolidado (não são receita nem despesa).
 */
export function forecastMonth(input: ForecastInput): MonthForecast {
  const { accounts, txs, today, month } = input;
  const end = monthEnd(month);
  const balances = accountBalances(accounts, txs, today);
  const currentBalance = consolidatedBalance(accounts, balances);
  // Pendências já vencidas também entram: ainda vão sair do caixa.
  const open = openCashFlows(txs, accounts, null, end);
  // Pagamentos de fatura já lançados como transferência pendente estão em `open.outflows`;
  // aqui somamos só o que ainda não tem pagamento lançado.
  const pendingCardPayments = txs
    .filter((t) => t.type === "transfer" && (t.status === "pending" || t.status === "planned"))
    .filter((t) => accounts.find((a) => a.id === t.to_account_id)?.kind === "credit_card")
    .reduce((a, t) => a + t.amount_cents, 0);
  const cardInvoicesDue = Math.max(
    sumCents(
      accounts
        .filter((a) => a.kind === "credit_card")
        .map((c) =>
          unpaidInvoicesDueUntil(
            c,
            txs.filter((t) => t.status === "paid" || t.type === "expense"),
            end,
          ),
        ),
    ) - pendingCardPayments,
    0,
  );
  const projectedBeforeContributions =
    currentBalance + open.inflows - open.outflows - cardInvoicesDue - input.remainingVariableBudget;
  return {
    currentBalance,
    expectedInflows: open.inflows,
    expectedOutflows: open.outflows,
    cardInvoicesDue,
    estimatedVariableSpending: input.remainingVariableBudget,
    projectedBeforeContributions,
    pendingContributions: input.pendingContributions,
    projectedAfterAll: projectedBeforeContributions - input.pendingContributions,
  };
}

export { isAssetAccount };
