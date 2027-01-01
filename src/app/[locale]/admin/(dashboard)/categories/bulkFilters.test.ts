import { expect, test } from "vitest";
import { bulkHref, parseBulkFilters, parsePage } from "./bulkFilters";

const brand = "ab0f6919-175c-4d73-921f-e5acfe8c538c";

test("пустой адрес — добавление без фильтров", () => {
  expect(parseBulkFilters({})).toEqual({ mode: "add", query: "", brandId: null, uncategorizedOnly: false });
});

test("фильтры переживают путь в адрес и обратно", () => {
  const filters = parseBulkFilters({ q: " рычаг ", brand, nocat: "1" });
  const url = new URL(bulkHref("/x", filters), "http://a");
  expect(parseBulkFilters(Object.fromEntries(url.searchParams))).toEqual(filters);
  expect(filters.query).toBe("рычаг");
});

test("«без категории» не действует при снятии с категории", () => {
  expect(parseBulkFilters({ mode: "remove", nocat: "1" }).uncategorizedOnly).toBe(false);
});

test("мусор в адресе не ломает страницу", () => {
  expect(parseBulkFilters({ brand: "x,id.eq.1" }).brandId).toBeNull();
  expect([parsePage({ page: "-2" }), parsePage({ page: "abc" }), parsePage({ page: "3" })]).toEqual([1, 1, 3]);
});
