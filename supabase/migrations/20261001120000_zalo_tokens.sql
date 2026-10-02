-- Token Zalo OA: access token chỉ sống ~1 giờ, refresh token dùng được một lần rồi Zalo cấp cái mới → phải lưu lại ở database mỗi lần làm mới.
-- zalo_tokens bật RLS và KHÔNG có policy; chỉ máy chủ (kèm AUTH_SERVER_SECRET) đọc/ghi được.

create table public.zalo_tokens (
  id            boolean primary key default true check (id),   -- chỉ một dòng
  access_token  text not null,
  refresh_token text not null,
  expires_at    timestamptz not null,
  updated_at    timestamptz not null default now()
);
alter table public.zalo_tokens enable row level security;

create function public.system_zalo_token_get(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select jsonb_build_object('access_token', access_token, 'refresh_token', refresh_token, 'expires_at', expires_at) from public.zalo_tokens where id);
end;
$$;

create function public.system_zalo_token_set(p_secret text, p_access text, p_refresh text, p_expires_at timestamptz) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.zalo_tokens (id, access_token, refresh_token, expires_at) values (true, p_access, p_refresh, p_expires_at)
  on conflict (id) do update set access_token = excluded.access_token, refresh_token = excluded.refresh_token, expires_at = excluded.expires_at, updated_at = now();
end;
$$;

revoke execute on function public.system_zalo_token_get(text), public.system_zalo_token_set(text, text, text, timestamptz) from public;
grant execute on function public.system_zalo_token_get(text), public.system_zalo_token_set(text, text, text, timestamptz) to anon, authenticated;

-- Thông tin đơn cho thông báo: thêm target_id (id lịch / quà) để gửi Zalo xác nhận lịch khi đơn đặt lịch được thanh toán.
create or replace function public.system_payment_info(p_secret text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'id', p.id, 'code', p.code, 'kind', p.kind, 'target_id', p.target_id, 'title', p.title, 'amount', p.amount, 'method', p.method, 'status', p.status, 'paid_at', p.paid_at,
      'payer_name', coalesce(p.payer_name, u.display_name), 'payer_phone', p.payer_phone,
      'email', coalesce(u.email, b.email),
      'plan_name', pl.name, 'plan_expires_at', u.plan_expires_at, 'refund_note', p.refund_note)
    from public.payments p
    left join public.users u on u.id = p.user_id
    left join public.bookings b on p.kind = 'booking' and b.id = p.target_id
    left join public.plans pl on p.kind = 'plan' and pl.slug = p.item_slug
    where p.id = p_id
  );
end;
$$;
