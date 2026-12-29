-- Araz Motors: схема базы для брендов, товаров, текстов страниц и
-- сотрудников (админы/продавцы). Выполнить целиком в Supabase Dashboard ->
-- SQL Editor -> New query -> Run.

create table if not exists brands (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  -- Крупный логотип для карточки бренда на /brands.
  logo_url text,
  -- Компактная метка, которая накладывается на фото товара (левый верхний
  -- угол) при выборе этого бренда — отдельная картинка от logo_url.
  badge_logo_url text,
  created_at timestamptz not null default now()
);
alter table brands add column if not exists badge_logo_url text;
-- Short abbreviation shown before a product's code (e.g. "APLUS AUTOMOTIVE"
-- -> "A-Plus") — product code display becomes "{initials}-{product_code}".
alter table brands add column if not exists initials text;

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  category text not null,
  make text not null,
  brand_id uuid references brands(id) on delete set null,
  year_from int not null,
  year_to int not null,
  price numeric not null,
  old_price numeric,
  stock int not null default 0,
  origin_code text,
  product_code text,
  name jsonb not null,
  description jsonb not null,
  specs jsonb not null default '[]'::jsonb,
  badge jsonb,
  images text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Модель автомобиля (и код шасси, где уместно), к которому подходит деталь.
alter table products add column if not exists model text;
-- Показывать товар в блоке "Популярное" на главной странице.
alter table products add column if not exists is_popular boolean not null default false;
-- Категории автомобилей убраны из сайта и админки, но колонка остаётся NOT
-- NULL — даём ей значение по умолчанию, чтобы вставка товара не требовала её.
alter table products alter column category set default 'universal';
-- Машины, к которым подходит деталь: [{make, model, yearFrom, yearTo}, ...].
-- Одна деталь может подходить нескольким маркам/моделям (MAZDA 6 и BMW G30).
-- По ней работают фильтры марки и модели; make/model хранят те же марки и
-- модели через "; " — для поиска, year_from/year_to — общий диапазон годов.
alter table products add column if not exists fitments jsonb not null default '[]'::jsonb;
-- Перенос существующих товаров: одна машина из make/model/годов. Висящий в
-- конце модели "-" (осталось от старого формата "PRIUS -") убирается.
update products
set
  model = nullif(regexp_replace(model, '[\s-]+$', ''), ''),
  fitments = jsonb_build_array(jsonb_build_object(
    'make', make,
    'model', coalesce(regexp_replace(model, '[\s-]+$', ''), ''),
    'yearFrom', year_from,
    'yearTo', year_to
  ))
where fitments = '[]'::jsonb;
create index if not exists products_fitments_idx on products using gin (fitments jsonb_path_ops);

-- Категории запчастей: "что это за деталь" (рычаг, колодка), в отличие от
-- fitments, который отвечает "для какой машины". Две вещи независимы и
-- намеренно хранятся раздельно.
--
-- Дерево ровно в два уровня в одной таблице: parent_id is null — основная
-- категория ("Ходовая часть"), parent_id заполнен — подкатегория ("Рычаги").
-- Глубину сторожит триггер ниже.
--
-- "Все товары" здесь НЕТ и быть не должно: это виртуальный раздел каталога,
-- то есть просто отсутствие фильтра. Товар без категории — это товар без
-- строк в product_categories, он никуда не пропадает и показывается в "Все
-- товары" наравне с остальными.
create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references categories(id) on delete cascade,
  slug text unique not null,
  name jsonb not null,
  -- SEO: заполняется в админке, используется страницами категорий.
  description jsonb,
  meta_title jsonb,
  meta_description jsonb,
  image_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  -- Техническая подкатегория "Разное": сюда попадает товар, которому указали
  -- категорию, но не указали подкатегорию. На витрине как отдельный пункт не
  -- показывается, но её товары входят в свою основную категорию.
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists categories_parent_idx on categories (parent_id, sort_order);
-- Ровно одна "Разное" на категорию.
create unique index if not exists categories_one_default_per_parent
  on categories (parent_id) where is_default;

-- Дерево не глубже двух уровней: родителем может быть только корневая
-- категория. Без этого админка со временем отрастила бы третий уровень,
-- который не умеют показывать ни каталог, ни импорт.
create or replace function categories_enforce_two_levels()
returns trigger as $$
begin
  if new.parent_id is not null then
    if new.parent_id = new.id then
      raise exception 'Категория не может быть родителем самой себе';
    end if;
    if exists (select 1 from categories where id = new.parent_id and parent_id is not null) then
      raise exception 'Поддерживаются только два уровня: категория -> подкатегория';
    end if;
  end if;
  if new.is_default and new.parent_id is null then
    raise exception '"Разное" может быть только подкатегорией';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists categories_two_levels on categories;
create trigger categories_two_levels
  before insert or update on categories
  for each row execute function categories_enforce_two_levels();

-- Связь товара с категориями — отдельной таблицей, а не колонкой в products:
-- товар технически может лежать в нескольких категориях. В интерфейсе он
-- один — основная категория помечена is_primary.
--
-- on delete cascade с обеих сторон снимает связь, но НИКОГДА не трогает сам
-- товар: удалённая категория оставляет товар без категории (и он уходит в
-- "Все товары"), а не удаляет его.
create table if not exists product_categories (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  unique (product_id, category_id)
);
create index if not exists product_categories_category_idx on product_categories (category_id);
create index if not exists product_categories_product_idx on product_categories (product_id);
-- Основная категория у товара может быть только одна.
create unique index if not exists product_categories_one_primary
  on product_categories (product_id) where is_primary;

-- Склады: физические точки хранения товара. Сколько и какого товара лежит
-- на складе — отдельная таблица warehouse_stock, не влияет на product.stock
-- (общий остаток на сайте) и не показывается на витрине.
create table if not exists warehouses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists warehouse_stock (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references warehouses(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  quantity int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (warehouse_id, product_id)
);

create table if not exists pages (
  slug text primary key,
  title jsonb not null,
  body jsonb not null,
  updated_at timestamptz not null default now()
);

-- Сотрудники (админы и продавцы). id совпадает с auth.users.id — учётка для
-- входа создаётся отдельно через Supabase Auth Admin API, эта таблица хранит
-- только профиль поверх неё.
do $$ begin
  create type staff_role as enum ('admin', 'seller');
exception
  when duplicate_object then null;
end $$;

create table if not exists staff (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  phone text,
  id_card_number text,
  role staff_role not null default 'seller',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Склад/магазин, за которым закреплён сотрудник (в основном для продавцов).
alter table staff add column if not exists warehouse_id uuid references warehouses(id) on delete set null;

-- Журнал действий: кто что добавил/изменил/удалил. staff_id обнуляется (не
-- каскадно удаляется), чтобы запись в логе пережила увольнение сотрудника —
-- имя сохраняется отдельно на момент действия.
create table if not exists logs (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid references staff(id) on delete set null,
  staff_name text not null,
  action text not null,
  entity_type text not null,
  entity_label text not null,
  -- id of the row the action was performed ON (staff/customer/product/...).
  -- Not a foreign key: it can point at rows in different tables depending on
  -- entity_type, and should still resolve after the row itself is deleted.
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
alter table logs add column if not exists entity_id uuid;

-- Автообновление updated_at при изменении строки.
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists products_set_updated_at on products;
create trigger products_set_updated_at
  before update on products
  for each row execute function set_updated_at();

drop trigger if exists categories_set_updated_at on categories;
create trigger categories_set_updated_at
  before update on categories
  for each row execute function set_updated_at();

drop trigger if exists pages_set_updated_at on pages;
create trigger pages_set_updated_at
  before update on pages
  for each row execute function set_updated_at();

drop trigger if exists staff_set_updated_at on staff;
create trigger staff_set_updated_at
  before update on staff
  for each row execute function set_updated_at();

drop trigger if exists warehouses_set_updated_at on warehouses;
create trigger warehouses_set_updated_at
  before update on warehouses
  for each row execute function set_updated_at();

drop trigger if exists warehouse_stock_set_updated_at on warehouse_stock;
create trigger warehouse_stock_set_updated_at
  before update on warehouse_stock
  for each row execute function set_updated_at();

-- Проверка "текущий пользователь — админ". SECURITY DEFINER нужен, чтобы
-- политика на самой таблице staff не зацикливалась сама на себя.
create or replace function is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from staff where id = auth.uid() and role = 'admin'
  );
$$;

-- Проверка "текущий пользователь — сотрудник" (админ или продавец).
create or replace function is_staff()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from staff where id = auth.uid()
  );
$$;

-- Row Level Security.
alter table brands enable row level security;
alter table products enable row level security;
alter table pages enable row level security;
alter table staff enable row level security;
alter table logs enable row level security;
alter table warehouses enable row level security;
alter table warehouse_stock enable row level security;
alter table categories enable row level security;
alter table product_categories enable row level security;

-- Каталог (brands/products/pages). Писать — только админ (товары продавец
-- правит через server actions сервисным ключом). Чтение здесь создаётся
-- публичным по историческим причинам, но в конце файла (блок «Каталог
-- закрыт», он же supabase/migrations/20261028_close_catalog_reads.sql) эти
-- политики заменяются чтением только для вошедших — витрина требует входа.
drop policy if exists "public_read_brands" on brands;
create policy "public_read_brands" on brands for select using (true);
drop policy if exists "admin_write_brands" on brands;
create policy "admin_write_brands" on brands for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "public_read_products" on products;
create policy "public_read_products" on products for select using (true);
drop policy if exists "admin_write_products" on products;
create policy "admin_write_products" on products for all to authenticated using (is_admin()) with check (is_admin());

-- Категории и их связь с товарами читает витрина (сайдбар каталога,
-- страницы категорий, счётчики); активность категории фильтруется
-- запросами, как и остаток товара. Чтение закрывается в конце файла — см.
-- блок «Каталог закрыт».
drop policy if exists "public_read_categories" on categories;
create policy "public_read_categories" on categories for select using (true);
drop policy if exists "admin_write_categories" on categories;
create policy "admin_write_categories" on categories for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "public_read_product_categories" on product_categories;
create policy "public_read_product_categories" on product_categories for select using (true);
drop policy if exists "admin_write_product_categories" on product_categories;
create policy "admin_write_product_categories" on product_categories for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "public_read_pages" on pages;
create policy "public_read_pages" on pages for select using (true);
drop policy if exists "admin_write_pages" on pages;
create policy "admin_write_pages" on pages for all to authenticated using (is_admin()) with check (is_admin());

-- Раздел "Сотрудники" целиком только для админов — продавец его не видит.
drop policy if exists "admin_manage_staff" on staff;
create policy "admin_manage_staff" on staff for all to authenticated using (is_admin()) with check (is_admin());

-- Без этого продавец не может прочитать даже собственную строку своей же
-- сессией (getCurrentStaff() в lib/auth.ts делает select не через
-- service-role) — requireStaff() будет считать его разлогиненным и
-- отправлять обратно на /admin/login при каждом заходе.
drop policy if exists "staff_read_self" on staff;
create policy "staff_read_self" on staff for select to authenticated using (id = auth.uid());

-- Логи — читать и очищать может только админ.
drop policy if exists "admin_manage_logs" on logs;
create policy "admin_manage_logs" on logs for all to authenticated using (is_admin()) with check (is_admin());

-- Склады: раньше их видели все сотрудники, но раздел "Склады" и "Бренды" не
-- входят в явно перечисленный набор прав продавца (товары/поиск/статус
-- заказа/цена в заказе) — теперь только админ, и на чтение тоже. Не
-- публичные — витрина сайта эти таблицы не читает.
drop policy if exists "staff_read_warehouses" on warehouses;
drop policy if exists "admin_read_warehouses" on warehouses;
create policy "admin_read_warehouses" on warehouses for select to authenticated using (is_admin());
drop policy if exists "admin_write_warehouses" on warehouses;
create policy "admin_write_warehouses" on warehouses for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "staff_read_warehouse_stock" on warehouse_stock;
drop policy if exists "admin_read_warehouse_stock" on warehouse_stock;
create policy "admin_read_warehouse_stock" on warehouse_stock for select to authenticated using (is_admin());
drop policy if exists "admin_write_warehouse_stock" on warehouse_stock;
create policy "admin_write_warehouse_stock" on warehouse_stock for all to authenticated using (is_admin()) with check (is_admin());

-- Storage-бакет для фото товаров и логотипов брендов.
insert into storage.buckets (id, name, public)
values ('product-media', 'product-media', true)
on conflict (id) do nothing;

drop policy if exists "public_read_product_media" on storage.objects;
create policy "public_read_product_media" on storage.objects
  for select using (bucket_id = 'product-media');

drop policy if exists "admin_upload_product_media" on storage.objects;
create policy "admin_upload_product_media" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-media' and is_admin());

drop policy if exists "admin_update_product_media" on storage.objects;
create policy "admin_update_product_media" on storage.objects
  for update to authenticated using (bucket_id = 'product-media' and is_admin());

drop policy if exists "admin_delete_product_media" on storage.objects;
create policy "admin_delete_product_media" on storage.objects
  for delete to authenticated using (bucket_id = 'product-media' and is_admin());

-- Покупатели: заводит только админ (Сотрудники -> Покупатели в панели). Сам
-- покупатель логинится через Supabase Auth так же, как staff — id совпадает
-- с auth.users.id, эта таблица хранит только профиль поверх учётки.
create table if not exists customers (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  phone text not null,
  id_card_number text not null,
  organization_name text not null,
  photo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Адрес доставки. default '' (not just nullable) so this stays a hard
-- not-null constraint like the rest of the required profile fields, while
-- still being safe to run against a table that may already have rows from
-- before these columns existed.
alter table customers add column if not exists address text not null default '';
alter table customers add column if not exists postal_code text not null default '';
alter table customers add column if not exists city text not null default '';
alter table customers add column if not exists organization_id_number text not null default '';

drop trigger if exists customers_set_updated_at on customers;
create trigger customers_set_updated_at
  before update on customers
  for each row execute function set_updated_at();

-- Проверка "текущий пользователь — покупатель".
create or replace function is_customer()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from customers where id = auth.uid()
  );
$$;

alter table customers enable row level security;

-- Раздел "Покупатели" целиком управляется только админом.
drop policy if exists "admin_manage_customers" on customers;
create policy "admin_manage_customers" on customers for all to authenticated using (is_admin()) with check (is_admin());

-- Покупатель видит и обновляет только свою же карточку (фото — из личного
-- кабинета на витрине). Смена пароля идёт через Supabase Auth, не эту таблицу.
drop policy if exists "customer_read_self" on customers;
create policy "customer_read_self" on customers for select to authenticated using (id = auth.uid());
drop policy if exists "customer_update_self" on customers;
create policy "customer_update_self" on customers for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- RLS above is row-level only — without this, a customer's own session could
-- still PATCH any column on their own row (name, ID card, organization...)
-- via a direct REST call, not just the photo the app actually exposes to
-- them. Column-level grants close that: admin writes always go through the
-- service-role client, which bypasses grants and RLS entirely, so this only
-- restricts what a customer's own session can touch.
revoke update on customers from authenticated;
grant update (photo_url) on customers to authenticated;

-- Storage-бакет для фото покупателей.
insert into storage.buckets (id, name, public)
values ('customer-media', 'customer-media', true)
on conflict (id) do nothing;

drop policy if exists "public_read_customer_media" on storage.objects;
create policy "public_read_customer_media" on storage.objects
  for select using (bucket_id = 'customer-media');

drop policy if exists "admin_manage_customer_media" on storage.objects;
create policy "admin_manage_customer_media" on storage.objects
  for all to authenticated
  using (bucket_id = 'customer-media' and is_admin())
  with check (bucket_id = 'customer-media' and is_admin());

-- Покупатель может загружать/менять/удалять только файлы в своей папке
-- ({auth.uid()}/...) — используется в личном кабинете для смены фото.
drop policy if exists "customer_manage_own_media" on storage.objects;
create policy "customer_manage_own_media" on storage.objects
  for all to authenticated
  using (bucket_id = 'customer-media' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'customer-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- Заказы: оформляет сам покупатель из корзины (одна строка = один товар в
-- заказе, а не заказ с вложенными позициями — проще и ровно то, что видно
-- в разделе "Заказы"). product_id обнуляется, а не каскадно удаляется, чтобы
-- заказ пережил удаление товара из каталога — название/цена на момент
-- заказа сохранены отдельно, как staff_name в logs.
--
-- customer_id ссылается на auth.users, а не на customers: сотрудники
-- (админ/продавец) тоже могут оформить заказ через корзину — не у всех
-- есть строка в customers. Кто есть кто, определяется на чтении: сначала
-- ищем в customers, если нет — в staff.
do $$ begin
  create type order_status as enum ('new', 'cancelled');
exception
  when duplicate_object then null;
end $$;

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_name jsonb not null,
  price_at_order numeric not null,
  quantity int not null default 1,
  status order_status not null default 'new',
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Was `references customers(id)` originally — loosened so staff can order
-- too. Safe to re-run: only rewrites the constraint if it still points at
-- customers.
do $$ begin
  alter table orders drop constraint if exists orders_customer_id_fkey;
  alter table orders add constraint orders_customer_id_fkey
    foreign key (customer_id) references auth.users(id) on delete cascade;
exception
  when others then null;
end $$;

drop trigger if exists orders_set_updated_at on orders;
create trigger orders_set_updated_at
  before update on orders
  for each row execute function set_updated_at();

alter table orders enable row level security;

-- Отменить заказ (запись) может только админ — как и везде в панели,
-- продавцу доступен только просмотр (staff_read_orders ниже).
drop policy if exists "admin_manage_orders" on orders;
create policy "admin_manage_orders" on orders for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists "staff_read_orders" on orders;
create policy "staff_read_orders" on orders for select to authenticated using (is_staff());

-- Оформление заказа идёт из личной сессии заказчика (без service-role
-- клиента), поэтому нужны собственные insert/select-политики. Не только для
-- покупателей — то же самое разрешает и сотруднику оформить свой заказ.
drop policy if exists "customer_insert_own_orders" on orders;
drop policy if exists "orderer_insert_own_orders" on orders;
create policy "orderer_insert_own_orders" on orders for insert to authenticated with check (customer_id = auth.uid());
drop policy if exists "customer_read_own_orders" on orders;
drop policy if exists "orderer_read_own_orders" on orders;
create policy "orderer_read_own_orders" on orders for select to authenticated using (customer_id = auth.uid());

-- Короткий номер заказа для инвойсов/справок (6 цифр, начиная со 100000).
-- default nextval(...) на ADD COLUMN проставляет уникальные номера и для уже
-- существующих строк, так что безопасно накатывать повторно.
create sequence if not exists order_number_seq start 100000;
alter table orders add column if not exists order_number int not null default nextval('order_number_seq');

-- Номер заказа принадлежит покупке, а не товару: положил покупатель в корзину
-- один товар или пять — оформление одно, значит и номер один. Следующая его
-- покупка получает уже другой номер.
--
-- Раньше номер брался из default колонки, то есть nextval срабатывал на каждой
-- строке отдельно — заказ из трёх товаров получал три разных номера. Теперь
-- default убран, а номер выдаёт триггер: первая строка покупки берёт новый
-- номер из последовательности и кладёт его в транзакционную переменную
-- (set_config с is_local = true), остальные строки того же INSERT читают её и
-- получают тот же номер. Переменная живёт только внутри транзакции, а
-- PostgREST выполняет каждый запрос в своей транзакции, поэтому следующее
-- оформление гарантированно начинает с нового номера. Так номер выдаётся без
-- гонок (в отличие от max(order_number) + 1) и по-прежнему не может быть
-- подделан покупателем — колонка не входит в grant insert ниже.
alter table orders alter column order_number drop default;

create or replace function set_order_number_per_checkout()
returns trigger as $$
declare
  pending text;
begin
  -- Явно переданный номер (серверные сценарии, перенос данных) не трогаем.
  if new.order_number is not null then
    return new;
  end if;

  pending := current_setting('app.checkout_order_number', true);
  if pending is null or pending = '' then
    new.order_number := nextval('order_number_seq');
    perform set_config('app.checkout_order_number', new.order_number::text, true);
  else
    new.order_number := pending::int;
  end if;

  return new;
end;
$$ language plpgsql;

drop trigger if exists orders_set_order_number on orders;
create trigger orders_set_order_number
  before insert on orders
  for each row execute function set_order_number_per_checkout();

-- Этапы выполнения заказа. ALTER TYPE ... ADD VALUE не может идти внутри
-- do $$ ... $$ вместе с другим DDL в одной транзакции на старых Postgres,
-- поэтому это простые верхнеуровневые команды — их безопасно повторять
-- благодаря IF NOT EXISTS.
alter type order_status add value if not exists 'gathering';
alter type order_status add value if not exists 'gathered';
alter type order_status add value if not exists 'shipped';
alter type order_status add value if not exists 'delivered';

-- Продавец может двигать статус заказа по этапам выполнения, но не отменять
-- его — отмена (admin_manage_orders выше) остаётся только у админа.
drop policy if exists "staff_update_order_status" on orders;
create policy "staff_update_order_status" on orders for update to authenticated
  using (is_staff()) with check (is_staff() and status <> 'cancelled');

-- Склад, который сейчас обрабатывает заказ — проставляется автоматически
-- (склад сотрудника, который последним подвинул статус), не выбирается
-- вручную. Скидочная цена — необязательное переопределение price_at_order,
-- как old_price у products: null значит "используем обычную цену".
alter table orders add column if not exists warehouse_id uuid references warehouses(id) on delete set null;
alter table orders add column if not exists discounted_price numeric;

-- Момент списания склада при переходе в "отправлен" (once) — не сам факт
-- списания, а метка "уже списали", чтобы повторный выбор статуса "отправлен"
-- не вычитал остаток дважды.
alter table orders add column if not exists stock_deducted_at timestamptz;

-- Порядок позиций внутри заказа. Все строки одного оформления создаются одним
-- INSERT и получают одинаковый created_at, поэтому без явного номера порядок
-- выдачи произволен: первый выбранный товар оказывался в середине списка, и
-- корзина покупателя не совпадала с тем, что видно в заказе. Номер проставляет
-- приложение по порядку корзины; у заказов, созданных до этого столбца, он
-- пустой — такие строки показываются после пронумерованных.
alter table orders add column if not exists line_number int;

-- Цена и название заказа всегда берутся из живого товара на момент вставки,
-- а не из того, что прислал клиент — иначе оформление заказа своей же
-- сессией (orderer_insert_own_orders) позволило бы указать любую цену
-- напрямую через REST API, в обход server action'а, который сам сверяет
-- цену с products.price. Триггер делает это гарантией на уровне БД.
create or replace function set_order_price_from_product()
returns trigger as $$
begin
  if new.product_id is not null then
    select price, name into new.price_at_order, new.product_name
    from products where id = new.product_id;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists orders_set_price_from_product on orders;
create trigger orders_set_price_from_product
  before insert on orders
  for each row execute function set_order_price_from_product();

-- RLS-политики выше проверяют только владельца строки, но не то, какие
-- именно столбцы меняются — без этих грантов покупатель мог бы через REST
-- API вставить заказ сразу со статусом 'delivered' или скидкой, а сотрудник
-- (даже с политикой staff_update_order_status) мог бы напрямую поменять
-- price_at_order/customer_id/order_number в обход server action'ов.
-- Excel import: when the same product code appears more than once in one
-- file with conflicting values (currently just price), the higher value is
-- kept automatically and a row is logged here so an admin can double-check
-- it later — see importProductsAction / ImportConflictsModal.
create table if not exists import_conflicts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references products(id) on delete cascade,
  product_code text not null,
  origin_code text,
  field text not null,
  values text[] not null,
  resolved_value text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
alter table import_conflicts enable row level security;
drop policy if exists "admin_manage_import_conflicts" on import_conflicts;
create policy "admin_manage_import_conflicts" on import_conflicts for all
  to authenticated using (is_admin()) with check (is_admin());

-- Настройки панели: ключ-значение, по строке на настройку. Сейчас здесь живёт
-- одна — дата, с которой дашборд считает продажи («обнулить статистику» на
-- время тестов). Таблицу читает только дашборд, витрина про неё не знает.
create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table app_settings enable row level security;
drop policy if exists "admin_manage_app_settings" on app_settings;
create policy "admin_manage_app_settings" on app_settings for all
  to authenticated using (is_admin()) with check (is_admin());

revoke insert on orders from authenticated;
-- line_number входит в грант: его шлёт сама корзина покупателя, и это просто
-- порядок строк — подделать им цену или статус нельзя.
grant insert (customer_id, product_id, quantity, line_number) on orders to authenticated;

revoke update on orders from authenticated;
grant update (status, warehouse_id, stock_deducted_at, discounted_price) on orders to authenticated;

-- Год машины теперь необязателен. Раньше товар, у которого в Excel не было
-- года, получал диапазон «2000 — год импорта» (2000-2026), и этот выдуманный
-- год показывался в карточках. Здесь такие годы превращаются в «не указан»:
-- в fitments — null, в колонках year_from/year_to — самый широкий диапазон
-- (0 и 9999), чтобы фильтр по годам по-прежнему находил товар. Только
-- точное совпадение 2000-2026, поэтому настоящие годы не трогаются;
-- повторный запуск ничего не меняет.
update products
set fitments = (
  select jsonb_agg(
    case
      when (f->>'yearFrom')::int = 2000 and (f->>'yearTo')::int = 2026
        then f || jsonb_build_object('yearFrom', null, 'yearTo', null)
      else f
    end
  )
  from jsonb_array_elements(fitments) f
)
where jsonb_typeof(fitments) = 'array'
  and exists (
    select 1 from jsonb_array_elements(fitments) f
    where (f->>'yearFrom')::int = 2000 and (f->>'yearTo')::int = 2026
  );

update products
set year_from = case when year_from = 2000 then 0 else year_from end,
    year_to = case when year_to = 2026 then 9999 else year_to end
where exists (
  select 1 from jsonb_array_elements(fitments) f
  where f->'yearFrom' = 'null'::jsonb or f->'yearTo' = 'null'::jsonb
);

-- Личный номер (ID card) больше не собирается и нигде не показывается.
-- Колонки остаются, чтобы ничего не сломать; у покупателей она больше не
-- обязательна.
alter table customers alter column id_card_number drop not null;

-- Старший продавец: всё, что продавец, плюс раздел «Покупатели» — добавлять
-- новых покупателей и менять им пароль. Права проверяет приложение
-- (requireCustomerManager), в RLS он такой же сотрудник, как продавец.
alter type staff_role add value if not exists 'senior_seller';

-- Корзина хранится на сервере, а не в браузере: её видно с любого устройства
-- и из любого браузера, где пользователь вошёл. Строка — один товар.
--
-- ordered_at пуст — товар лежит в корзине и уйдёт в следующий заказ.
-- ordered_at заполнен — товар уже заказан (заказ order_number): он остаётся
-- в корзине отдельным списком «Заказано» на 3 дня, потом удаляется сам
-- (приложение чистит при каждом открытии корзины); пользователь может
-- удалить его и раньше.
create table if not exists cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  quantity int not null check (quantity > 0),
  ordered_at timestamptz,
  order_number int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Один товар один раз среди ещё не заказанного; заказанные строки могут
-- повторять товар (заказали, потом положили его снова).
create unique index if not exists cart_items_active_unique
  on cart_items (user_id, product_id) where ordered_at is null;
create index if not exists cart_items_user_idx on cart_items (user_id);

drop trigger if exists cart_items_set_updated_at on cart_items;
create trigger cart_items_set_updated_at
  before update on cart_items
  for each row execute function set_updated_at();

alter table cart_items enable row level security;
drop policy if exists "own_cart_items" on cart_items;
create policy "own_cart_items" on cart_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Каталог закрыт: товары, бренды, категории и связи товар–категория читают
-- только вошедшие — сотрудник (is_staff(), в том числе админ) или покупатель
-- (is_customer()). Раньше чтение было открыто всем, включая анонимный ключ,
-- который виден в браузере: цены и остатки можно было выгрузить через REST
-- API, не входя на сайт, хотя сама витрина требует входа (src/proxy.ts).
--
-- Таблица pages тоже закрыта: приложение её не читает (тексты страниц живут
-- в словарях), её пишет только скрипт seed секретным ключом.
--
-- Запись не меняется: её по-прежнему разрешают политики admin_write_*.
-- Фото товаров лежат в публичном бакете product-media и остаются доступны
-- по прямой ссылке — это не меняется.
--
-- Порядок выкатки: СНАЧАЛА деплой кода (он читает каталог сессией
-- пользователя), ПОТОМ этот SQL. Если сделать наоборот, старый код, который
-- читает каталог анонимным клиентом, покажет пустую витрину до деплоя.
--
-- Идемпотентно: можно запускать повторно.

drop policy if exists "public_read_products" on products;
drop policy if exists "member_read_products" on products;
create policy "member_read_products" on products for select to authenticated
  using (is_staff() or is_customer());

drop policy if exists "public_read_brands" on brands;
drop policy if exists "member_read_brands" on brands;
create policy "member_read_brands" on brands for select to authenticated
  using (is_staff() or is_customer());

drop policy if exists "public_read_categories" on categories;
drop policy if exists "member_read_categories" on categories;
create policy "member_read_categories" on categories for select to authenticated
  using (is_staff() or is_customer());

drop policy if exists "public_read_product_categories" on product_categories;
drop policy if exists "member_read_product_categories" on product_categories;
create policy "member_read_product_categories" on product_categories for select to authenticated
  using (is_staff() or is_customer());

drop policy if exists "public_read_pages" on pages;
drop policy if exists "member_read_pages" on pages;
create policy "member_read_pages" on pages for select to authenticated
  using (is_staff() or is_customer());

-- История Excel-импортов товаров — страховка от ошибочного импорта (например,
-- файл бренда Elring загрузили в APLUS).
--
-- import_runs        — один запуск импорта: кто, когда, файл, бренд, склад,
--                      итоговые цифры; статус отката и переноса на другой бренд.
-- import_run_items   — что импорт сделал с каждым товаром: создал новый или
--                      дополнил существующий; для дополненных — прежние
--                      значения изменённых полей (previous), чтобы их вернуть.
-- import_run_stock   — какие остатки на складах импорт проставил и что там
--                      было до него (null — строки склада не было).
--
-- По этим записям раздел «История импортов» умеет откатить импорт, перенести
-- созданные им товары на другой бренд и показать товары конкретного импорта.
-- Пишет и читает только админ (через серверный ключ, после проверки роли).
--
-- Порядок выкатки любой: код без этих таблиц работает (импорт проходит, просто
-- без записи в историю). Идемпотентно: можно запускать повторно.

create table if not exists import_runs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands(id) on delete set null,
  brand_name text not null,
  warehouse_id uuid references warehouses(id) on delete set null,
  warehouse_name text,
  file_name text,
  staff_id uuid references staff(id) on delete set null,
  staff_name text not null,
  created_count int not null default 0,
  updated_count int not null default 0,
  unchanged_count int not null default 0,
  skipped_count int not null default 0,
  conflicts_count int not null default 0,
  stock_count int not null default 0,
  -- 'done' или 'rolled_back'.
  status text not null default 'done' check (status in ('done', 'rolled_back')),
  rolled_back_at timestamptz,
  rolled_back_by text,
  -- Перенос созданных импортом товаров на другой бренд.
  moved_to_brand_id uuid references brands(id) on delete set null,
  moved_to_brand_name text,
  moved_at timestamptz,
  -- Строка создаётся ПОСЛЕ записи товаров: created_at (время базы) — граница,
  -- после которой изменение товара считается ручной правкой.
  created_at timestamptz not null default now()
);
create index if not exists import_runs_created_idx on import_runs (created_at desc);

create table if not exists import_run_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references import_runs(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  product_code text not null,
  action text not null check (action in ('created', 'updated')),
  previous jsonb,
  created_at timestamptz not null default now()
);
create index if not exists import_run_items_run_idx on import_run_items (run_id);
create index if not exists import_run_items_product_idx on import_run_items (product_id);

create table if not exists import_run_stock (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references import_runs(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  warehouse_id uuid not null references warehouses(id) on delete cascade,
  quantity int not null,
  previous_quantity int
);
create index if not exists import_run_stock_run_idx on import_run_stock (run_id);

alter table import_runs enable row level security;
alter table import_run_items enable row level security;
alter table import_run_stock enable row level security;

drop policy if exists "admin_manage_import_runs" on import_runs;
create policy "admin_manage_import_runs" on import_runs for all
  to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "admin_manage_import_run_items" on import_run_items;
create policy "admin_manage_import_run_items" on import_run_items for all
  to authenticated using (is_admin()) with check (is_admin());
drop policy if exists "admin_manage_import_run_stock" on import_run_stock;
create policy "admin_manage_import_run_stock" on import_run_stock for all
  to authenticated using (is_admin()) with check (is_admin());

-- История заказов в корзине покупателя: «удалить из истории».
--
-- Заказ при этом НЕ удаляется: ставится hidden_by_customer_at, и история
-- покупателя (src/lib/orderHistory.ts) его больше не показывает. Админка,
-- аналитика и графики эту колонку не читают — для них заказ остаётся как был.
--
-- Пишет колонку только сервер (hideOrderHistoryAction, серверным ключом и
-- строго по заказам вошедшего пользователя) — в grant update для
-- authenticated она намеренно не добавлена.
--
-- Порядок выкатки любой: без колонки история показывается, просто без кнопок
-- удаления. Идемпотентно: можно запускать повторно.

alter table orders add column if not exists hidden_by_customer_at timestamptz;
create index if not exists orders_customer_history_idx
  on orders (customer_id, created_at desc) where hidden_by_customer_at is null;

-- Возвраты заказов и шаг «заменить / прибавить» после Excel-импорта.
--
-- 1. Возврат товара по заказу.
--    Вернуть можно только то, что уже списано со склада (заказ отправлен —
--    orders.stock_deducted_at заполнен). Возврат прибавляет количество обратно
--    к общему остатку товара и к остатку склада, с которого товар уходил
--    (orders.warehouse_id), и записывается в order_returns.
--    Строка заказа не удаляется и не меняет количество: в ней растёт
--    returned_quantity, а сумма заказа считается за вычетом возвращённого.
--    Всё делает одна функция return_order_lines в одной транзакции: либо
--    возвращаются все выбранные позиции, либо ни одна (и двойной клик не
--    вернёт товар дважды — строка заказа блокируется на время возврата).
--
-- 2. import_runs.merged_at — время, когда к импорту применили шаг «заменить /
--    прибавить» для уже существующих товаров. Откат импорта считает товар
--    «правленым вручную», если он изменён позже записи импорта; изменения
--    этого шага — часть импорта, поэтому граница сдвигается на merged_at.
--
-- Порядок выкатки: сначала этот SQL, потом код. Код без SQL возвраты не
-- покажет (кнопки возврата не будет), остальное работает как раньше.
-- Идемпотентно: можно запускать повторно.

alter table orders add column if not exists returned_quantity int not null default 0;

do $$ begin
  alter table orders add constraint orders_returned_quantity_check
    check (returned_quantity >= 0 and returned_quantity <= quantity);
exception
  when duplicate_object then null;
end $$;

create table if not exists order_returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  order_number int not null,
  product_id uuid references products(id) on delete set null,
  warehouse_id uuid references warehouses(id) on delete set null,
  quantity int not null check (quantity > 0),
  reason text,
  staff_id uuid,
  staff_name text,
  created_at timestamptz not null default now()
);
create index if not exists order_returns_order_idx on order_returns (order_id);
create index if not exists order_returns_number_idx on order_returns (order_number, created_at desc);

alter table order_returns enable row level security;
drop policy if exists "admin_read_order_returns" on order_returns;
create policy "admin_read_order_returns" on order_returns for select
  to authenticated using (is_admin());

-- p_items: [{"order_id": "<uuid>", "quantity": 2}, ...]
-- Возвращает, сколько штук вернулось всего. Любая ошибка (позиция не
-- отправлена, возвращают больше, чем осталось) отменяет весь возврат.
create or replace function return_order_lines(
  p_items jsonb,
  p_reason text,
  p_staff_id uuid,
  p_staff_name text
) returns int
language plpgsql
set search_path = public
as $$
declare
  item jsonb;
  line record;
  qty int;
  total int := 0;
begin
  for item in select * from jsonb_array_elements(p_items) loop
    qty := (item->>'quantity')::int;
    if qty is null or qty < 1 then
      raise exception 'invalid_quantity';
    end if;

    select id, order_number, product_id, warehouse_id, quantity, returned_quantity,
           status, stock_deducted_at
      into line
      from orders
     where id = (item->>'order_id')::uuid
       for update;

    if not found then
      raise exception 'order_not_found';
    end if;
    if line.stock_deducted_at is null or line.status = 'cancelled' then
      raise exception 'not_shipped';
    end if;
    if qty > line.quantity - line.returned_quantity then
      raise exception 'return_exceeds';
    end if;

    update orders set returned_quantity = returned_quantity + qty where id = line.id;

    if line.product_id is not null then
      update products set stock = stock + qty where id = line.product_id;
      -- Склад: только если строка остатка есть — так же, как при списании
      -- (списывалось тоже только с существующей строки).
      if line.warehouse_id is not null then
        update warehouse_stock set quantity = quantity + qty
         where warehouse_id = line.warehouse_id and product_id = line.product_id;
      end if;
    end if;

    insert into order_returns (order_id, order_number, product_id, warehouse_id, quantity, reason, staff_id, staff_name)
    values (line.id, line.order_number, line.product_id, line.warehouse_id, qty,
            nullif(trim(coalesce(p_reason, '')), ''), p_staff_id, p_staff_name);

    total := total + qty;
  end loop;
  return total;
end;
$$;

-- Вызывает только сервер (серверным ключом, после проверки, что это админ).
revoke execute on function return_order_lines(jsonb, text, uuid, text) from public, anon, authenticated;
grant execute on function return_order_lines(jsonb, text, uuid, text) to service_role;

alter table import_runs add column if not exists merged_at timestamptz;

-- Резерв товара под оформленные, но ещё не отправленные заказы.
--
-- Остаток (products.stock) по-прежнему списывается только при отправке
-- заказа. Но пока заказ собирают, его товар уже занят: на складе 25 шт,
-- первый покупатель заказал 20 — второму доступно только 5, хотя остаток
-- всё ещё 25.
--
-- Зарезервировано = сумма количества по строкам заказов, которые
--   - не отменены (status <> 'cancelled'),
--   - ещё не списаны со склада (stock_deducted_at is null — не отправлены).
-- Доступно = остаток − зарезервировано (не меньше нуля).
--
-- 1. reserved_stock() — резерв по товарам, у которых он есть (их единицы).
--    Витрина вычитает его из остатка: покупатель видит и может положить в
--    корзину только доступное.
-- 2. Триггер на orders — страховка в самой базе: строка заказа, для которой
--    доступного не хватает, не вставится (и количество в неотправленном
--    заказе не увеличится сверх доступного). Товар блокируется на время
--    проверки, так что два одновременных оформления не возьмут одно и то же.
--    Уже существующие заказы не проверяются: их можно двигать, уменьшать и
--    отправлять как раньше.
--
-- Порядок выкатки любой: без этого SQL витрина показывает полный остаток,
-- как раньше. Идемпотентно: можно запускать повторно.

create index if not exists orders_open_reservations_idx
  on orders (product_id)
  where stock_deducted_at is null and status <> 'cancelled';

-- Только суммы по товарам — чужие заказы отсюда не видны.
create or replace function reserved_stock()
returns table (product_id uuid, reserved int)
language sql
stable
security definer
set search_path = public
as $$
  select o.product_id, sum(o.quantity)::int as reserved
    from orders o
   where o.product_id is not null
     and o.stock_deducted_at is null
     and o.status <> 'cancelled'
   group by o.product_id
$$;

revoke execute on function reserved_stock() from public, anon;
grant execute on function reserved_stock() to authenticated, service_role;

create or replace function check_order_available_stock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  current_stock int;
  reserved_by_others int;
begin
  -- Не резервирует: без товара, отменённая или уже списанная строка.
  if new.product_id is null or new.status = 'cancelled' or new.stock_deducted_at is not null then
    return new;
  end if;
  -- Правка без увеличения (тот же товар, количество не выросло) — не проверяем,
  -- чтобы старые заказы можно было двигать и уменьшать как раньше.
  if tg_op = 'UPDATE'
     and old.product_id is not distinct from new.product_id
     and new.quantity <= old.quantity then
    return new;
  end if;

  select stock into current_stock from products where id = new.product_id for update;
  if not found then
    return new;
  end if;

  select coalesce(sum(quantity), 0) into reserved_by_others
    from orders
   where product_id = new.product_id
     and id <> new.id
     and stock_deducted_at is null
     and status <> 'cancelled';

  if new.quantity > greatest(0, current_stock - reserved_by_others) then
    raise exception 'insufficient_stock';
  end if;
  return new;
end;
$$;

drop trigger if exists orders_check_available_stock on orders;
create trigger orders_check_available_stock
  before insert or update of quantity, product_id on orders
  for each row execute function check_order_available_stock();

-- Избранное: покупатель отмечает товар сердечком и узнаёт о каждом новом
-- поступлении — не только когда товар появился после нуля.
--
-- restocked_at    — когда остаток товара последний раз вырос. Ставит триггер
--                   на products, поэтому учитывается любой способ пополнения:
--                   форма товара, Excel-импорт, возврат по заказу.
-- restock_seen_at — когда покупатель впервые увидел это поступление на
--                   странице избранного. Метка «NEW» горит до просмотра и ещё
--                   24 часа после (src/lib/restock.ts). Новое поступление
--                   сбрасывает просмотр, и метка загорается снова.
--
-- Порядок выкатки любой: без этого SQL сердечек на сайте просто нет.
-- Идемпотентно: можно запускать повторно.

create table if not exists favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  restocked_at timestamptz,
  restock_seen_at timestamptz,
  primary key (user_id, product_id)
);
-- Триггер ищет избранное по товару.
create index if not exists favorites_product_idx on favorites (product_id);

alter table favorites enable row level security;
drop policy if exists "own_favorites" on favorites;
create policy "own_favorites" on favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on favorites from anon, authenticated;
grant select, insert, delete on favorites to authenticated;
-- Из браузерной сессии меняется только отметка о просмотре.
grant update (restock_seen_at) on favorites to authenticated;
grant all on favorites to service_role;

-- security definer: остаток меняет админ, а строки избранного принадлежат
-- покупателям, и политика own_favorites их ему не отдаёт.
create or replace function mark_favorites_restocked()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update favorites
     set restocked_at = now(), restock_seen_at = null
   where product_id = new.id;
  return null;
end;
$$;

revoke execute on function mark_favorites_restocked() from public, anon, authenticated;

drop trigger if exists products_mark_favorites_restocked on products;
create trigger products_mark_favorites_restocked
  after update of stock on products
  for each row
  when (new.stock > greatest(old.stock, 0))
  execute function mark_favorites_restocked();
