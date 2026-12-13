create or replace function public.event_report_collectors(_event_id uuid, _user_ids uuid[])
returns table (user_id uuid, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.email::text
  from auth.users u
  where u.id = any(_user_ids[1:50])
    and exists (
      select 1 from public.participants p
      where p.event_id = _event_id and p.payment_collected_by = u.id
    )
$$;

revoke execute on function public.event_report_collectors(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.event_report_collectors(uuid, uuid[]) to service_role;