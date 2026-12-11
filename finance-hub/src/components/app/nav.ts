import { ArrowLeftRight, BarChart3, HeartHandshake, Landmark, LayoutDashboard, Repeat, Settings, Target, CreditCard, CalendarDays, Flag, Tv, Upload, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: NavItem[] = [
  { href: "/inicio", label: "Início", icon: LayoutDashboard },
  { href: "/transacoes", label: "Transações", icon: ArrowLeftRight },
  { href: "/planejamento", label: "Planejamento", icon: Target },
  { href: "/recorrentes", label: "Fixas e recorrentes", icon: Repeat },
  { href: "/contas", label: "Contas", icon: Landmark },
  { href: "/casal", label: "Finanças do Casal", icon: HeartHandshake },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

/** Módulos das próximas fases — exibidos como "em breve", sem links falsos. */
export const UPCOMING: Array<{ label: string; icon: LucideIcon; phase: string }> = [
  { label: "Cartões de crédito", icon: CreditCard, phase: "Fase 3" },
  { label: "Assinaturas", icon: Tv, phase: "Fase 3" },
  { label: "Metas e reservas", icon: Flag, phase: "Fase 3" },
  { label: "Calendário", icon: CalendarDays, phase: "Fase 3" },
  { label: "Importar extratos", icon: Upload, phase: "Fase 4" },
];

export const MOBILE_NAV = ["/inicio", "/transacoes", "/planejamento", "/relatorios"];
