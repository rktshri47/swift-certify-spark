ALTER TABLE public.events ADD COLUMN certificate_only boolean NOT NULL DEFAULT false;
ALTER TABLE public.events ADD CONSTRAINT events_certificate_only_private CHECK (NOT (certificate_only AND (is_published OR is_registration_open)));
COMMENT ON COLUMN public.events.certificate_only IS 'Certificate batch: names, design and print only; never has a public page or sign-up.';