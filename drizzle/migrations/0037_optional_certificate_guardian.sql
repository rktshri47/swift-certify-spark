ALTER TABLE public.participants ADD COLUMN guardian_name text;
ALTER TABLE public.participants ADD CONSTRAINT participants_guardian_name_length CHECK (guardian_name IS NULL OR char_length(guardian_name) <= 120);
COMMENT ON COLUMN public.participants.guardian_name IS 'Optional father or guardian name for certificate wording; no gender or relationship inference.';