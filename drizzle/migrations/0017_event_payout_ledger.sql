CREATE TABLE public.organization_payout_accounts (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  account_holder text NOT NULL,
  account_number text NOT NULL,
  ifsc text NOT NULL,
  bank_name text,
  upi_id text,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.organization_payout_accounts TO service_role;
ALTER TABLE public.organization_payout_accounts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.event_payout_settings (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  gateway_fee_percent numeric NOT NULL DEFAULT 2.36,
  platform_fee_percent numeric NOT NULL DEFAULT 0,
  requested_at timestamptz,
  requested_by uuid,
  request_note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.event_payout_settings TO service_role;
ALTER TABLE public.event_payout_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.event_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  amount_inr numeric NOT NULL CHECK (amount_inr > 0),
  method text NOT NULL DEFAULT 'neft',
  utr text NOT NULL,
  paid_on date NOT NULL DEFAULT current_date,
  note text,
  recorded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_payouts_event_idx ON public.event_payouts(event_id);
GRANT ALL ON public.event_payouts TO service_role;
ALTER TABLE public.event_payouts ENABLE ROW LEVEL SECURITY;