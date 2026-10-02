-- Gửi thiệp quà tặng tự động (email qua Resend, Zalo ZNS chuẩn bị sẵn): ghi lại kết quả gửi để admin theo dõi.
alter table public.gifts
  add column email_sent_at timestamptz,
  add column email_error   text check (length(email_error) <= 300),
  add column zalo_sent_at  timestamptz,
  add column zalo_error    text check (length(zalo_error) <= 300);

/** Ghi kết quả gửi thiệp một kênh ('email' | 'zalo'). Gửi thành công mà quà đang "Đã có mã" → chuyển "Đã gửi thiệp". */
create function public.admin_gift_notify_result(p_token text, p_id uuid, p_channel text, p_ok boolean, p_error text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_g public.gifts;
begin
  perform public._require_admin(p_token);
  select * into v_g from public.gifts where id = p_id for update;
  if v_g.id is null or p_channel not in ('email', 'zalo') then return jsonb_build_object('error', 'invalid'); end if;

  if p_channel = 'email' then
    update public.gifts set email_sent_at = case when p_ok then now() else email_sent_at end,
                            email_error = case when p_ok then null else left(coalesce(p_error, 'Lỗi không rõ'), 300) end where id = p_id;
  else
    update public.gifts set zalo_sent_at = case when p_ok then now() else zalo_sent_at end,
                            zalo_error = case when p_ok then null else left(coalesce(p_error, 'Lỗi không rõ'), 300) end where id = p_id;
  end if;

  if p_ok and v_g.status = 'issued' then
    update public.gifts set status = 'sent', sent_at = coalesce(sent_at, now()) where id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- admin_payment_set_status: như bản trước, kết quả thêm kind + target_id để server biết đơn quà nào vừa được xác nhận (để gửi thiệp).
create or replace function public.admin_payment_set_status(p_token text, p_id uuid, p_status text, p_note text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_p    public.payments;
  v_plan public.plans;
begin
  perform public._require_admin(p_token);
  select * into v_p from public.payments where id = p_id for update;
  if v_p.id is null or p_status not in ('paid', 'cancelled') then return jsonb_build_object('error', 'invalid'); end if;
  if v_p.status <> 'pending' then return jsonb_build_object('error', 'state'); end if;
  if p_status = 'paid' and v_p.customer_confirmed_at is null then return jsonb_build_object('error', 'unconfirmed'); end if;

  if p_status = 'paid' then
    if v_p.kind = 'plan' then
      select * into v_plan from public.plans where slug = v_p.item_slug;
      update public.users set
        plan_slug = v_p.item_slug,
        plan_expires_at = case when plan_slug = v_p.item_slug then greatest(coalesce(plan_expires_at, now()), now()) else now() end
                          + case v_plan.period when 'year' then interval '1 year' else interval '1 month' end
      where id = v_p.user_id;
    elsif v_p.kind = 'booking' then
      update public.bookings set status = 'confirmed' where id = v_p.target_id and status = 'pending';
    elsif v_p.kind = 'gift' then
      perform public._gift_issue(v_p.target_id);
    end if;
  end if;

  update public.payments set status = p_status, admin_note = nullif(btrim(coalesce(p_note, '')), ''),
    paid_at = case when p_status = 'paid' then now() end
  where id = p_id;
  return jsonb_build_object('ok', true, 'kind', v_p.kind, 'target_id', v_p.target_id);
end;
$$;

revoke execute on function public.admin_gift_notify_result(text, uuid, text, boolean, text) from public;
grant execute on function public.admin_gift_notify_result(text, uuid, text, boolean, text) to anon, authenticated;
