import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/locales";
import { getDictionary } from "@/i18n/getDictionary";
import { requireAdmin } from "@/lib/auth";
import AdminSearchBox from "@/components/admin/AdminSearchBox";
import Pagination from "@/components/admin/Pagination";
import { getBrandOptions } from "../../../products/data";
import BrandFilterSelect from "../../../products/BrandFilterSelect";
import { getAdminCategoryTree } from "../../data";
import { getBulkProducts } from "../../bulkData";
import {
  BULK_PAGE_SIZE,
  bulkHref,
  bulkSearchParams,
  parseBulkFilters,
  parsePage,
  type BulkMode,
} from "../../bulkFilters";
import { categoryOptions, categoryPicker } from "../../options";
import PickCategoryButton from "../../PickCategoryButton";
import BulkProductsClient from "./BulkProductsClient";

/** Все товары с поиском — чтобы добавить их в категорию, и товары самой
 * категории — чтобы снять с неё. Категория может быть любого уровня: верхняя
 * охватывает и свои подкатегории. */
export default async function AdminCategoryBulkPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/categories/products/[categoryId]">) {
  const { locale, categoryId } = await params;
  if (!isLocale(locale)) notFound();
  await requireAdmin(locale);

  const sp = await searchParams;
  const filters = parseBulkFilters(sp);
  const [dict, tree, brands] = await Promise.all([
    getDictionary(locale),
    getAdminCategoryTree(),
    getBrandOptions(),
  ]);

  const root = tree.find((n) => n.id === categoryId || n.children.some((c) => c.id === categoryId));
  if (!root) notFound();
  const subcategory = root.children.find((c) => c.id === categoryId);
  const scopeIds = subcategory ? [subcategory.id] : [root.id, ...root.children.map((c) => c.id)];

  const { rows, total, page } = await getBulkProducts(locale, filters, scopeIds, parsePage(sp));

  const d = dict.admin;
  const options = categoryOptions(tree, locale);
  const labels = new Map(options.map((option) => [option.id, option.label]));
  const basePath = `/${locale}/admin/categories/products`;
  const pagePath = `${basePath}/${categoryId}`;
  const isAdding = filters.mode === "add";

  const modeTab = (mode: BulkMode, label: string) => (
    <Link
      href={bulkHref(pagePath, { ...filters, mode, uncategorizedOnly: false })}
      aria-current={filters.mode === mode ? "page" : undefined}
      className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
        filters.mode === mode
          ? "bg-zinc-900 text-white dark:bg-zinc-50 dark:text-zinc-900"
          : "text-zinc-600 hover:text-orange-600 dark:text-zinc-300"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <main className="flex w-full flex-1 flex-col gap-5 px-2 py-10">
      <nav className="flex flex-wrap items-center gap-3 text-sm">
        <Link href={`/${locale}/admin/categories`} className="text-orange-600 hover:underline">
          {d.categoriesTitle}
        </Link>
        <span className="text-zinc-400">/</span>
        <Link href={`/${locale}/admin/categories/${root.id}`} className="text-orange-600 hover:underline">
          {labels.get(root.id)}
        </Link>
        {subcategory && (
          <>
            <span className="text-zinc-400">/</span>
            <Link
              href={`/${locale}/admin/categories/${root.id}/${subcategory.id}`}
              className="text-orange-600 hover:underline"
            >
              {subcategory.name[locale] || subcategory.name.ru}
            </Link>
          </>
        )}
      </nav>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          {labels.get(categoryId)}
        </h1>
        <PickCategoryButton
          dict={d}
          basePath={basePath}
          tree={categoryPicker(tree, locale)}
          filters={filters}
          label={d.bulkChangeTarget}
          className="rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-orange-500 hover:text-orange-600 dark:border-zinc-700 dark:text-zinc-300"
        />
      </div>

      <div className="flex w-fit flex-wrap gap-1 rounded-full border border-zinc-200 p-1 dark:border-zinc-800">
        {modeTab("add", d.bulkModeAdd)}
        {modeTab("remove", d.bulkModeRemove)}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form className="w-full max-w-xs">
          <AdminSearchBox key={filters.query} defaultValue={filters.query} placeholder={d.bulkSearchPlaceholder} />
          {Object.entries({ ...bulkSearchParams(filters), q: undefined }).map(
            ([name, value]) => value && <input key={name} type="hidden" name={name} value={value} />
          )}
        </form>
        <BrandFilterSelect
          brands={brands}
          value={filters.brandId}
          label={d.brandFilterLabel}
          allLabel={d.brandFilterAll}
        />
        {isAdding && (
          <Link
            href={bulkHref(pagePath, { ...filters, uncategorizedOnly: !filters.uncategorizedOnly })}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              filters.uncategorizedOnly
                ? "bg-orange-600 text-white hover:bg-orange-500"
                : "border border-zinc-200 text-zinc-600 hover:border-orange-500 hover:text-orange-600 dark:border-zinc-700 dark:text-zinc-300"
            }`}
          >
            {d.uncategorizedLabel}
            {filters.uncategorizedOnly && " ✕"}
          </Link>
        )}
      </div>

      {/* Ключ без номера страницы: отмеченное сохраняется при листании и
          сбрасывается, когда меняются категория, режим или фильтры. */}
      <BulkProductsClient
        key={bulkHref(pagePath, filters)}
        locale={locale}
        dict={d}
        categoryId={categoryId}
        filters={filters}
        total={total}
        rows={rows.map(({ categoryIds, ...row }) => ({
          ...row,
          categoryLabels: categoryIds.flatMap((id) => labels.get(id) ?? []),
          isHere: categoryIds.some((id) => scopeIds.includes(id)),
        }))}
      />

      <Pagination
        basePath={pagePath}
        currentPage={page}
        total={total}
        pageSize={BULK_PAGE_SIZE}
        searchParams={bulkSearchParams(filters)}
      />
    </main>
  );
}
