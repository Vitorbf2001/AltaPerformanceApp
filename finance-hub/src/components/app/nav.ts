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
  { href: "/previsao", label: "Previsão e simulador", icon: FlaskConical },
  { href: "/importar", label: "Importar extrato", icon: Upload },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

export const MOBILE_NAV = ["/inicio", "/transacoes", "/planejamento", "/relatorios"];
