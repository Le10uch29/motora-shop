import { describe, expect, it } from "vitest";
import { normalizePrice, priceOverridesOf } from "./priceOverrides";

describe("normalizePrice", () => {
  it("keeps a sane price, rounded to cents", () => {
    expect(normalizePrice(12.5)).toBe(12.5);
    expect(normalizePrice(9.999)).toBe(10);
    expect(normalizePrice(0)).toBe(0);
  });

  it("treats anything else as 'price not changed'", () => {
    expect(normalizePrice(null)).toBeNull();
    expect(normalizePrice(undefined)).toBeNull();
    expect(normalizePrice("12")).toBeNull();
    expect(normalizePrice(-1)).toBeNull();
    expect(normalizePrice(Number.NaN)).toBeNull();
    expect(normalizePrice(5_000_000)).toBeNull();
  });
});

describe("priceOverridesOf", () => {
  it("collects only the items with their own price", () => {
    const overrides = priceOverridesOf([
      { productId: "a", price: 7 },
      { productId: "b", price: null },
      { productId: "c" },
      { productId: "d", price: -3 },
    ]);
    expect([...overrides]).toEqual([["a", 7]]);
  });
});
