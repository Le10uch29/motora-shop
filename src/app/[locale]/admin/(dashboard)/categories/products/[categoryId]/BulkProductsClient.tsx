"use client";

import { useState, useTransition } from "react";
import { useConfirm } from "@/context/ConfirmContext";
import { productImageUrl } from "@/lib/productImageUrl";
import type { Dictionary } from "@/i18n/dictionary";
import type { Locale } from "@/i18n/locales";
import {
  addProductsToCategoryAction,
  removeProductsFromCategoryAction,
  selectFoundProductsAction,
} from "../../bulkActions";
import type { BulkFilters } from "../../bulkFilters";
import type { CategoryProductRow } from "../../data";

type Row = CategoryProductRow & { brandName: string; categoryLabels: string[]; isHere: boolean };

type Props = {
  locale: Locale;
  dict: Dictionary["admin"];
  categoryId: string;
  filters: BulkFilters;
  /** Сколько товаров нашёл поиск, по всем страницам. */
  total: number;
  rows: Row[];
};

const secondaryButton =
  "rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:border-orange-500 hover:text-orange-600 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300";

/** Список с галочками: выбрать всё найденное, текущую страницу или по одному,
 * затем добавить в категорию либо снять с неё. */
export default function BulkProductsClient({ locale, dict, categoryId, filters, total, rows }: Props) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();
  const confirm = useConfirm();

  const isAdding = filters.mode === "add";
  const canSelect = (row: Row) => !isAdding || !row.isHere;
  const pageIds = rows.filter(canSelect).map((row) => row.id);
  const isPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  function setMany(ids: string[], isOn: boolean) {
    setNotice(null);
    setSelected((prev) => (isOn ? new Set([...prev, ...ids]) : new Set([...prev].filter((id) => !ids.includes(id)))));
  }

  function selectAllFound() {
    setNotice(null);
    startTransition(async () => {
      const result = await selectFoundProductsAction(locale, categoryId, filters);
      if (result.error) return setNotice({ text: result.error, isError: true });
      setSelected(new Set(result.ids));
      if (result.ids.length === 0) setNotice({ text: dict.bulkNothingToSelect, isError: false });
    });
  }

  async function submit() {
    const count = String(selected.size);
    if (!isAdding) {
      const isConfirmed = await confirm({
        message: dict.bulkConfirmRemove.replace("{count}", count),
        details: dict.bulkConfirmRemoveDetails,
        confirmLabel: dict.bulkModeRemove,
        irreversible: false,
      });
      if (!isConfirmed) return;
    }
    setNotice(null);
    startTransition(async () => {
      const run = isAdding ? addProductsToCategoryAction : removeProductsFromCategoryAction;
      const result = await run(locale, categoryId, [...selected]);
      if (result.error) return setNotice({ text: result.error, isError: true });
      setSelected(new Set());
      const done = isAdding ? dict.bulkDoneAdd : dict.bulkDoneRemove;
      setNotice({ text: done.replace("{count}", String(result.count)), isError: false });
    });
  }

  return (
    <div className="flex flex-col gap-4" aria-busy={isPending}>
      <div className="z-10 flex sm:sticky sm:top-2 flex-wrap items-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <button type="button" disabled={isPending || total === 0} onClick={selectAllFound} className={secondaryButton}>
          {dict.bulkSelectAllFound} ({total})
        </button>
        <button
          type="button"
          disabled={isPending || pageIds.length === 0 || isPageSelected}
          onClick={() => setMany(pageIds, true)}
          className={secondaryButton}
        >
          {dict.bulkSelectPage} ({pageIds.length})
        </button>
        <button
          type="button"
          disabled={isPending || selected.size === 0}
          onClick={() => setMany([...selected], false)}
          className={secondaryButton}
        >
          {dict.bulkClearSelection}
        </button>
        <span className="ml-auto text-sm text-zinc-600 dark:text-zinc-300" aria-live="polite">
          {dict.bulkSelected} <b>{selected.size}</b>
        </span>
        <button
          type="button"
          disabled={isPending || selected.size === 0}
          onClick={submit}
          className={`rounded-full px-5 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
            isAdding ? "bg-orange-600 hover:bg-orange-500" : "bg-red-600 hover:bg-red-500"
          }`}
        >
          {isPending ? dict.bulkWorking : isAdding ? dict.bulkModeAdd : dict.bulkModeRemove}
        </button>
      </div>

      {notice && (
        <p role="status" className={`text-sm ${notice.isError ? "text-red-600" : "text-emerald-700 dark:text-emerald-500"}`}>
          {notice.text}
        </p>
      )}

      {rows.length === 0 ? (
        <p className="py-16 text-center text-zinc-500">{dict.noResults}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500 dark:bg-zinc-900">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={isPageSelected}
                    disabled={isPending || pageIds.length === 0}
                    onChange={() => setMany(pageIds, !isPageSelected)}
                    aria-label={dict.bulkSelectPage}
                    className="h-4 w-4 rounded border-zinc-300"
                  />
                </th>
                <th className="px-4 py-3 font-medium">{dict.productsColPhoto}</th>
                <th className="px-4 py-3 font-medium">{dict.productProductCodeLabel}</th>
                <th className="px-4 py-3 font-medium">{dict.productOriginCodeLabel}</th>
                <th className="px-4 py-3 font-medium">{dict.bulkProductNameColumn}</th>
                <th className="px-4 py-3 font-medium">{dict.productBrandLabel}</th>
                <th className="px-4 py-3 font-medium">{dict.productStockLabel}</th>
                <th className="px-4 py-3 font-medium">{dict.productCategoryLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {rows.map((row) => (
                <ProductRow
                  key={row.id}
                  dict={dict}
                  row={row}
                  isSelectable={canSelect(row)}
                  isSelected={selected.has(row.id)}
                  isDisabled={isPending}
                  onToggle={() => setMany([row.id], !selected.has(row.id))}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ProductRow({
  dict,
  row,
  isSelectable,
  isSelected,
  isDisabled,
  onToggle,
}: {
  dict: Dictionary["admin"];
  row: Row;
  isSelectable: boolean;
  isSelected: boolean;
  isDisabled: boolean;
  onToggle: () => void;
}) {
  const isClickable = isSelectable && !isDisabled;
  return (
    // Отметить можно щелчком по любой части строки, а не только по галочке.
    <tr
      onClick={isClickable ? onToggle : undefined}
      className={`transition-colors ${isClickable ? "cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900" : ""} ${
        isSelected ? "bg-orange-50 dark:bg-orange-950/30" : ""
      } ${isSelectable ? "" : "opacity-60"}`}
    >
      <td className="px-4 py-3">
        <input
          type="checkbox"
          checked={isSelected}
          disabled={!isClickable}
          onClick={(event) => event.stopPropagation()}
          onChange={onToggle}
          aria-label={`${dict.selectProductAriaLabel}: ${row.productCode || row.displayName}`}
          className="h-4 w-4 rounded border-zinc-300"
        />
      </td>
      <td className="px-4 py-3">
        {row.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={productImageUrl(row.image, "thumb")}
            alt=""
            className="h-10 w-10 rounded-lg object-fill"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="h-10 w-10 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
        )}
      </td>
      <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-50">{row.productCode || "—"}</td>
      <td className="px-4 py-3 text-zinc-500">{row.originCode || "—"}</td>
      <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300">{row.displayName}</td>
      <td className="px-4 py-3 text-zinc-500">{row.brandName || "—"}</td>
      <td className={`px-4 py-3 ${row.stock > 0 ? "text-zinc-700 dark:text-zinc-300" : "text-amber-600"}`}>
        {row.stock}
      </td>
      <td className="px-4 py-3 text-xs text-zinc-500">
        {row.categoryLabels.join(", ") || dict.categoryNoneOption}
        {!isSelectable && (
          <span className="ml-2 whitespace-nowrap rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
            {dict.addExistingProductAlreadyHere}
          </span>
        )}
      </td>
    </tr>
  );
}
