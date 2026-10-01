CREATE TABLE public.pending_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL UNIQUE REFERENCES public.otp_challenges(id) ON DELETE CASCADE,
  name_english text NOT NULL,
  name_devanagari text,
  mobile_number text NOT NULL,
  email text NOT NULL,
  organization_or_school text,
  resend_count integer NOT NULL DEFAULT 0 CHECK (resend_count BETWEEN 0 AND 3),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, mobile_number)
);
GRANT ALL ON public.pending_registrations TO service_role;
ALTER TABLE public.pending_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "No direct pending registration access"
ON public.pending_registrations
FOR ALL
TO anon, authenticated
USING (false)
WITH CHECK (false);
CREATE TRIGGER pending_registrations_updated_at
BEFORE UPDATE ON public.pending_registrations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE INDEX pending_registrations_expires_at_idx ON public.pending_registrations (expires_at);