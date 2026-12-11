import { daysBetween, type ISODate } from "./dates";
import type { Cents } from "./money";

export interface DupCandidate {
  id?: string;
  amount_cents: Cents;
  transaction_date: ISODate;
  account_id: string | null;
  description: string;
  type: string;
  status?: string;
}

function normDesc(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Detecta possíveis duplicatas: mesmo tipo, mesmo valor, mesma conta (quando informada)
 * e data a até `windowDays` dias. Descrições parecidas aumentam a confiança.
 */
export function findPossibleDuplicates<T extends DupCandidate>(
  candidate: DupCandidate,
  existing: T[],
  windowDays = 3,
): Array<{ tx: T; confidence: "high" | "medium" }> {
  const out: Array<{ tx: T; confidence: "high" | "medium" }> = [];
  const cd = normDesc(candidate.description);
  for (const tx of existing) {
    if (tx.id && tx.id === candidate.id) continue;
    if (tx.status === "cancelled") continue;
    if (tx.type !== candidate.type || tx.amount_cents !== candidate.amount_cents) continue;
    if (candidate.account_id && tx.account_id && tx.account_id !== candidate.account_id) continue;
    if (Math.abs(daysBetween(tx.transaction_date, candidate.transaction_date)) > windowDays) continue;
    const td = normDesc(tx.description);
    const similar = cd.length > 0 && td.length > 0 && (cd.includes(td) || td.includes(cd));
    out.push({ tx, confidence: similar || tx.transaction_date === candidate.transaction_date ? "high" : "medium" });
  }
  return out;
}

/** Chave estável para deduplicar linhas importadas (hash simples, determinístico). */
export function importFingerprint(c: Pick<DupCandidate, "amount_cents" | "transaction_date" | "description" | "account_id">): string {
  return [c.account_id ?? "", c.transaction_date, c.amount_cents, normDesc(c.description)].join("|");
}
