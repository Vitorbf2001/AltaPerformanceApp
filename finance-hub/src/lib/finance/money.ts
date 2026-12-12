/**
 * Dinheiro é sempre representado em CENTAVOS INTEIROS (number seguro até 2^53).
 * Nunca use float para somar valores monetários.
 */
export type Cents = number;

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function assertCents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new Error(`Valor monetário inválido: ${value}`);
  return value;
}

/** Formata centavos como "R$ 1.234,56". */
export function formatBRL(cents: Cents): string {
  // Divisão apenas para exibição; o Intl arredonda para 2 casas.
  return brl.format(cents / 100).replace(/ /g, " ");
}

/** Formata sem o símbolo: "1.234,56". */
export function formatAmount(cents: Cents): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const int = Math.floor(abs / 100).toLocaleString("pt-BR");
  return `${sign}${int},${String(abs % 100).padStart(2, "0")}`;
}

/**
 * Converte texto digitado em centavos, aceitando formatos brasileiros e internacionais:
 * "185,90", "R$ 1.234,56", "1234.56", "1.234", "-10", "10,5".
 * Retorna null quando não for um valor válido.
 */
export function parseMoney(input: string | number | null | undefined): Cents | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }
  let s = input.trim().replace(/\s|R\$/gi, "");
  if (!s) return null;
  let negative = false;
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let intPart: string;
  let decPart = "";
  if (lastComma >= 0 && lastComma > lastDot) {
    // vírgula é o separador decimal (padrão BR)
    intPart = s.slice(0, lastComma).replace(/\./g, "");
    decPart = s.slice(lastComma + 1);
  } else if (lastDot >= 0) {
    const after = s.slice(lastDot + 1);
    const dotCount = (s.match(/\./g) ?? []).length;
    if (lastComma < 0 && (dotCount > 1 || after.length === 3)) {
      // "1.234" ou "1.234.567" => separador de milhar
      intPart = s.replace(/\./g, "");
    } else {
      intPart = s.slice(0, lastDot).replace(/[.,]/g, "");
      decPart = after;
    }
  } else {
    intPart = s;
  }
  if (intPart.includes(",") || decPart.includes(",") || decPart.includes(".")) return null;
  if (decPart.length > 2) return null;
  if (intPart === "" && decPart === "") return null;
  const cents = Number(intPart || "0") * 100 + Number(decPart.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

export function sumCents(values: Iterable<Cents>): Cents {
  let total = 0;
  for (const v of values) total += v;
  return assertCents(total);
}

/**
 * Divide um total em partes proporcionais aos pesos, sem perder nenhum centavo
 * (método do maior resto). A soma das partes é SEMPRE igual ao total.
 */
export function allocateByWeights(total: Cents, weights: number[]): Cents[] {
  if (weights.length === 0) return [];
  if (weights.some((w) => w < 0 || !Number.isFinite(w))) throw new Error("Pesos inválidos");
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) {
    return allocateByWeights(total, weights.map(() => 1));
  }
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => (abs * w) / weightSum);
  const floors = raw.map((r) => Math.floor(r));
  let remainder = abs - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) {
    floors[order[k]!.i]! += 1;
  }
  return floors.map((v) => v * sign);
}

/** Percentual com 1 casa, seguro para divisão por zero. */
export function percent(part: Cents, whole: Cents): number {
  if (whole === 0) return 0;
  return Math.round((part / whole) * 1000) / 10;
}
