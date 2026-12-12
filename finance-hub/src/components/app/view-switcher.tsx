"use client";
import { useOptimistic, useTransition } from "react";
import { setView } from "@/lib/actions/space";
import { Segmented } from "@/components/ui/segmented";
import type { ViewMode } from "@/lib/data/context";

export function ViewSwitcher({ view, className }: { view: ViewMode; className?: string }) {
  const [optimistic, setOptimistic] = useOptimistic(view);
  const [, start] = useTransition();
  return (
    <Segmented
      className={className}
      size="sm"
      value={optimistic}
      onChange={(v) =>
        start(async () => {
          setOptimistic(v);
          await setView(v);
        })
      }
      options={[
        { value: "me", label: "Individual" },
        { value: "shared", label: "Casal" },
        { value: "all", label: "Consolidada" },
      ]}
    />
  );
}
