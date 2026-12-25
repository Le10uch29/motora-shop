import { describe, expect, it } from "vitest";
import { canBeProductCode, matchesProductCode, type ProductCodes } from "./productCodeSearch";

const seal: ProductCodes = {
  productCode: "006.553",
  originCode: "71753861/11 12 7 807 017",
  brandInitials: "EL",
};

describe("matchesProductCode", () => {
  it.each(["006.553", " 006.553 ", "006553", "006 553", "006.5", "EL-006.553", "el006553"])(
    "finds the product by its own code typed as %j",
    (query) => {
      expect(matchesProductCode(seal, query)).toBe(true);
    }
  );

  it.each(["71753861", "11127807017", "11 12 7 807"])("finds the product by OEM code %j", (query) => {
    expect(matchesProductCode(seal, query)).toBe(true);
  });

  it("does not match a different code", () => {
    expect(matchesProductCode(seal, "006.554")).toBe(false);
  });

  it("does not join digits across the dot for a short query", () => {
    expect(matchesProductCode({ ...seal, productCode: "530.060", originCode: null }, "006")).toBe(false);
  });

  it("does not match across the border of two OEM codes", () => {
    expect(matchesProductCode(seal, "3861111")).toBe(false);
  });

  it("does not match a product without codes", () => {
    expect(
      matchesProductCode({ productCode: null, originCode: null, brandInitials: "EL" }, "006.553")
    ).toBe(false);
  });
});

describe("canBeProductCode", () => {
  it("treats a query with the number sign as an order number", () => {
    expect(canBeProductCode("№100020")).toBe(false);
  });

  it("ignores queries too short to be a code", () => {
    expect(canBeProductCode("0.6")).toBe(false);
  });
});
