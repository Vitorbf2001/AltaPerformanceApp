"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { addMonthsToMonth, currentMonth, formatMonthLabel } from "@/lib/finance/dates";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function MonthPicker({ month }: { month: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const go = (m: string) => {
    const params = new URLSearchParams(sp.toString());
    if (m === currentMonth()) params.delete("mes");
    else params.set("mes", m);
    start(() => router.push(`${pathname}${params.size ? `?${params}` : ""}`, { scroll: false }));
  };
  return (
    <div className={cn("inline-flex items-center rounded-lg border bg-card", pending && "opacity-70")}>
      <Button variant="ghost" size="icon" onClick={() => go(addMonthsToMonth(month, -1))} aria-label="Mês anterior">
        <ChevronLeft />
      </Button>
      <button type="button" onClick={() => go(currentMonth())} className="min-w-36 px-1 text-center text-sm font-medium" title="Voltar ao mês atual">
        {formatMonthLabel(month)}
      </button>
      <Button variant="ghost" size="icon" onClick={() => go(addMonthsToMonth(month, 1))} aria-label="Próximo mês">
        <ChevronRight />
      </Button>
    </div>
  );
}
