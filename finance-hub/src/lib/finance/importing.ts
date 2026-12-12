import { isISODate, type ISODate } from "./dates";
import { importFingerprint } from "./duplicates";
import { parseMoney, type Cents } from "./money";

/** Linha normalizada de um extrato (valor com sinal: negativo = saída). */
export interface StatementRow {
  line: number;
  date: ISODate;
  description: string;
  amount: Cents;
  /** Identificador do banco (OFX FITID), quando existe. */
  externalId?: string;
}

export interface ParseIssue {
  line: number;
  message: string;
}

// ---------- CSV -------------------------------------------------------------

export function detectDelimiter(text: string): "," | ";" | "\t" {
  const sample = text.replace(/^﻿/, "").split(/\r?\n/).slice(0, 10).join("\n");
  const count = (d: string) => {
    let n = 0;
    let quoted = false;
    for (const ch of sample) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch === d) n++;
    }
    return n;
  };
  const options: Array<"," | ";" | "\t"> = [";", "\t", ","];
  return options.reduce((best, d) => (count(d) > count(best) ? d : best), ";");
}

/** CSV com aspas (RFC 4180), BOM e quebras de linha \n ou \r\n. */
export function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const s = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

/** Datas comuns em extratos: 05/12/2026, 05/12/26, 2026-12-05, 05-12-2026, 05.12.2026. */
export function parseStatementDate(value: string): ISODate | null {
  const v = value.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (m) return isISODate(`${m[1]}-${m[2]}-${m[3]}`) ? `${m[1]}-${m[2]}-${m[3]}` : null;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(v);
  if (!m) return null;
  const year = m[3]!.length === 2 ? `20${m[3]}` : m[3]!;
  const iso = `${year}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return isISODate(iso) ? iso : null;
}

/** Valores de extrato: "-185,90", "185,90 D", "1.234,56 C", "(50,00)", "R$ -10,00". */
export function parseStatementAmount(value: string): Cents | null {
  let v = value.trim().toUpperCase();
  let sign = 1;
  if (/\s*D$/.test(v)) {
    sign = -1;
    v = v.replace(/\s*D$/, "");
  } else if (/\s*C$/.test(v)) v = v.replace(/\s*C$/, "");
  v = v.replace(/R\$\s*/g, "");
  if (/^-\s/.test(v)) v = `-${v.slice(1).trim()}`;
  const c = parseMoney(v);
  return c === null ? null : c * sign;
}

export interface ColumnMap {
  date: number;
  description: number;
  /** Coluna única com valor assinado... */
  amount: number | null;
  /** ...ou colunas separadas de crédito e débito. */
  credit: number | null;
  debit: number | null;
  /** Inverter sinais (faturas de cartão costumam trazer compras como positivas). */
  invert: boolean;
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/** Sugere o mapeamento das colunas a partir do cabeçalho. */
export function guessColumns(header: string[]): ColumnMap {
  const h = header.map(norm);
  const find = (re: RegExp) => h.findIndex((x) => re.test(x));
  const credit = find(/^(credito|entrada|credit)/);
  const debit = find(/^(debito|saida|debit)/);
  const amount = find(/^(valor|amount|value|montante|quantia)/);
  return {
    date: Math.max(find(/^(data|date|dt)/), 0),
    description: Math.max(find(/(descri|historico|lancamento|title|memo|estabelecimento|detalhe)/), header.length > 1 ? 1 : 0),
    amount: amount >= 0 ? amount : credit < 0 && debit < 0 ? Math.min(2, header.length - 1) : null,
    credit: credit >= 0 && amount < 0 ? credit : null,
    debit: debit >= 0 && amount < 0 ? debit : null,
    invert: false,
  };
}

export function rowsFromCsv(table: string[][], map: ColumnMap, hasHeader: boolean): { rows: StatementRow[]; issues: ParseIssue[] } {
  const rows: StatementRow[] = [];
  const issues: ParseIssue[] = [];
  table.slice(hasHeader ? 1 : 0).forEach((cells, i) => {
    const line = i + (hasHeader ? 2 : 1);
    const date = parseStatementDate(cells[map.date] ?? "");
    const description = (cells[map.description] ?? "").trim().replace(/\s+/g, " ").slice(0, 140);
    let amount: Cents | null = null;
    if (map.amount !== null) amount = parseStatementAmount(cells[map.amount] ?? "");
    else {
      const c = map.credit !== null ? parseStatementAmount(cells[map.credit] ?? "") : null;
      const d = map.debit !== null ? parseStatementAmount(cells[map.debit] ?? "") : null;
      if (c !== null || d !== null) amount = (c ?? 0) - Math.abs(d ?? 0);
    }
    if (!date) return issues.push({ line, message: "Data inválida" });
    if (amount === null || amount === 0) return issues.push({ line, message: "Valor inválido ou zero" });
    rows.push({ line, date, description: description || "Sem descrição", amount: map.invert ? -amount : amount });
  });
  return { rows, issues };
}

// ---------- OFX -------------------------------------------------------------

function ofxTag(block: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i").exec(block);
  return m ? m[1]!.trim() : null;
}

/** OFX 1.x (SGML, sem tags de fechamento) e 2.x (XML). */
export function parseOfx(text: string): { rows: StatementRow[]; issues: ParseIssue[] } {
  const rows: StatementRow[] = [];
  const issues: ParseIssue[] = [];
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  blocks.forEach((raw, i) => {
    const block = raw.split(/<\/STMTTRN>/i)[0]!;
    const line = i + 1;
    const dt = ofxTag(block, "DTPOSTED");
    const amt = ofxTag(block, "TRNAMT");
    const date = dt && /^\d{8}/.test(dt) ? `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6, 8)}` : null;
    const value = amt ? Number(amt.replace(",", ".")) : NaN;
    if (!date || !isISODate(date)) return issues.push({ line, message: "Data inválida no OFX" });
    if (!Number.isFinite(value) || value === 0) return issues.push({ line, message: "Valor inválido no OFX" });
    const name = ofxTag(block, "NAME");
    const memo = ofxTag(block, "MEMO");
    const description = [name, memo && memo !== name ? memo : null].filter(Boolean).join(" — ") || "Sem descrição";
    rows.push({ line, date, description: description.replace(/\s+/g, " ").slice(0, 140), amount: Math.round(value * 100), externalId: ofxTag(block, "FITID") ?? undefined });
  });
  return { rows, issues };
}

export function isOfx(text: string): boolean {
  return /<OFX>|OFXHEADER/i.test(text.slice(0, 2000));
}

// ---------- Deduplicação e categorias -----------------------------------------

/**
 * Impressão digital de cada linha. OFX usa o FITID do banco. No CSV, linhas idênticas
 * no mesmo arquivo (dois cafés iguais no mesmo dia) recebem um sufixo de ocorrência.
 */
export function fingerprintRows(rows: Array<Pick<StatementRow, "date" | "description" | "amount" | "externalId">>, accountId: string): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    if (r.externalId) return `ofx|${accountId}|${r.externalId}`;
    const base = importFingerprint({ account_id: accountId, transaction_date: r.date, amount_cents: r.amount, description: r.description });
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

const KEYWORDS: Array<[RegExp, RegExp]> = [
  [/supermerc|mercado|atacad|hortifruti|assai|carrefour|pao de acucar|padaria/, /mercado/],
  [/posto|combust|shell|ipiranga|uber|99app|99 pop|estaciona|pedagio|sem parar/, /carro|transporte/],
  [/coelba|neoenergia|enel|cemig|light|energia/, /energia/],
  [/vivo|claro|tim |oi fibra|internet|net servicos/, /internet/],
  [/condom/, /condom/],
  [/netflix|spotify|icloud|apple\.com|youtube|google one|chatgpt|openai|prime video|disney|hbo|max/, /assinatura/],
  [/farmac|drogaria|droga|hospital|clinica|laborat|unimed/, /saude/],
  [/ifood|restaurante|bar |lanchonete|cinema|ingresso/, /lazer/],
  [/iptu/, /iptu/],
  [/salario|folha|pagamento de salario|proventos/, /salario/],
];

/**
 * Sugere a categoria: primeiro pelo histórico (mesma descrição já categorizada),
 * depois por palavras-chave conhecidas. O usuário sempre confirma antes de importar.
 */
export function suggestCategory(
  description: string,
  isIncome: boolean,
  history: Array<{ description: string; category_id: string | null; type: string }>,
  categories: Array<{ id: string; name: string; kind: string }>,
): string | null {
  const d = norm(description).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const type = isIncome ? "income" : "expense";
  const key = d.split(" ").slice(0, 2).join(" ");
  if (key.length >= 3) {
    const counts = new Map<string, number>();
    for (const h of history) {
      if (!h.category_id || h.type !== type) continue;
      const hd = norm(h.description).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
      if (hd.startsWith(key)) counts.set(h.category_id, (counts.get(h.category_id) ?? 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) return best[0];
  }
  for (const [re, cat] of KEYWORDS) {
    if (!re.test(` ${d} `)) continue;
    const c = categories.find((x) => x.kind === type && cat.test(norm(x.name)));
    if (c) return c.id;
  }
  return null;
}
