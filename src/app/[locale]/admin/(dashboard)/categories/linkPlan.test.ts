import { describe, expect, test } from "vitest";
import {
  cleanIds,
  linksToPromote,
  productsToLink,
  splitByOtherCategories,
  type ProductLink,
} from "./linkPlan";

const link = (product_id: string, category_id: string, is_primary = false): ProductLink => ({
  id: `${product_id}-${category_id}`,
  product_id,
  category_id,
  is_primary,
});

describe("cleanIds", () => {
  const id = "ab0f6919-175c-4d73-921f-e5acfe8c538c";
  test("оставляет только uuid и убирает повторы", () => {
    expect(cleanIds([id, id, "1); drop", 5, null])).toEqual([id]);
  });
  test("не массив — пустой список", () => {
    expect(cleanIds("x")).toEqual([]);
  });
});

test("productsToLink пропускает товары, которые уже в категории", () => {
  expect(productsToLink([link("a", "c1"), link("b", "c2")], ["a", "b", "c"], "c1")).toEqual(["b", "c"]);
});

describe("linksToPromote", () => {
  test("не трогает товар, у которого основная уже есть", () => {
    expect(linksToPromote([link("a", "c1", true), link("a", "c2")], "c2")).toEqual([]);
  });
  test("предпочитает категорию, куда товар только что положили", () => {
    expect(linksToPromote([link("a", "c1"), link("a", "c2")], "c2")).toEqual(["a-c2"]);
  });
  test("без предпочтения берёт первую связь, по одной на товар", () => {
    expect(linksToPromote([link("a", "c1"), link("a", "c2"), link("b", "c2")])).toEqual(["a-c1", "b-c2"]);
  });
});

test("splitByOtherCategories сохраняет товары, лежащие ещё где-то", () => {
  const links = [link("a", "root"), link("a", "child"), link("b", "child"), link("b", "other")];
  expect(splitByOtherCategories(links, ["root", "child"])).toEqual({ doomed: ["a"], kept: ["b"] });
});
