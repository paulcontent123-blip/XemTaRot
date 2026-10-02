-- Kho gói của người dùng: mua gói mới khi đang có gói trả phí khác còn hạn → gói mới được CẤT vào kho (chưa mất gì), khách tự chọn lúc nào dùng.
--   • Chưa có gói trả phí đang chạy → gói vừa mua được kích hoạt ngay.
--   • Đang chạy cùng gói đó → gia hạn: cộng dồn thời hạn (không cần chọn).
--   • Đang chạy gói khác → vào kho (status 'stored').
-- Khách bấm «Dùng gói này»: gói đang chạy được TẠM DỪNG và giữ lại phần thời gian còn lại (quay về kho), gói chọn bắt đầu chạy.
-- users.plan_slug / plan_expires_at vẫn là «gói đang chạy» (nguồn đọc của AI, trang tài khoản…), luôn được đồng bộ từ user_plans.
-- Trạng thái: stored (trong kho, remaining = thời hạn còn lại) · active (đang chạy, expires_at) · ended (hết hạn / hoàn tiền / bị thay) · merged (đã cộng vào gói đang chạy khi gia hạn, để hoàn tiền biết trừ lại).
-- user_plans bật RLS và KHÔNG có policy: chỉ đọc/ghi qua các hàm security definer.

create table public.user_plans (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  plan_slug    text not null references public.plans (slug) on update cascade,
  status       text not null check (status in ('stored', 'active', 'ended', 'merged')),
  remaining    interval not null,                 -- thời hạn của gói (stored: còn lại; merged: phần đã cộng thêm)
  expires_at   timestamptz,                       -- chỉ khi active; null = không hết hạn (admin cấp)
  payment_id   uuid references public.payments (id) on delete set null,
  source       text not null default 'purchase' check (source in ('purchase', 'admin')),
  created_at   timestamptz not null default now(),
  activated_at timestamptz
);
create unique index user_plans_one_active on public.user_plans (user_id) where status = 'active';
create index user_plans_user_idx on public.user_plans (user_id, created_at desc);
create index user_plans_payment_idx on public.user_plans (payment_id) where payment_id is not null;
alter table public.user_plans enable row level security;

-- Dữ liệu cũ: gói trả phí đang chạy trong users → một dòng active.
insert into public.user_plans (user_id, plan_slug, status, remaining, expires_at, source, activated_at)
select u.id, u.plan_slug, 'active', coalesce(u.plan_expires_at - now(), interval '1 month'), u.plan_expires_at,
       case when u.plan_expires_at is null then 'admin' else 'purchase' end, now()
from public.users u
where u.plan_slug not in (select slug from public.plans where is_default) and (u.plan_expires_at is null or u.plan_expires_at > now());

/** Đồng bộ users.plan_slug / plan_expires_at từ gói đang chạy (kết thúc gói đã quá hạn; không còn gói chạy → gói mặc định). */
create function public._plan_sync(p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_a   public.user_plans;
  v_def text;
begin
  update public.user_plans set status = 'ended' where user_id = p_user and status = 'active' and expires_at is not null and expires_at <= now();
  select * into v_a from public.user_plans where user_id = p_user and status = 'active';
  select slug into v_def from public.plans where is_default limit 1;
  if v_a.id is null then
    update public.users set plan_slug = v_def, plan_expires_at = null, expiry_reminded_for = null where id = p_user and (plan_slug <> v_def or plan_expires_at is not null);
  else
    update public.users set plan_slug = v_a.plan_slug, plan_expires_at = v_a.expires_at where id = p_user;
  end if;
end;
$$;

-- ── Thanh toán gói: kích hoạt / gia hạn / cất vào kho ──
create or replace function public._payment_mark_paid(p_id uuid, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p      public.payments;
  v_plan   public.plans;
  v_act    public.user_plans;
  v_iv     interval;
  v_result text := null;
begin
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;

  if v_p.kind = 'plan' then
    select * into v_plan from public.plans where slug = v_p.item_slug;
    v_iv := case v_plan.period when 'year' then interval '1 year' else interval '1 month' end;
    perform public._plan_sync(v_p.user_id);
    select * into v_act from public.user_plans where user_id = v_p.user_id and status = 'active' for update;

    if v_act.id is null then
      insert into public.user_plans (user_id, plan_slug, status, remaining, expires_at, payment_id, activated_at)
      values (v_p.user_id, v_p.item_slug, 'active', v_iv, now() + v_iv, p_id, now());
      v_result := 'activated';
    elsif v_act.plan_slug = v_p.item_slug and v_act.expires_at is not null then
      update public.user_plans set expires_at = expires_at + v_iv where id = v_act.id;
      insert into public.user_plans (user_id, plan_slug, status, remaining, payment_id) values (v_p.user_id, v_p.item_slug, 'merged', v_iv, p_id);
      v_result := 'extended';
    else
      insert into public.user_plans (user_id, plan_slug, status, remaining, payment_id) values (v_p.user_id, v_p.item_slug, 'stored', v_iv, p_id);
      v_result := 'stored';
    end if;
    perform public._plan_sync(v_p.user_id);
  elsif v_p.kind = 'booking' then
    update public.bookings set status = 'confirmed' where id = v_p.target_id and status = 'pending';
  elsif v_p.kind = 'gift' then
    perform public._gift_issue(v_p.target_id);
  end if;

  update public.payments set status = 'paid', paid_at = now(), admin_note = nullif(btrim(coalesce(p_note, '')), '') where id = p_id;
  return jsonb_build_object('ok', true, 'kind', v_p.kind, 'target_id', v_p.target_id, 'payment_id', p_id, 'plan_result', v_result);
end;
$$;

-- ── Hoàn tiền gói: gỡ gói khỏi kho / ngừng gói đang chạy / trừ lại phần đã cộng khi gia hạn ──
create or replace function public.admin_payment_refund(p_token text, p_id uuid, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p     public.payments;
  v_note  text := btrim(coalesce(p_note, ''));
  v_up    public.user_plans;
  v_found boolean := false;
begin
  perform public._require_admin(p_token);
  if length(v_note) < 3 then return jsonb_build_object('error', 'note'); end if;
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'paid' then return jsonb_build_object('error', 'state'); end if;

  if v_p.kind = 'plan' then
    for v_up in select * from public.user_plans where payment_id = p_id and status <> 'ended' for update loop
      v_found := true;
      if v_up.status = 'merged' then
        update public.user_plans set expires_at = expires_at - v_up.remaining
        where user_id = v_p.user_id and status = 'active' and plan_slug = v_up.plan_slug and expires_at is not null;
      end if;
      update public.user_plans set status = 'ended', expires_at = case when status = 'active' then now() else expires_at end where id = v_up.id;
    end loop;
    if not v_found then  -- đơn trả trước khi có kho gói: ngừng gói đang chạy cùng loại
      update public.user_plans set status = 'ended', expires_at = now() where user_id = v_p.user_id and status = 'active' and plan_slug = v_p.item_slug;
    end if;
    perform public._plan_sync(v_p.user_id);
    update public.users set expiry_reminded_for = null where id = v_p.user_id;
  elsif v_p.kind = 'booking' then
    if exists (select 1 from public.bookings where id = v_p.target_id and status = 'done') then return jsonb_build_object('error', 'used'); end if;
    delete from public.booked_slots where booking_id = v_p.target_id;
    update public.bookings set status = 'cancelled',
      admin_note = left(btrim(coalesce(admin_note, '') || E'\n[Đã hoàn tiền đơn ' || v_p.code || ']', E' \n'), 2000)
    where id = v_p.target_id and status <> 'cancelled';
  elsif v_p.kind = 'gift' then
    if exists (select 1 from public.gifts where id = v_p.target_id and sessions_used > 0) then return jsonb_build_object('error', 'used'); end if;
    update public.gifts set status = 'cancelled' where id = v_p.target_id;
  end if;

  update public.payments set status = 'refunded', refunded_at = now(), refund_note = left(v_note, 500) where id = p_id;
  return jsonb_build_object('ok', true, 'kind', v_p.kind, 'target_id', v_p.target_id, 'payment_id', p_id);
end;
$$;

-- ── Admin cấp gói tay: thay gói đang chạy (gói trong kho giữ nguyên) ──
create or replace function public.admin_user_set_plan(p_token text, p_id uuid, p_plan text, p_expires timestamptz) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_def text;
begin
  perform public._require_admin(p_token);
  if not exists (select 1 from public.plans where slug = p_plan) then return jsonb_build_object('error', 'invalid'); end if;
  if not exists (select 1 from public.users where id = p_id) then return jsonb_build_object('error', 'not_found'); end if;
  select slug into v_def from public.plans where is_default limit 1;
  update public.user_plans set status = 'ended', expires_at = now() where user_id = p_id and status = 'active';
  if p_plan <> v_def then
    insert into public.user_plans (user_id, plan_slug, status, remaining, expires_at, source, activated_at)
    values (p_id, p_plan, 'active', coalesce(p_expires - now(), interval '1 month'), p_expires, 'admin', now());
  end if;
  perform public._plan_sync(p_id);
  update public.users set expiry_reminded_for = null where id = p_id;
  return jsonb_build_object('ok', true);
end;
$$;

-- ── Khách: xem kho gói + chọn dùng ──
/** { active: {id, plan_slug, name, expires_at} | null, stored: [{id, plan_slug, name, days, created_at}] } */
create function public.app_my_plans(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (public.app_session(p_token) ->> 'id')::uuid;
begin
  if v_uid is null then return null; end if;
  perform public._plan_sync(v_uid);
  return jsonb_build_object(
    'active', (select jsonb_build_object('id', up.id, 'plan_slug', up.plan_slug, 'name', p.name, 'expires_at', up.expires_at)
               from public.user_plans up join public.plans p on p.slug = up.plan_slug where up.user_id = v_uid and up.status = 'active'),
    'stored', coalesce((select jsonb_agg(jsonb_build_object('id', up.id, 'plan_slug', up.plan_slug, 'name', p.name,
                          'days', ceil(extract(epoch from up.remaining) / 86400)::int, 'created_at', up.created_at) order by up.created_at)
                        from public.user_plans up join public.plans p on p.slug = up.plan_slug where up.user_id = v_uid and up.status = 'stored'), '[]'::jsonb));
end;
$$;

/**
 * Chọn dùng một gói trong kho. Gói đang chạy (nếu có) được tạm dừng và giữ lại phần thời gian còn lại.
 * Trả về { ok: true } hoặc { error: 'login' | 'not_found' | 'locked' (gói đang chạy do quản trị cấp, không giới hạn thời gian) }.
 */
create function public.app_activate_plan(p_token text, p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (public.app_session(p_token) ->> 'id')::uuid;
  v_x   public.user_plans;
  v_a   public.user_plans;
begin
  if v_uid is null then return jsonb_build_object('error', 'login'); end if;
  perform public._plan_sync(v_uid);
  select * into v_x from public.user_plans where id = p_id and user_id = v_uid and status = 'stored' for update;
  if v_x.id is null then return jsonb_build_object('error', 'not_found'); end if;
  select * into v_a from public.user_plans where user_id = v_uid and status = 'active' for update;
  if v_a.id is not null then
    if v_a.expires_at is null then return jsonb_build_object('error', 'locked'); end if;
    update public.user_plans set status = 'stored', remaining = greatest(v_a.expires_at - now(), interval '0'), expires_at = null where id = v_a.id;
  end if;
  update public.user_plans set status = 'active', expires_at = now() + v_x.remaining, activated_at = now() where id = p_id;
  perform public._plan_sync(v_uid);
  return jsonb_build_object('ok', true);
end;
$$;

-- ── Email xác nhận: biết gói được cất vào kho hay kích hoạt ngay ──
create or replace function public.system_payment_info(p_secret text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public._server_ok(p_secret) then raise exception 'forbidden' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'id', p.id, 'code', p.code, 'kind', p.kind, 'target_id', p.target_id, 'title', p.title, 'amount', p.amount, 'method', p.method, 'status', p.status, 'paid_at', p.paid_at,
      'payer_name', coalesce(p.payer_name, u.display_name), 'payer_phone', p.payer_phone,
      'email', coalesce(u.email, b.email),
      'plan_name', pl.name, 'plan_expires_at', u.plan_expires_at, 'refund_note', p.refund_note,
      'plan_stored', exists (select 1 from public.user_plans up where up.payment_id = p.id and up.status = 'stored'))
    from public.payments p
    left join public.users u on u.id = p.user_id
    left join public.bookings b on p.kind = 'booking' and b.id = p.target_id
    left join public.plans pl on p.kind = 'plan' and pl.slug = p.item_slug
    where p.id = p_id
  );
end;
$$;

revoke execute on function public._plan_sync(uuid) from public, anon, authenticated;
revoke execute on function public.app_my_plans(text), public.app_activate_plan(text, uuid) from public;
grant execute on function public.app_my_plans(text), public.app_activate_plan(text, uuid) to anon, authenticated;
