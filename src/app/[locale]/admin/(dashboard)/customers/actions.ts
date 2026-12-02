"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthUserById } from "@/lib/supabase/authUsers";
import { requireAdmin, requireCustomerManager } from "@/lib/auth";
import { applyPriceOverrides, priceOverridesOf } from "../orders/priceOverrides";
import { logAction } from "@/lib/logs";
import { generateTempPassword } from "@/lib/password";
import { normalizePhone, normalizePhoneForAuth } from "@/lib/phone";
import { isPhoneAliasEmail, phoneAliasEmail } from "@/lib/phoneLogin";
import type { Locale } from "@/i18n/locales";
import { isLocale } from "@/i18n/locales";
import { readOrderHistory, type OrderHistory } from "@/lib/orderHistory";

const UUID = /^[0-9a-f-]{36}$/i;

/** Подпись для журнала: «вместо покупателя». Запись в журнал делается один
 * раз и хранится строкой, поэтому язык берётся тот, на котором работал
 * оформивший админ — переводить задним числом уже нечего. Константа не
 * экспортируется: модуль с "use server" может отдавать наружу только
 * асинхронные функции. */
const ORDER_FOR_CUSTOMER_LABEL: Record<Locale, string> = {
  ru: "вместо покупателя",
  az: "müştəri əvəzinə",
  ka: "მყიდველის ნაცვლად",
};

export type DeliveryMethod = "email" | "phone" | "screen";

export type CustomerActionState = {
  error: string | null;
  createdPassword: string | null;
  deliveryMethod: DeliveryMethod | null;
};

const EMPTY_STATE: CustomerActionState = {
  error: null,
  createdPassword: null,
  deliveryMethod: null,
};

function readLocale(formData: FormData): Locale {
  const raw = String(formData.get("locale") ?? "");
  if (!isLocale(raw)) throw new Error("Missing/invalid locale in form submission");
  return raw;
}

// The form collects one "Fullname" field so a customer can be registered by
// first name alone or by first + last name — split on the first space so the
// rest (DB columns, orders, logs) keeps working with separate first/last names.
function splitFullName(raw: string): { firstName: string; lastName: string } {
  const normalized = raw.trim().replace(/\s+/g, " ");
  if (!normalized) return { firstName: "", lastName: "" };
  const [firstName, ...rest] = normalized.split(" ");
  return { firstName, lastName: rest.join(" ") };
}

function readCustomerFields(formData: FormData) {
  const rawPhone = String(formData.get("phone") ?? "").trim();
  const { firstName, lastName } = splitFullName(String(formData.get("fullName") ?? ""));
  return {
    firstName,
    lastName,
    phone: rawPhone ? normalizePhone(rawPhone) : "",
    organizationName: String(formData.get("organizationName") ?? "").trim(),
    organizationIdNumber: String(formData.get("organizationIdNumber") ?? "").trim(),
    address: String(formData.get("address") ?? "").trim(),
    city: String(formData.get("city") ?? "").trim(),
  };
}

function readDeliveryMethod(formData: FormData): DeliveryMethod {
  const raw = String(formData.get("deliveryMethod") ?? "screen");
  if (raw === "email" || raw === "phone") return raw;
  return "screen";
}

function revalidateCustomerPaths(locale: Locale, id?: string) {
  revalidatePath(`/${locale}/admin/customers`);
  if (id) revalidatePath(`/${locale}/admin/customers/${id}`);
}

type FieldDiff = { before: string; after: string };

function diffTextFields(
  before: Record<string, string>,
  after: Record<string, string>
): Record<string, FieldDiff> {
  const details: Record<string, FieldDiff> = {};
  for (const key of Object.keys(after)) {
    if (before[key] !== after[key]) {
      details[key] = { before: before[key] ?? "", after: after[key] ?? "" };
    }
  }
  return details;
}

export async function createCustomerAction(
  prevState: CustomerActionState,
  formData: FormData
): Promise<CustomerActionState> {
  const locale = readLocale(formData);
  // Добавлять покупателей может и старший продавец.
  const actor = await requireCustomerManager(locale);

  const email = String(formData.get("email") ?? "").trim();
  const fields = readCustomerFields(formData);
  const deliveryMethod = readDeliveryMethod(formData);

  // Last name is optional — some customers are registered as a company or by
  // first name alone. Postal code isn't collected at all any more.
  if (
    !fields.firstName ||
    !fields.phone ||
    !fields.organizationName ||
    !fields.organizationIdNumber ||
    !fields.address ||
    !fields.city
  ) {
    return { ...EMPTY_STATE, error: "missing_fields" };
  }

  const admin = createAdminClient();
  const password = generateTempPassword();

  // Phone is always required for customers and always usable to log in;
  // email stays optional for the admin, but the account always gets one —
  // a phone-derived stand-in when none was given — because signing in by
  // phone goes through the account's email (see resolveLoginEmail).
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    password,
    phone: normalizePhoneForAuth(fields.phone),
    phone_confirm: true,
    email: email || phoneAliasEmail(fields.phone),
    email_confirm: true,
  });

  if (createError || !created.user) {
    return { ...EMPTY_STATE, error: createError?.message ?? "create_user_failed" };
  }

  const { error: profileError } = await admin.from("customers").insert({
    id: created.user.id,
    first_name: fields.firstName,
    last_name: fields.lastName,
    phone: fields.phone,
    // Личный номер (ID card) больше не собирается. Колонка в базе осталась
    // обязательной, поэтому новая запись получает пустую строку.
    id_card_number: "",
    organization_name: fields.organizationName,
    organization_id_number: fields.organizationIdNumber,
    address: fields.address,
    city: fields.city,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { ...EMPTY_STATE, error: profileError.message };
  }

  await logAction(actor, "create", "customer", `${fields.firstName} ${fields.lastName}`, {
    entityId: created.user.id,
    details: { deliveryMethod },
  });
  revalidateCustomerPaths(locale);
  return { error: null, createdPassword: password, deliveryMethod };
}

export async function updateCustomerAction(
  prevState: CustomerActionState,
  formData: FormData
): Promise<CustomerActionState> {
  const locale = readLocale(formData);
  const actor = await requireAdmin(locale);

  const id = String(formData.get("id") ?? "");
  const newPassword = String(formData.get("password") ?? "");
  const fields = readCustomerFields(formData);

  if (
    !id ||
    !fields.firstName ||
    !fields.phone ||
    !fields.organizationName ||
    !fields.organizationIdNumber ||
    !fields.address ||
    !fields.city
  ) {
    return { ...EMPTY_STATE, error: "missing_fields" };
  }
  if (newPassword && newPassword.length < 6) {
    return { ...EMPTY_STATE, error: "password_too_short" };
  }

  const admin = createAdminClient();

  const { data: before } = await admin
    .from("customers")
    .select(
      "first_name, last_name, phone, organization_name, organization_id_number, address, city"
    )
    .eq("id", id)
    .single();

  if (!before) return { ...EMPTY_STATE, error: "not_found" };

  const { error } = await admin
    .from("customers")
    .update({
      first_name: fields.firstName,
      last_name: fields.lastName,
      phone: fields.phone,
      organization_name: fields.organizationName,
      organization_id_number: fields.organizationIdNumber,
      address: fields.address,
      city: fields.city,
    })
    .eq("id", id);

  if (error) return { ...EMPTY_STATE, error: error.message };

  // Phone doubles as the login identifier — keep auth.users in sync so a
  // changed contact number doesn't lock the customer out. A stand-in address
  // derived from the old number moves with it, so it stays in step with the
  // phone (and can't collide with a new customer given that old number).
  if (fields.phone !== before.phone) {
    const authUser = await getAuthUserById(admin, id);
    const { error: phoneError } = await admin.auth.admin.updateUserById(id, {
      phone: normalizePhoneForAuth(fields.phone),
      ...(isPhoneAliasEmail(authUser?.email)
        ? { email: phoneAliasEmail(fields.phone), email_confirm: true }
        : {}),
    });
    if (phoneError) return { ...EMPTY_STATE, error: phoneError.message };
  }

  if (newPassword) {
    const { error: passwordError } = await admin.auth.admin.updateUserById(id, {
      password: newPassword,
    });
    if (passwordError) return { ...EMPTY_STATE, error: passwordError.message };
  }

  const details: Record<string, FieldDiff | true> = diffTextFields(
    {
      firstName: before.first_name,
      lastName: before.last_name,
      phone: before.phone,
      organizationName: before.organization_name,
      organizationIdNumber: before.organization_id_number,
      address: before.address,
      city: before.city,
    },
    fields
  );
  if (newPassword) details.password = true;

  await logAction(actor, "update", "customer", `${fields.firstName} ${fields.lastName}`, {
    entityId: id,
    details,
  });
  revalidateCustomerPaths(locale, id);
  return { ...EMPTY_STATE, error: null };
}

export async function deleteCustomerAction(
  locale: Locale,
  id: string,
  label: string
): Promise<{ error: string | null }> {
  const actor = await requireAdmin(locale);

  const admin = createAdminClient();
  await admin.from("customers").delete().eq("id", id);
  await admin.auth.admin.deleteUser(id);

  try {
    const { data: files } = await admin.storage.from("customer-media").list(id);
    if (files && files.length > 0) {
      await admin.storage.from("customer-media").remove(files.map((f) => `${id}/${f.name}`));
    }
  } catch {
    // Best-effort cleanup — a stray file in storage isn't worth failing the delete over.
  }

  await logAction(actor, "delete", "customer", label, { entityId: id });
  revalidateCustomerPaths(locale);
  return { error: null };
}

/** Меняет пароль покупателю — админ или старший продавец.
 *
 * Пустой пароль — сгенерировать новый (как при создании покупателя). Новый
 * пароль возвращается, чтобы показать его и передать покупателю: сам он его
 * не знает. Остальные данные покупателя здесь не меняются — их правит
 * только админ. */
/** Строка корзины покупателя, как её видит сотрудник. */
export type CustomerCartLine = {
  id: string;
  productId: string;
  name: string;
  productCode: string | null;
  image: string | null;
  price: number;
  stock: number;
  quantity: number;
  /** null — товар ещё лежит в корзине; дата — уже заказан (список «Заказано»). */
  orderedAt: string | null;
  orderNumber: number | null;
};

/**
 * Что сейчас лежит в корзине покупателя — для админа и старшего продавца.
 *
 * Корзина хранится в cart_items, и политика RLS пускает к строкам только их
 * владельца, поэтому сотрудник читает её серверным ключом — после проверки
 * прав (requireCustomerManager). Только чтение: менять чужую корзину отсюда
 * нельзя. Удалённые из каталога товары в корзине уже не числятся (каскад).
 */
export async function getCustomerCartAction(
  locale: Locale,
  customerId: string
): Promise<{ error: string | null; lines: CustomerCartLine[] }> {
  await requireCustomerManager(locale);
  const admin = createAdminClient();

  const { data, error } = await admin
    .from("cart_items")
    .select("id, product_id, quantity, ordered_at, order_number, products(name, product_code, images, price, stock)")
    .eq("user_id", customerId)
    .order("ordered_at", { ascending: true, nullsFirst: true })
    .order("created_at", { ascending: true });
  if (error) return { error: error.message, lines: [] };

  type ProductEmbed = {
    name: Record<string, string> | null;
    product_code: string | null;
    images: string[] | null;
    price: number;
    stock: number;
  };
  const lines = (data ?? []).map((row) => {
    const embed = row.products as ProductEmbed | ProductEmbed[] | null;
    const product = Array.isArray(embed) ? embed[0] : embed;
    return {
      id: row.id,
      productId: row.product_id,
      name: product?.name?.[locale] || product?.name?.ru || "—",
      productCode: product?.product_code ?? null,
      image: product?.images?.[0] ?? null,
      price: Number(product?.price ?? 0),
      stock: product?.stock ?? 0,
      quantity: row.quantity,
      orderedAt: row.ordered_at,
      orderNumber: row.order_number,
    };
  });
  return { error: null, lines };
}

/**
 * История заказов покупателя — для окна «Корзина покупателя». Админ или
 * старший продавец; читается серверным ключом (у сотрудника нет доступа к
 * чужим заказам своей сессией) после проверки прав.
 */
export async function getCustomerOrderHistoryAction(
  locale: Locale,
  customerId: string
): Promise<{ error: string | null; history: OrderHistory }> {
  await requireCustomerManager(locale);
  if (!UUID.test(customerId)) return { error: "not_found", history: { orders: [], canDelete: false } };
  try {
    return { error: null, history: await readOrderHistory(createAdminClient(), customerId, locale) };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      history: { orders: [], canDelete: false },
    };
  }
}

/**
 * Убирает заказ (или все заказы, если orderNumber = null) из истории
 * покупателя — «Мои заказы» на сайте. Сам покупатель этого сделать не может;
 * только админ или старший продавец.
 *
 * Заказ из базы НЕ удаляется: ставится orders.hidden_by_customer_at, и
 * история покупателя его больше не показывает. В разделе «Заказы», аналитике
 * и графиках заказ остаётся как был.
 */
export async function hideCustomerOrderHistoryAction(
  locale: Locale,
  customerId: string,
  orderNumber: number | null
): Promise<{ error: string | null }> {
  const actor = await requireCustomerManager(locale);
  if (!UUID.test(customerId)) return { error: "not_found" };
  if (orderNumber !== null && !Number.isInteger(orderNumber)) return { error: "bad_order" };

  const admin = createAdminClient();
  let query = admin
    .from("orders")
    .update({ hidden_by_customer_at: new Date().toISOString() })
    .eq("customer_id", customerId)
    .is("hidden_by_customer_at", null);
  if (orderNumber !== null) query = query.eq("order_number", orderNumber);
  const { error } = await query;
  if (error) return { error: error.message };

  await logAction(
    actor,
    "update",
    "customer",
    orderNumber === null ? "История заказов очищена" : `Заказ №${orderNumber} убран из истории`,
    { entityId: customerId }
  );
  revalidatePath(`/${locale}/orders`);
  return { error: null };
}

export async function changeCustomerPasswordAction(
  locale: Locale,
  id: string,
  password: string
): Promise<{ error: string | null; password: string | null }> {
  const actor = await requireCustomerManager(locale);
  const next = password.trim() || generateTempPassword();
  if (next.length < 6) return { error: "password_too_short", password: null };

  const admin = createAdminClient();
  const { data: customer } = await admin
    .from("customers")
    .select("first_name, last_name")
    .eq("id", id)
    .maybeSingle();
  if (!customer) return { error: "not_found", password: null };

  const { error } = await admin.auth.admin.updateUserById(id, { password: next });
  if (error) return { error: error.message, password: null };

  await logAction(actor, "update", "customer", `${customer.first_name} ${customer.last_name}`.trim(), {
    entityId: id,
    details: { password: true },
  });
  return { error: null, password: next };
}

/** Товары, которые админ собрал в корзину вместо покупателя. */
export type OrderForCustomerItem = {
  productId: string;
  quantity: number;
  /** Цена за штуку, поставленная сотрудником; не передана — цена каталога. */
  price?: number | null;
};

/**
 * Оформляет заказ от имени покупателя.
 *
 * Зачем: это склад, и часть покупателей на сайт не заходит вовсе — заказ
 * принимают по телефону. Чтобы такие заказы не жили в тетрадке, админ
 * оформляет их здесь, и дальше они идут обычным путём: в списке заказов,
 * в статистике и в карточке покупателя они выглядят как его собственные.
 *
 * Строки вставляются одним INSERT — триггер orders_set_order_number выдаёт
 * всем строкам одного оформления общий номер, а orders_set_price_from_product
 * сам проставляет цену и название на момент заказа. Поэтому отсюда уходят
 * только customer_id, product_id и количество: цену подделать нельзя даже
 * отсюда.
 *
 * След в журнале обязателен: в заказе будет стоять покупатель, и без записи
 * о том, кто его оформил, подменить заказ было бы невозможно отследить.
 */
export async function placeOrderForCustomerAction(
  locale: Locale,
  customerId: string,
  items: OrderForCustomerItem[]
): Promise<{ error: string | null; orderNumber: number | null }> {
  // Админ или старший продавец — те же, кому открыт раздел «Покупатели».
  const actor = await requireCustomerManager(locale);
  if (items.length === 0) return { error: "empty_cart", orderNumber: null };

  const admin = createAdminClient();

  const { data: customer } = await admin
    .from("customers")
    .select("id, first_name, last_name, phone")
    .eq("id", customerId)
    .maybeSingle();
  if (!customer) return { error: "customer_not_found", orderNumber: null };

  // Товар, который закончился, пока админ собирал корзину, в заказ не идёт —
  // то же правило, что и в корзине покупателя.
  const { data: products } = await admin
    .from("products")
    .select("id")
    .in("id", items.map((item) => item.productId))
    .gt("stock", 0);
  const orderable = new Set((products ?? []).map((product) => product.id));

  const rows = items
    .filter((item) => orderable.has(item.productId))
    .map((item, index) => ({
      customer_id: customerId,
      product_id: item.productId,
      quantity: Math.max(1, Math.floor(item.quantity)),
      // Порядок, в котором админ набирал корзину, — он же порядок позиций
      // в заказе.
      line_number: index + 1,
    }));
  if (rows.length === 0) return { error: "products_not_found", orderNumber: null };

  let { data: inserted, error } = await admin.from("orders").insert(rows).select("order_number");
  if (error && error.message.includes("line_number")) {
    // Схему обновляют вручную, столбца может ещё не быть — заказ важнее
    // порядка строк.
    ({ data: inserted, error } = await admin
      .from("orders")
      .insert(
        rows.map((row) => ({
          customer_id: row.customer_id,
          product_id: row.product_id,
          quantity: row.quantity,
        }))
      )
      .select("order_number"));
  }
  // Больше доступного (остаток минус занятое неотправленными заказами) база
  // заказать не даёт — см. миграцию 20261111_stock_reservation.sql.
  if (error) {
    return { error: error.message.includes("insufficient_stock") ? "insufficient_stock" : error.message, orderNumber: null };
  }

  const orderNumber = inserted?.[0]?.order_number ?? null;
  const customerName = `${customer.first_name} ${customer.last_name}`.trim();

  // Цена, которую сотрудник поставил вместо цены каталога, — в
  // discounted_price (см. orders/priceOverrides.ts). Заказ уже создан, так
  // что сбой здесь не отменяет его, а только оставляет цену каталога.
  const prices =
    orderNumber !== null
      ? await applyPriceOverrides(admin, orderNumber, priceOverridesOf(items))
      : { error: null, changed: [] };
  if (prices.error) console.error("[order-for-customer] price override failed:", prices.error);

  await logAction(
    actor,
    "create",
    "order",
    `№${orderNumber} ${ORDER_FOR_CUSTOMER_LABEL[locale]} ${customerName}`,
    {
      details: {
        placedByEmail: actor.email,
        customerPhone: customer.phone ?? "",
        ...(prices.changed.length > 0
          ? {
              priceChanges: prices.changed
                .map((change) => `${change.productId}: ${change.before} → ${change.after}`)
                .join("; "),
            }
          : {}),
      },
    }
  );

  revalidatePath(`/${locale}/admin/orders`);
  revalidatePath(`/${locale}/admin/orders/${customerId}`);
  revalidatePath(`/${locale}/admin/customers/${customerId}`);
  revalidatePath(`/${locale}/admin`);
  return { error: null, orderNumber };
}
