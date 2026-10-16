ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS participant_role text NOT NULL DEFAULT 'participant',
  ADD COLUMN IF NOT EXISTS role_detail text,
  ADD COLUMN IF NOT EXISTS certificate_enabled boolean NOT NULL DEFAULT true;