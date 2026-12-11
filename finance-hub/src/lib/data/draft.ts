import type { TransactionRow } from "./rows";
import type { TxDraft } from "@/components/app/app-data";
import type { TxLite } from "@/components/app/tx-actions";

export function toTxLite(t: TransactionRow): TxLite {
  const draft: TxDraft = {
    type: t.type,
    status: t.status,
    amount: Math.abs(t.amount_cents),
    adjustmentSign: t.amount_cents < 0 ? "-" : "+",
    description: t.description,
    category_id: t.category_id,
    subcategory_id: t.subcategory_id,
    account_id: t.account_id,
    to_account_id: t.to_account_id ?? null,
    scope: t.scope,
    responsible_member_id: t.responsible_member_id,
    payment_method: (t.payment_method as TxDraft["payment_method"]) ?? null,
    transaction_date: t.transaction_date,
    competence_date: t.competence_date,
    due_date: t.due_date ?? null,
    paid_date: t.paid_date ?? null,
    notes: t.notes,
    tags: t.tags,
    receipt_path: t.receipt_path,
  };
  return {
    id: t.id,
    type: t.type,
    status: t.status,
    amount_cents: t.amount_cents,
    description: t.description,
    installment_group_id: t.installment_group_id ?? null,
    reversal_of: t.reversal_of,
    draft,
  };
}
