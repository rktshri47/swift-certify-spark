-- Events may only be created through the server (which enforces pilot / Event Pass limits).
DROP POLICY IF EXISTS "Managers create events" ON public.events;
REVOKE INSERT ON public.events FROM authenticated, anon;

-- Attendee records (check-in, fee and payment status) may only change through the server.
DROP POLICY IF EXISTS "Event staff update checkins" ON public.participants;
REVOKE UPDATE ON public.participants FROM authenticated, anon;