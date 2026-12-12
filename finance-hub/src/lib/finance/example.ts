import type { CategoryKind, CategoryNature } from "./types";
import type { PlanSection } from "./budget";

/**
 * Planejamento de exemplo (editável). São METAS DE ORÇAMENTO, não transações pagas.
 * Renda total 5.449,00 = despesas 3.229,75 + alocações 2.219,25.
 */
export const EXAMPLE_INCOMES = [
  { name: "Vitor", amount_cents: 264900 },
  { name: "Giulia", amount_cents: 280000 },
] as const;

export interface ExampleBudgetLine {
  name: string;
  kind: CategoryKind;
  nature: CategoryNature;
  essential: boolean;
  planned_cents: number;
  section: PlanSection;
  icon: string;
  color: string;
}

export const EXAMPLE_BUDGET: ExampleBudgetLine[] = [
  { name: "Financiamento imobiliário", kind: "expense", nature: "fixed", essential: true, planned_cents: 90000, section: "expenses", icon: "home", color: "#0f766e" },
  { name: "Condomínio", kind: "expense", nature: "fixed", essential: true, planned_cents: 49975, section: "expenses", icon: "building", color: "#0e7490" },
  { name: "Mercado", kind: "expense", nature: "variable", essential: true, planned_cents: 60000, section: "expenses", icon: "shopping-cart", color: "#65a30d" },
  { name: "Carro", kind: "expense", nature: "variable", essential: true, planned_cents: 60000, section: "expenses", icon: "car", color: "#2563eb" },
  { name: "Energia elétrica", kind: "expense", nature: "variable", essential: true, planned_cents: 15000, section: "expenses", icon: "zap", color: "#ca8a04" },
  { name: "Internet", kind: "expense", nature: "fixed", essential: true, planned_cents: 12000, section: "expenses", icon: "wifi", color: "#7c3aed" },
  { name: "IPTU", kind: "expense", nature: "fixed", essential: true, planned_cents: 6000, section: "expenses", icon: "landmark", color: "#9333ea" },
  { name: "Diversos", kind: "expense", nature: "variable", essential: false, planned_cents: 30000, section: "expenses", icon: "shapes", color: "#64748b" },
  { name: "Viagem", kind: "goal", nature: "fixed", essential: false, planned_cents: 80000, section: "distribution", icon: "plane", color: "#0891b2" },
  { name: "Reserva de emergência", kind: "reserve", nature: "fixed", essential: false, planned_cents: 80000, section: "distribution", icon: "shield", color: "#16a34a" },
  { name: "Lazer", kind: "expense", nature: "variable", essential: false, planned_cents: 50000, section: "distribution", icon: "party-popper", color: "#db2777" },
  { name: "Imprevistos extras", kind: "reserve", nature: "variable", essential: false, planned_cents: 11925, section: "distribution", icon: "life-buoy", color: "#ea580c" },
];
