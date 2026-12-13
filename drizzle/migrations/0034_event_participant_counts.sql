create or replace function public.event_participant_counts(_event_ids uuid[])
returns table (event_id uuid, registrations bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select p.event_id, count(*)::bigint
  from public.participants p
  where p.event_id = any(_event_ids)
  group by p.event_id
$$;

revoke execute on function public.event_participant_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.event_participant_counts(uuid[]) to service_role;