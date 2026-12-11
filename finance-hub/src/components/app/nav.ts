import { ArrowLeftRight, BarChart3, HeartHandshake, Landmark, LayoutDashboard, Repeat, Settings, Target, CreditCard, CalendarDays, Flag, Tv, Upload, FlaskConical, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const NAV: NavItem[] = [
  { href: "/inicio", label: "Início", icon: LayoutDashboard },
  { href: "/transacoes", label: "Transações", icon: ArrowLeftRight },
  { href: "/planejamento", label: "Planejamento", icon: Target },
  { href: "/calendario", label: "Calendário", icon: CalendarDays },
  { href: "/recorrentes", label: "Fixas e recorrentes", icon: Repeat },
  { href: "/assinaturas", label: "Assinaturas", icon: Tv },
  { href: "/contas", label: "Contas", icon: Landmark },
  { href: "/cartoes", label: "Cartões", icon: CreditCard },
  { href: "/metas", label: "Metas e reservas", icon: Flag },
  { href: "/casal", label: "Finanças do Casal", icon: HeartHandshake },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

/** Módulos das próximas fases — exibidos como "em breve", sem links falsos. */
export const UPCOMING: Array<{ label: string; icon: LucideIcon; phase: string }> = [
  { label: "Simulador de cenários", icon: FlaskConical, phase: "Fase 4" },
  { label: "Importar extratos", icon: Upload, phase: "Fase 4" },
];

export const MOBILE_NAV = ["/inicio", "/transacoes", "/planejamento", "/relatorios"];
