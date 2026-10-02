-- Quà tặng E-Voucher (TechSpec 3.1 "Quà Tặng"): khách gửi yêu cầu tặng quà, admin xác nhận thu tiền rồi gửi thiệp + mã (chưa có thanh toán online).
-- Bảng gifts bật RLS và KHÔNG có policy: chỉ đọc/ghi qua hàm security definer.

alter table public.gift_packages add column slug text unique, add column price int check (price >= 0);
update public.gift_packages set slug = 'gift-healing',    price = 350000 where name = 'Gift · Healing';
update public.gift_packages set slug = 'gift-tieu-chuan', price = 199000 where name = 'Gift · Tiêu Chuẩn';
update public.gift_packages set slug = 'gift-vip-bundle', price = 499000 where name = 'Gift · VIP Bundle';
alter table public.gift_packages alter column slug set not null, alter column price set not null;

create table public.gifts (
  id              uuid primary key default gen_random_uuid(),
  package_slug    text not null references public.gift_packages (slug) on update cascade,
  amount          int not null check (amount >= 0),                            -- giá gói tại thời điểm đặt
  sender_name     text not null check (length(sender_name) between 2 and 100),
  sender_phone    text not null check (sender_phone ~ '^\+?\d{9,12}$'),
  recipient_name  text check (length(recipient_name) <= 100),
  recipient_zalo  text check (recipient_zalo ~ '^\+?\d{9,12}$'),
  recipient_email text check (recipient_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(recipient_email) <= 254),
  message         text check (length(message) <= 500),
  voucher_code    text unique,
  status          text not null default 'pending' check (status in ('pending', 'sent', 'redeemed', 'cancelled')),
  admin_note      text check (length(admin_note) <= 2000),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (recipient_zalo is not null or recipient_email is not null)
);
create trigger gifts_updated_at before update on public.gifts for each row execute function public.set_updated_at();
create index gifts_status_created_idx on public.gifts (status, created_at desc);
create index gifts_sender_idx on public.gifts (sender_phone, created_at desc);
alter table public.gifts enable row level security;

/** Gửi yêu cầu tặng quà. Trả về { id } hoặc { error: 'invalid' | 'rate' }. */
create function public.app_create_gift(
  p_package text, p_sender_name text, p_sender_phone text, p_recipient_name text, p_recipient_zalo text, p_recipient_email text, p_message text
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_pkg   public.gift_packages;
  v_phone text := regexp_replace(coalesce(p_sender_phone, ''), '[\s.\-()]', '', 'g');
  v_zalo  text := nullif(regexp_replace(coalesce(p_recipient_zalo, ''), '[\s.\-()]', '', 'g'), '');
  v_email text := nullif(lower(btrim(coalesce(p_recipient_email, ''))), '');
  v_name  text := btrim(coalesce(p_sender_name, ''));
  v_id    uuid;
begin
  select * into v_pkg from public.gift_packages where slug = p_package and is_active;
  if v_pkg.slug is null
     or length(v_name) < 2 or length(v_name) > 100
     or v_phone !~ '^\+?\d{9,12}$'
     or (v_zalo is null and v_email is null)
     or (v_zalo is not null and v_zalo !~ '^\+?\d{9,12}$')
     or (v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254))
     or length(coalesce(p_recipient_name, '')) > 100
     or length(coalesce(p_message, '')) > 500 then
    return jsonb_build_object('error', 'invalid');
  end if;
  if (select count(*) from public.gifts where sender_phone = v_phone and status <> 'cancelled' and created_at > now() - interval '24 hours') >= 3 then
    return jsonb_build_object('error', 'rate');
  end if;

  insert into public.gifts (package_slug, amount, sender_name, sender_phone, recipient_name, recipient_zalo, recipient_email, message)
  values (p_package, v_pkg.price, v_name, v_phone, nullif(btrim(coalesce(p_recipient_name, '')), ''), v_zalo, v_email, nullif(btrim(coalesce(p_message, '')), ''))
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- ── Quản trị (chỉ admin) ──────────────────────────────────────
create function public.admin_gift_list(p_token text, p_q text, p_status text, p_limit int, p_offset int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q    text := nullif(btrim(coalesce(p_q, '')), '');
  v_like text;
  v_res  jsonb;
begin
  perform public._require_admin(p_token);
  v_like := '%' || replace(replace(replace(coalesce(v_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with base as (
    select g.*, p.name as package_name from public.gifts g join public.gift_packages p on p.slug = g.package_slug
    where v_q is null or g.sender_name ilike v_like or g.sender_phone ilike v_like or coalesce(g.recipient_name, '') ilike v_like
       or coalesce(g.recipient_zalo, '') ilike v_like or coalesce(g.recipient_email, '') ilike v_like or coalesce(g.voucher_code, '') ilike v_like
  ), page as (
    select * from base where p_status is null or status = p_status
    order by created_at desc limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
  )
  select jsonb_build_object(
    'total',  (select count(*) from base where p_status is null or status = p_status),
    'counts', jsonb_build_object('all', (select count(*) from base), 'pending', (select count(*) from base where status = 'pending'),
                'sent', (select count(*) from base where status = 'sent'), 'redeemed', (select count(*) from base where status = 'redeemed'),
                'cancelled', (select count(*) from base where status = 'cancelled')),
    'rows',   coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at desc) from page p), '[]'::jsonb)
  ) into v_res;
  return v_res;
end;
$$;

create function public.admin_gift_get(p_token text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  return (select to_jsonb(g) || jsonb_build_object('package_name', p.name) from public.gifts g join public.gift_packages p on p.slug = g.package_slug where g.id = p_id);
end;
$$;

/** Đổi trạng thái / ghi chú. Chuyển sang 'sent' hoặc 'redeemed' mà chưa có mã thì tự sinh mã kích hoạt (XT-XXXX-XXXX). */
create function public.admin_gift_update(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_g     public.gifts;
  v_code  text;
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  perform public._require_admin(p_token);
  select * into v_g from public.gifts where id = p_id for update;
  if v_g.id is null or p_status not in ('pending', 'sent', 'redeemed', 'cancelled') then
    return jsonb_build_object('error', 'invalid');
  end if;

  v_code := v_g.voucher_code;
  if v_code is null and p_status in ('sent', 'redeemed') then
    loop
      v_code := 'XT-' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '') from generate_series(1, 4))
                || '-' || (select string_agg(substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1), '') from generate_series(1, 4));
      exit when not exists (select 1 from public.gifts where voucher_code = v_code);
    end loop;
  end if;

  update public.gifts set status = p_status, voucher_code = v_code, admin_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  return jsonb_build_object('ok', true, 'voucher_code', v_code);
end;
$$;

create function public.admin_gift_delete(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform public._require_admin(p_token);
  delete from public.gifts where id = p_id;
end;
$$;

revoke execute on function
  public.app_create_gift(text, text, text, text, text, text, text), public.admin_gift_list(text, text, text, int, int), public.admin_gift_get(text, uuid),
  public.admin_gift_update(text, uuid, text, text), public.admin_gift_delete(text, uuid) from public;
grant execute on function
  public.app_create_gift(text, text, text, text, text, text, text), public.admin_gift_list(text, text, text, int, int), public.admin_gift_get(text, uuid),
  public.admin_gift_update(text, uuid, text, text), public.admin_gift_delete(text, uuid) to anon, authenticated;
