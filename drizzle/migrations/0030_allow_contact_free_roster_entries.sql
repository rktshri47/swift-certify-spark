ALTER TABLE public.participants DROP CONSTRAINT participants_event_id_mobile_number_key;
CREATE UNIQUE INDEX participants_event_id_mobile_number_key ON public.participants (event_id, mobile_number) WHERE mobile_number <> '';
COMMENT ON INDEX public.participants_event_id_mobile_number_key IS 'Real mobile numbers remain unique per event; empty organizer-entered contacts are not identities.';