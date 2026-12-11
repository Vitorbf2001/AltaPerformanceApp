import { parseMoney, type Cents } from "./money";
import { addDaysISO, isISODate, type ISODate } from "./dates";

export interface QuickAddResult {
  description: string;
  amount: Cents | null;
  date: ISODate;
  accountId: string | null;
  categoryId: string | null;
  installments: number | null;
  type: "expense" | "income";
}

interface Named {
  id: string;
  name: string;
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

function matchByName<T extends Named>(token: string, items: T[]): T | undefined {
  const t = norm(token);
  if (!t) return undefined;
  return (
    items.find((i) => norm(i.name) === t) ??
    items.find((i) => norm(i.name).startsWith(t)) ??
    items.find((i) => norm(i.name).split(/[\s—-]+/).includes(t))
  );
}

function parseDateToken(token: string, today: ISODate): ISODate | null {
  const t = norm(token);
  if (t === "hoje") return today;
  if (t === "ontem") return addDaysISO(today, -1);
  if (t === "anteontem") return addDaysISO(today, -2);
  if (t === "amanha") return addDaysISO(today, 1);
  const m = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (m) {
    const year = m[3] ? (m[3].length === 2 ? `20${m[3]}` : m[3]) : today.slice(0, 4);
    const iso = `${year}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
    return isISODate(iso) ? iso : null;
  }
  return isISODate(t) ? t : null;
}

/**
 * Interpreta um registro rápido, ex.: "Mercado — R$ 185,90 — Nubank — Hoje".
 * Separadores aceitos: "—", "-", ",", ";" ou "|". Ordem livre.
 * Extras: "3x" (parcelas), "+" no valor indica receita ("Salário — +2649 — Nubank").
 */
export function parseQuickAdd(
  text: string,
  ctx: { today: ISODate; accounts: Named[]; categories: Named[] },
): QuickAddResult {
  const parts = text
    .split(/\s+[—–-]\s+|\s*[|;]\s*|\s*—\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  const result: QuickAddResult = {
    description: "",
    amount: null,
    date: ctx.today,
    accountId: null,
    categoryId: null,
    installments: null,
    type: "expense",
  };
  const descParts: string[] = [];
  for (const raw of parts) {
    const p = raw.trim();
    const inst = p.match(/^(\d{1,3})\s*x$/i);
    if (inst) {
      result.installments = Number(inst[1]);
      continue;
    }
    if (result.amount === null && /^[+-]?\s*(r\$)?\s*[\d.,]+$/i.test(p)) {
      const isIncome = p.startsWith("+");
      const v = parseMoney(p.replace(/^[+-]/, ""));
      if (v !== null && v > 0) {
        result.amount = v;
        if (isIncome) result.type = "income";
        continue;
      }
    }
    const d = parseDateToken(p, ctx.today);
    if (d) {
      result.date = d;
      continue;
    }
    if (!result.accountId) {
      const acc = matchByName(p, ctx.accounts);
      if (acc) {
        result.accountId = acc.id;
        continue;
      }
    }
    descParts.push(p);
  }
  result.description = descParts.join(" ").trim();
  const cat = matchByName(result.description, ctx.categories) ?? descParts.map((d) => matchByName(d, ctx.categories)).find(Boolean);
  result.categoryId = cat?.id ?? null;
  return result;
}
