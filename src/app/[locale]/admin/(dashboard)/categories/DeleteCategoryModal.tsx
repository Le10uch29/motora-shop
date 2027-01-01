"use client";
import { useEscapeKey } from "@/hooks/useEscapeKey";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useConfirm } from "@/context/ConfirmContext";
import { deleteCategoryAction, type DeleteCategoryMode } from "./actions";
import { previewCategoryProductsAction } from "./bulkActions";
import type { Category } from "@/lib/categories";
import type { Dictionary } from "@/i18n/dictionary";
import type { Locale } from "@/i18n/locales";

/**
 * Deleting a category always asks what happens to its products first. By
 * default they only lose the category and stay in the shop under "Все товары";
 * they can be moved to another category instead. Deleting them together with
 * the category is a separate, red choice: it shows exactly how many products
 * will go and asks once more before doing anything.
 */
export default function DeleteCategoryModal({
  locale,
  dict,
  category,
  productCount,
  subcategoryCount,
  /** Every category that could take the products — the one being deleted and
   * its own subcategories are filtered out by the caller. */
  moveTargets,
  onClose,
}: {
  locale: Locale;
  dict: Dictionary["admin"];
  category: Category;
  productCount: number;
  subcategoryCount: number;
  moveTargets: { id: string; label: string }[];
  onClose: () => void;
}) {
  const [mode, setMode] = useState<DeleteCategoryMode>("uncategorize");
  const [targetId, setTargetId] = useState(moveTargets[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const confirm = useConfirm();
  /** Сколько товаров исчезнет вместе с категорией — null, пока не посчитано. */
  const [preview, setPreview] = useState<{ doomed: number; kept: number } | null>(null);

  function loadPreview() {
    setPreview(null);
    startTransition(async () => {
      const { doomed, kept, error: failure } = await previewCategoryProductsAction(locale, category.id);
      if (failure) setError(failure);
      else setPreview({ doomed, kept });
    });
  }

  function chooseWithProducts() {
    setMode("delete_products");
    setError(null);
    loadPreview();
  }

  async function handleDelete() {
    if (mode === "delete_products") {
      if (!preview) return;
      const isConfirmed = await confirm({
        message: dict.confirmDeleteCategoryWithProducts.replace("{name}", category.name[locale] || category.name.ru),
        details: dict.confirmDeleteCategoryWithProductsDetails.replace("{count}", String(preview.doomed)),
        confirmLabel: dict.deleteCategoryWithProductsButton,
        tone: "danger",
      });
      if (!isConfirmed) return;
    }
    setError(null);
    startTransition(async () => {
      const result = await deleteCategoryAction(locale, category.id, category.name.ru, mode, {
        targetCategoryId: mode === "move" ? targetId : undefined,
        expectedDoomed: preview?.doomed,
      });
      if (!result.error) return onClose();
      if (result.error !== "products_changed") return setError(result.error);
      // Пока окно было открыто, товаров стало больше или меньше: показываем
      // новое число и ждём нового решения.
      setError(dict.deleteCategoryProductsChanged);
      loadPreview();
    });
  }

  const radioClass = "mt-0.5 h-4 w-4 shrink-0 border-zinc-300";

  useEscapeKey(onClose);

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 px-3 py-6 sm:px-4 sm:py-16">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative flex w-full max-w-lg flex-col gap-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-50">{dict.deleteCategoryTitle}</h2>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{category.name.ru}</p>

        {subcategoryCount > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:bg-amber-950/40 dark:text-amber-500">
            {dict.deleteCategorySubcategoriesWarning} ({subcategoryCount})
          </p>
        )}

        {productCount > 0 ? (
          <>
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
              {dict.categoryProductsLabel} {productCount}. {dict.deleteCategoryProductsQuestion}
            </p>
            <div className="flex flex-col gap-3">
              <label className="flex items-start gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                <input
                  type="radio"
                  name="delete-mode"
                  checked={mode === "uncategorize"}
                  onChange={() => setMode("uncategorize")}
                  className={radioClass}
                />
                {dict.deleteCategoryLeaveUncategorized}
              </label>
              <label className="flex items-start gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                <input
                  type="radio"
                  name="delete-mode"
                  checked={mode === "move"}
                  onChange={() => setMode("move")}
                  disabled={moveTargets.length === 0}
                  className={radioClass}
                />
                {dict.deleteCategoryMoveToLabel}
              </label>
              {mode === "move" && (
                <select
                  value={targetId}
                  onChange={(event) => setTargetId(event.target.value)}
                  className="ml-6 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                >
                  {moveTargets.map((target) => (
                    <option key={target.id} value={target.id}>
                      {target.label}
                    </option>
                  ))}
                </select>
              )}
              <label className="flex items-start gap-2 text-sm font-medium text-red-600">
                <input
                  type="radio"
                  name="delete-mode"
                  checked={mode === "delete_products"}
                  onChange={chooseWithProducts}
                  className={radioClass}
                />
                {dict.deleteCategoryWithProducts}
              </label>
              {mode === "delete_products" && (
                <p className="ml-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">
                  {preview ? (
                    <>
                      {dict.deleteCategoryDoomed} <b>{preview.doomed}</b>
                      {preview.kept > 0 && (
                        <>
                          <br />
                          {dict.deleteCategoryKept} {preview.kept}
                        </>
                      )}
                    </>
                  ) : (
                    dict.bulkWorking
                  )}
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-zinc-500">{dict.confirmDeleteCategory}</p>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-zinc-700 dark:text-zinc-300"
          >
            {dict.cancel}
          </button>
          <button
            type="button"
            disabled={pending || (mode === "move" && !targetId) || (mode === "delete_products" && !preview)}
            onClick={handleDelete}
            className="flex-1 rounded-full bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-60"
          >
            {mode === "delete_products" ? dict.deleteCategoryWithProductsButton : dict.deleteCategoryConfirmButton}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
