import { describe, expect, it } from "vitest";
import { allocateByWeights, formatBRL, parseMoney, percent } from "@/lib/finance/money";

describe("parseMoney", () => {
  it.each([
    ["185,90", 18590],
    ["R$ 1.234,56", 123456],
    ["1234.56", 123456],
    ["1.234", 123400],
    ["1.234.567,8", 123456780],
    ["10", 1000],
    ["10,5", 1050],
    ["-10,00", -1000],
    ["(5,00)", -500],
    ["0,01", 1],
  ])("%s => %i centavos", (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(["", "abc", "1,234,5", "1,234", "10,555", "R$"])("rejeita %s", (input) => {
    expect(parseMoney(input)).toBeNull();
  });

  it("evita erro de ponto flutuante (0,1 + 0,2)", () => {
    expect(parseMoney("0,10")! + parseMoney("0,20")!).toBe(30);
  });
});

describe("formatBRL", () => {
  it("formata em reais", () => {
    expect(formatBRL(544900)).toBe("R$ 5.449,00");
    expect(formatBRL(49975)).toBe("R$ 499,75");
    expect(formatBRL(-11925)).toBe("-R$ 119,25");
  });
});

describe("allocateByWeights", () => {
  it("nunca perde centavos", () => {
    const parts = allocateByWeights(1000, [1, 1, 1]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1000);
    expect(parts).toEqual([334, 333, 333]);
  });
  it("aceita total negativo", () => {
    expect(allocateByWeights(-101, [1, 1])).toEqual([-51, -50]);
  });
  it("pesos zerados dividem igualmente", () => {
    expect(allocateByWeights(100, [0, 0])).toEqual([50, 50]);
  });
  it("percentual seguro", () => {
    expect(percent(50, 0)).toBe(0);
    expect(percent(1, 3)).toBe(33.3);
  });
});
