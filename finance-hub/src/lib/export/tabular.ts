/** Gera CSV no padrão brasileiro (separador ";", vírgula decimal, BOM para o Excel reconhecer UTF-8). */
export function toCsv(headers: string[], rows: Array<Array<string | number | null>>): string {
  const esc = (v: string | number | null) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "number" ? String(v) : v;
    // Neutraliza injeção de fórmula em planilhas
    const safe = typeof v !== "number" && /^[=+\-@\t\r]/.test(s) && !/^-?[\d.,]+$/.test(s) ? `'${s}` : s;
    return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "﻿" + [headers, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
}

/** Centavos -> "1234,56" (sem separador de milhar, para importar em planilhas). */
export function centsToPlain(c: number): string {
  const sign = c < 0 ? "-" : "";
  const a = Math.abs(c);
  return `${sign}${Math.floor(a / 100)},${String(a % 100).padStart(2, "0")}`;
}
