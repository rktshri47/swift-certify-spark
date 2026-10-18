ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS is_paid boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS registration_fee_inr integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fee_paid_by text NOT NULL DEFAULT 'participant',
  ADD COLUMN IF NOT EXISTS allow_spot_payment boolean NOT NULL DEFAULT true;
ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'not_required',
  ADD COLUMN IF NOT EXISTS payment_mode text,
  ADD COLUMN IF NOT EXISTS amount_paid_inr integer,
  ADD COLUMN IF NOT EXISTS payment_collected_by uuid,
  ADD COLUMN IF NOT EXISTS payment_received_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS is_spot_registration boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS participants_event_payment_ref_uniq ON public.participants(event_id, payment_reference) WHERE payment_reference IS NOT NULL;