import { describe, expect, it, vi } from "vitest";

// products.ts тянет серверный клиент Supabase; для чистых функций поиска он не нужен.
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/stockReservation", () => ({ withAvailableStock: vi.fn() }));

import { filterProducts, searchClauseForWord, type Product } from "./products";

const gasket: Product = {
  id: "p1",
  slug: "valve-cover-gasket",
  name: { ru: "Прокладка крышки клапанов", ka: "სარქველის სახურავის შუასადები", az: "Klapan qapağı araqatı" },
  description: { ru: "", ka: "", az: "" },
  make: "kamaz",
  model: "5320",
  fitments: [{ make: "kamaz", model: "5320", yearFrom: 2000, yearTo: 2010 }],
  brand: "erling",
  yearFrom: 2000,
  yearTo: 2010,
  price: 10,
  specs: [],
  stock: 5,
  isPopular: false,
};

describe("search works in every language whatever the site language is", () => {
  // filterProducts больше не знает языка сайта — в этом и смысл: результат
  // один и тот же на любой языковой версии.
  it("finds a product by its Russian name", () => {
    expect(filterProducts([gasket], { query: "прокладка" })).toHaveLength(1);
  });

  it("finds a product by its Georgian name", () => {
    expect(filterProducts([gasket], { query: "შუასადები" })).toHaveLength(1);
  });

  it("finds a make by its label in any language", () => {
    // «КАМАЗ» — русская подпись марки; азербайджанская — «KamAZ».
    expect(filterProducts([gasket], { query: "камаз" })).toHaveLength(1);
    expect(filterProducts([gasket], { query: "kamaz" })).toHaveLength(1);
  });

  it("still finds nothing for a word that is in no language", () => {
    expect(filterProducts([gasket], { query: "тормоз" })).toHaveLength(0);
  });

  it("asks the catalog database about the name and description in every language", () => {
    const clause = searchClauseForWord("прокладка") ?? "";
    for (const locale of ["ru", "ka", "az"]) {
      expect(clause).toContain(`name->>${locale}.ilike.%прокладка%`);
      expect(clause).toContain(`description->>${locale}.ilike.%прокладка%`);
    }
  });

  it("resolves a make label from another language to its id for the database", () => {
    expect(searchClauseForWord("КАМАЗ")).toContain("make.ilike.%kamaz%");
  });
});
