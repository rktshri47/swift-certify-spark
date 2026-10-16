ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS registration_source text NOT NULL DEFAULT 'web' CHECK (registration_source IN ('web','excel','manual'));
