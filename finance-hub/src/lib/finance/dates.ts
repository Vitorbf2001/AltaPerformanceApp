import { TZDate } from "@date-fns/tz";
import { addMonths, format, parseISO, getDaysInMonth, differenceInCalendarDays } from "date-fns";
import { ptBR } from "date-fns/locale";

/** Fuso oficial do aplicativo. Datas financeiras são "datas de calendário" (sem hora). */
export const APP_TIMEZONE = "America/Bahia";

/** Data ISO (yyyy-MM-dd). */
export type ISODate = string;
/** Mês no formato yyyy-MM. */
export type MonthKey = string;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

export function isISODate(v: unknown): v is ISODate {
  if (typeof v !== "string" || !ISO_RE.test(v)) return false;
  const d = parseISO(v);
  return !Number.isNaN(d.getTime()) && format(d, "yyyy-MM-dd") === v;
}

export function isMonthKey(v: unknown): v is MonthKey {
  return typeof v === "string" && MONTH_RE.test(v) && Number(v.slice(5)) >= 1 && Number(v.slice(5)) <= 12;
}

/** "Hoje" no fuso America/Bahia, independente do fuso do servidor/navegador. */
export function todayISO(now: Date = new Date()): ISODate {
  return format(new TZDate(now, APP_TIMEZONE), "yyyy-MM-dd");
}

export function monthOf(date: ISODate): MonthKey {
  return date.slice(0, 7);
}

export function currentMonth(now: Date = new Date()): MonthKey {
  return monthOf(todayISO(now));
}

export function monthStart(month: MonthKey): ISODate {
  return `${month}-01`;
}

export function monthEnd(month: MonthKey): ISODate {
  const d = parseISO(`${month}-01`);
  return `${month}-${String(getDaysInMonth(d)).padStart(2, "0")}`;
}

export function addMonthsToMonth(month: MonthKey, n: number): MonthKey {
  return format(addMonths(parseISO(`${month}-01`), n), "yyyy-MM");
}

/** Soma meses a uma data, ajustando o dia ao último dia do mês quando necessário (31/01 + 1 => 28/02). */
export function addMonthsISO(date: ISODate, n: number): ISODate {
  return format(addMonths(parseISO(date), n), "yyyy-MM-dd");
}

export function addDaysISO(date: ISODate, n: number): ISODate {
  const d = parseISO(date);
  d.setDate(d.getDate() + n);
  return format(d, "yyyy-MM-dd");
}

/** Data com dia fixo dentro de um mês, limitada ao último dia (dia 31 em fevereiro => 28/29). */
export function dateInMonth(month: MonthKey, day: number): ISODate {
  const max = getDaysInMonth(parseISO(`${month}-01`));
  return `${month}-${String(Math.min(Math.max(day, 1), max)).padStart(2, "0")}`;
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return differenceInCalendarDays(parseISO(to), parseISO(from));
}

export function monthsRange(from: MonthKey, to: MonthKey): MonthKey[] {
  const out: MonthKey[] = [];
  for (let m = from; m <= to; m = addMonthsToMonth(m, 1)) out.push(m);
  return out;
}

export function formatDateBR(date: ISODate | null | undefined): string {
  if (!date) return "—";
  return format(parseISO(date), "dd/MM/yyyy");
}

export function formatDateShort(date: ISODate): string {
  return format(parseISO(date), "dd MMM", { locale: ptBR });
}

export function formatMonthLabel(month: MonthKey, style: "long" | "short" = "long"): string {
  const d = parseISO(`${month}-01`);
  const label = format(d, style === "long" ? "MMMM 'de' yyyy" : "MMM/yy", { locale: ptBR });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Fração do mês já decorrida (para indicar "mês incompleto"). */
export function monthProgress(month: MonthKey, today: ISODate): number {
  const cm = monthOf(today);
  if (month < cm) return 1;
  if (month > cm) return 0;
  const total = getDaysInMonth(parseISO(`${month}-01`));
  return Number(today.slice(8)) / total;
}
