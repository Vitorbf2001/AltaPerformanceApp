import type { ISODate } from "./dates";
import type { EffectiveStatus, Transaction } from "./types";

export const STATUS_LABEL: Record<EffectiveStatus, string> = {
  planned: "Previsto",
  pending: "Pendente",
  paid: "Pago",
  overdue: "Vencido",
  cancelled: "Cancelado",
};

/** Data relevante para vencimento: vencimento explícito ou, na falta dele, a data da transação. */
export function dueDateOf(tx: Pick<Transaction, "due_date" | "transaction_date">): ISODate {
  return tx.due_date ?? tx.transaction_date;
}

export function effectiveStatus(
  tx: Pick<Transaction, "status" | "due_date" | "transaction_date">,
  today: ISODate,
): EffectiveStatus {
  if ((tx.status === "pending" || tx.status === "planned") && dueDateOf(tx) < today) return "overdue";
  return tx.status;
}

export function isOpen(tx: Pick<Transaction, "status">): boolean {
  return tx.status === "planned" || tx.status === "pending";
}
