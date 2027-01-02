ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS online_fee_on_top boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.events.online_fee_on_top IS 'true: the participant pays an online convenience fee on top, so the organizer receives the full event fee. false: charges are taken from the event fee.';
COMMENT ON COLUMN public.events.fee_paid_by IS 'DEPRECATED: never affected any charge; replaced by online_fee_on_top';

ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS convenience_fee_inr numeric(10,2) CHECK (convenience_fee_inr >= 0);
COMMENT ON COLUMN public.participants.convenience_fee_inr IS 'Online convenience fee paid on top of amount_paid_inr. NULL: charges come out of the event fee at payout.';