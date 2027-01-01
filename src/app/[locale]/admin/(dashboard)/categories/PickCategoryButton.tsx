"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import type { Dictionary } from "@/i18n/dictionary";
import { bulkHref, type BulkFilters } from "./bulkFilters";
import type { CategoryPickerNode } from "./options";

const selectClass =
  "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50";

type Props = {
  dict: Dictionary["admin"];
  /** …/admin/categories/products — к нему добавляется id категории. */
  basePath: string;
  tree: CategoryPickerNode[];
  label: string;
  className: string;
  /** Поиск и фильтры, которые надо сохранить при смене категории. */
  filters: BulkFilters;
};

/** Кнопка и окно «куда добавлять»: категория, затем — по желанию —
 * подкатегория. Открывает страницу со всеми товарами. */
export default function PickCategoryButton({ dict, basePath, tree, label, className, filters }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)} className={className}>
        {label}
      </button>
      {isOpen && (
        <PickCategoryModal
          dict={dict}
          basePath={basePath}
          tree={tree}
          filters={filters}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
}

function PickCategoryModal({
  dict,
  basePath,
  tree,
  filters,
  onClose,
}: Pick<Props, "dict" | "basePath" | "tree" | "filters"> & { onClose: () => void }) {
  const router = useRouter();
  const [categoryId, setCategoryId] = useState("");
  const [subcategoryId, setSubcategoryId] = useState("");
  useEscapeKey(onClose);

  // «Разное» не предлагается: выбрать категорию без подкатегории — это оно и есть.
  const subcategories = (tree.find((node) => node.id === categoryId)?.children ?? []).filter(
    (child) => !child.isDefault
  );

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!categoryId) return;
    onClose();
    router.push(bulkHref(`${basePath}/${subcategoryId || categoryId}`, filters));
  }

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 px-3 py-6 sm:px-4 sm:py-16">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="pick-category-title"
        onSubmit={handleSubmit}
        className="relative flex w-full max-w-lg flex-col gap-4 rounded-2xl bg-white p-6 shadow-xl dark:bg-zinc-900"
      >
        <h2 id="pick-category-title" className="text-lg font-bold text-zinc-900 dark:text-zinc-50">
          {dict.bulkPickTitle}
        </h2>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {dict.productCategoryLabel}
          <select
            autoFocus
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value);
              setSubcategoryId("");
            }}
            className={selectClass}
          >
            <option value="">{dict.bulkPickCategory}</option>
            {tree.map((node) => (
              <option key={node.id} value={node.id}>
                {node.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          {dict.bulkPickSubcategory}
          <select
            value={subcategoryId}
            disabled={subcategories.length === 0}
            onChange={(event) => setSubcategoryId(event.target.value)}
            className={selectClass}
          >
            <option value="">{dict.bulkPickNoSubcategory}</option>
            {subcategories.map((child) => (
              <option key={child.id} value={child.id}>
                {child.label}
              </option>
            ))}
          </select>
        </label>

        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full border border-zinc-200 px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-zinc-700 dark:text-zinc-300"
          >
            {dict.cancel}
          </button>
          <button
            type="submit"
            disabled={!categoryId}
            className="flex-1 rounded-full bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-500 disabled:opacity-60"
          >
            {dict.bulkPickContinue}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
