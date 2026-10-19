ALTER TABLE public.event_paper_settings
  ADD COLUMN souvenir_locked_at timestamptz,
  ADD COLUMN souvenir_paid_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN souvenir_snapshot jsonb,
  ADD COLUMN souvenir_published boolean NOT NULL DEFAULT false;
ALTER TABLE public.platform_settings
  ADD COLUMN souvenir_credits_per_abstract integer NOT NULL DEFAULT 5,
  ADD COLUMN abstract_autofill_credits integer NOT NULL DEFAULT 2;