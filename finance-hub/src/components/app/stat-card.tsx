import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/tooltip";
import { formatBRL } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  cents,
  value,
  hint,
  explain,
  icon: Icon,
  tone = "none",
  emphasis = false,
  children,
}: {
  label: string;
  cents?: number;
  value?: string;
  hint?: React.ReactNode;
  explain?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "none" | "positive" | "negative" | "warning";
  emphasis?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Card className={cn("flex flex-col gap-2 p-4 animate-in", emphasis && "border-primary/30 bg-gradient-to-br from-accent/60 to-card")}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {Icon ? <Icon className="size-3.5" /> : null}
          <span>{label}</span>
        </div>
        {explain ? <InfoTip>{explain}</InfoTip> : null}
      </div>
      <div
        className={cn(
          "tabular text-xl font-semibold tracking-tight sm:text-2xl",
          tone === "positive" && "text-positive",
          tone === "negative" && "text-negative",
          tone === "warning" && "text-warning",
        )}
      >
        {value ?? formatBRL(cents ?? 0)}
      </div>
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
      {children}
    </Card>
  );
}
