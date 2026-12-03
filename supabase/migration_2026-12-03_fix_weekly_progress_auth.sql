-- Hotfix: client_weekly_progress leaked health data to anon (auth.uid() NULL made the check NULL -> skipped). Idempotent. Run in Supabase SQL editor.
create or replace function public.client_weekly_progress(p_client uuid, p_weeks int default 8)
returns table (week_start date, avg_calories numeric, logged_days int, avg_weight_kg numeric, water_ml_per_day numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  if p_client is distinct from auth.uid() then
    if not exists (select 1 from public.dietitian_clients c where c.client_id = p_client and c.dietitian_id = auth.uid() and c.status = 'approved')
       or not public.has_consent(p_client, 'health_data') then
      raise exception 'not allowed';
    end if;
  end if;
  return query
  with wk as (select (date_trunc('week', current_date) - (g * 7) * interval '1 day')::date as ws from generate_series(0, least(greatest(p_weeks,1),26) - 1) g),
  cal as (select date_trunc('week', log_date)::date ws, log_date, sum(calories) cals from public.daily_nutrition_logs where user_id = p_client group by 1,2),
  w as (select date_trunc('week', date)::date ws, avg(weight_kg) wt from public.body_measurements where user_id = p_client and weight_kg is not null group by 1),
  wa as (select date_trunc('week', log_date)::date ws, sum(amount_ml)::numeric / 7 ml from public.water_logs where user_id = p_client group by 1)
  select wk.ws,
         (select round(avg(cals),0) from cal where cal.ws = wk.ws),
         (select count(*)::int from cal where cal.ws = wk.ws),
         (select round(wt,1) from w where w.ws = wk.ws),
         (select round(ml,0) from wa where wa.ws = wk.ws)
  from wk order by wk.ws;
end $$;
revoke execute on function public.client_weekly_progress(uuid,int) from public, anon;
grant execute on function public.client_weekly_progress(uuid,int) to authenticated;
