"use client";
import * as React from "react";
import { Popover } from "radix-ui";
import { Info } from "lucide-react";

/** Explicação "de onde vem este número" — funciona com toque (popover), não só hover. */
export function InfoTip({ children, label = "Como é calculado" }: { children: React.ReactNode; label?: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger className="rounded-full p-0.5 text-muted-foreground/70 hover:text-foreground" aria-label={label}>
        <Info className="size-3.5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content sideOffset={6} className="z-50 max-w-72 rounded-lg border bg-card p-3 text-xs leading-relaxed shadow-lg data-[state=open]:animate-in">
          {children}
          <Popover.Arrow className="fill-card" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
