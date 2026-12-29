import Link from "next/link";
import { Suspense } from "react";
import type { Locale } from "@/i18n/locales";
import type { Dictionary } from "@/i18n/dictionary";
import {
  computeCarMakes,
  computeModelsByMake,
  localizedMakes,
} from "@/lib/products";
import { getProductFilterMeta } from "@/lib/productFilterMeta";
import { getCatalogBrands } from "@/lib/brands";
import { getCurrentStaff, getCurrentCustomer } from "@/lib/auth";
import CartIndicator from "@/components/CartIndicator";
import FavoritesIndicator from "@/components/FavoritesIndicator";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import HeaderSearch from "@/components/HeaderSearch";
import MobileMenu from "@/components/MobileMenu";
import SiteLogo from "@/components/SiteLogo";
import { HolidayLogo } from "@/holiday";

export default async function Header({
  locale,
  dict,
}: {
  locale: Locale;
  dict: Dictionary;
}) {
  const navLinks = [
    { href: `/${locale}/catalog`, label: dict.header.allCatalog },
    { href: `/${locale}/promotions`, label: dict.header.promotions },
    { href: `/${locale}/about`, label: dict.header.about },
    { href: `/${locale}/brands`, label: dict.header.brands },
    { href: `/${locale}/contacts`, label: dict.header.contacts },
  ];

  // Independent fetches run in parallel — staff/customer depend on each
  // other (only check customer if not staff), but brands and the filter
  // metadata don't depend on anything here.
  const [staff, catalogBrands, productMeta] = await Promise.all([
    getCurrentStaff(),
    getCatalogBrands(),
    getProductFilterMeta(),
  ]);
  const customer = staff ? null : await getCurrentCustomer();
  const isLoggedIn = Boolean(staff) || Boolean(customer);
  const carMakes = computeCarMakes(productMeta);
  const modelsByMake = computeModelsByMake(productMeta);

  return (
    <header className="flame-header sticky top-0 z-30 border-b border-zinc-200 shadow-md shadow-black/5 backdrop-blur dark:border-zinc-800">
      <div className="relative mx-auto flex max-w-[120rem] items-center gap-3 px-4 py-4 max-sm:flex-wrap max-sm:gap-y-2 sm:gap-4 sm:px-2">
        <Link href={`/${locale}`} className="shrink-0" aria-label="ARAZ-MOTORS 2026">
          <HolidayLogo>
            <SiteLogo className="h-[3.125rem] sm:h-[3.7rem]" sizes="(min-width: 640px) 120px, 102px" />
          </HolidayLogo>
        </Link>
        {/* На телефоне поиск — второй строкой: рядом с логотипом и тремя
            иконками для него не остаётся места. */}
        <div className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full">
          <Suspense fallback={<div className="h-9 w-full rounded-full bg-zinc-100 dark:bg-zinc-800" />}>
            <HeaderSearch
              locale={locale}
              dict={dict.search}
              carMakes={localizedMakes(carMakes, locale)}
              modelsByMake={modelsByMake}
              brands={catalogBrands}
            />
          </Suspense>
        </div>
        <div className="flex shrink-0 items-center gap-3 max-sm:ml-auto">
          <div className="hidden lg:block">
            <Suspense fallback={<div className="h-8 w-[104px]" />}>
              <LanguageSwitcher locale={locale} ariaLabel={dict.header.languageSwitcherAriaLabel} />
            </Suspense>
          </div>
          <FavoritesIndicator
            locale={locale}
            ariaLabel={dict.favorites.title}
            newArrivalsLabel={dict.favorites.newArrivals}
          />
          <CartIndicator locale={locale} ariaLabel={dict.header.cartAriaLabel} />
          <MobileMenu
            locale={locale}
            navLinks={navLinks}
            menuAriaLabel={dict.header.menuAriaLabel}
            closeMenuAriaLabel={dict.header.closeMenuAriaLabel}
            loginHref={`/${locale}/login`}
            loginLabel={dict.auth.navLabel}
            isLoggedIn={isLoggedIn}
            logoutLabel={dict.auth.logoutLabel}
            accountHref={customer ? `/${locale}/account` : undefined}
            accountLabel={dict.admin.myAccountTitle}
            ordersHref={isLoggedIn ? `/${locale}/orders` : undefined}
            ordersLabel={dict.header.myOrders}
            adminPanelHref={staff ? `/${locale}/admin` : undefined}
            adminPanelLabel={dict.admin.dashboardTitle}
            themeToggleAriaLabel={dict.header.themeToggleAriaLabel}
            languageSwitcherAriaLabel={dict.header.languageSwitcherAriaLabel}
          />
        </div>
      </div>
    </header>
  );
}
