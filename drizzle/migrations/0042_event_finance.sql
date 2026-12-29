-- Event finance: money an organizer types in (sponsors, grants, bills) and which event a credit was spent on.
CREATE TABLE public.event_money_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  kind text NOT NULL CONSTRAINT event_money_entries_kind_check CHECK (kind IN ('income', 'expense')),
  category text NOT NULL,
  title text NOT NULL CONSTRAINT event_money_entries_title_check CHECK (char_length(title) BETWEEN 1 AND 160),
  amount_inr numeric(12,2) NOT NULL CONSTRAINT event_money_entries_amount_check CHECK (amount_inr > 0),
  entry_date date NOT NULL,
  party text,
  handled_by text,
  payment_mode text NOT NULL DEFAULT 'upi',
  bill_ref text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_money_entries_event_idx ON public.event_money_entries (event_id, entry_date);
REVOKE ALL ON public.event_money_entries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.event_money_entries TO service_role;
ALTER TABLE public.event_money_entries ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER event_money_entries_updated_at BEFORE UPDATE ON public.event_money_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
COMMENT ON TABLE public.event_money_entries IS 'Income and expenses typed by the organizer; server only. Participant fees are never copied here, they are read from participants.';

ALTER TABLE public.wallet_transactions ADD COLUMN event_id uuid REFERENCES public.events(id) ON DELETE SET NULL;
CREATE INDEX wallet_transactions_event_idx ON public.wallet_transactions (event_id) WHERE event_id IS NOT NULL;
COMMENT ON COLUMN public.wallet_transactions.event_id IS 'The event a credit was spent on; NULL for recharges, plans, and AI used before the event was saved.';

-- Certificate charges already carry the participant, so the event is filled in here and issue_certificate_with_credit stays untouched.
CREATE FUNCTION public.wallet_transaction_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT event_id INTO NEW.event_id FROM participants WHERE id::text = substr(NEW.provider_reference, 6);
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.wallet_transaction_event() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER wallet_transactions_event BEFORE INSERT ON public.wallet_transactions
  FOR EACH ROW WHEN (NEW.event_id IS NULL AND NEW.provider_reference LIKE 'cert:%')
  EXECUTE FUNCTION public.wallet_transaction_event();
UPDATE public.wallet_transactions w SET event_id = p.event_id
  FROM public.participants p WHERE w.event_id IS NULL AND w.provider_reference = 'cert:' || p.id::text;

-- One function with an optional event: calls that send only the first three values keep working.
DROP FUNCTION public.adjust_wallet(uuid, int, text);
CREATE FUNCTION public.adjust_wallet(_org uuid, _credits int, _reason text, _event uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal int;
BEGIN
  UPDATE organizations SET wallet_balance_credits = wallet_balance_credits + _credits WHERE id = _org AND wallet_balance_credits + _credits >= 0 RETURNING wallet_balance_credits INTO bal;
  IF bal IS NULL THEN RAISE EXCEPTION 'insufficient_or_missing'; END IF;
  INSERT INTO wallet_transactions(organization_id, credits, transaction_type, description, event_id) VALUES (_org, _credits, 'adjustment', _reason, _event);
  RETURN bal;
END $$;
REVOKE ALL ON FUNCTION public.adjust_wallet(uuid, int, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_wallet(uuid, int, text, uuid) TO service_role;
