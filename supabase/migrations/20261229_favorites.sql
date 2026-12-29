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
