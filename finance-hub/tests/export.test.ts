import { describe, expect, it } from "vitest";
import { centsToPlain, toCsv } from "@/lib/export/tabular";

describe("exportação CSV", () => {
  it("usa ; e vírgula decimal, escapa aspas e neutraliza fórmulas", () => {
    const csv = toCsv(["a", "b"], [["x;y", centsToPlain(-18590)], ['=HYPERLINK("x")', "ok"]]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"x;y";-185,90');
    expect(csv).toContain(`"'=HYPERLINK(""x"")";ok`);
  });
});
