import { formatBRL } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

export function Money({ cents, className, tone = "auto", signed = false }: { cents: number; className?: string; tone?: "auto" | "none" | "positive" | "negative"; signed?: boolean }) {
  const t = tone === "auto" ? (cents < 0 ? "negative" : "none") : tone;
  return (
    <span className={cn("tabular whitespace-nowrap", t === "positive" && "text-positive", t === "negative" && "text-negative", className)}>
      {signed && cents > 0 ? "+" : ""}
      {formatBRL(cents)}
    </span>
  );
}
