ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS certificate_ready_notified_at timestamptz;
CREATE INDEX IF NOT EXISTS participants_email_lower_idx ON public.participants (lower(email));