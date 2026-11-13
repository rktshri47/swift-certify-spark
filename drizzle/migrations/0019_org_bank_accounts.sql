CREATE TABLE public.organization_bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  label text,
  account_holder text NOT NULL,
  account_number text NOT NULL,
  ifsc text NOT NULL,
  bank_name text,
  branch text,
  upi_id text,
  is_primary boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected')),
  review_note text,
  verified_by uuid,
  verified_at timestamptz,
  archived_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX organization_bank_accounts_org_idx ON public.organization_bank_accounts(organization_id);
GRANT ALL ON public.organization_bank_accounts TO service_role;
ALTER TABLE public.organization_bank_accounts ENABLE ROW LEVEL SECURITY;
INSERT INTO public.organization_bank_accounts (organization_id, account_holder, account_number, ifsc, bank_name, upi_id, is_primary, status, created_by, created_at, updated_at)
  SELECT organization_id, account_holder, account_number, ifsc, bank_name, upi_id, true, 'pending', updated_by, updated_at, updated_at FROM public.organization_payout_accounts;
ALTER TABLE public.event_payout_settings ADD COLUMN payout_account_id uuid REFERENCES public.organization_bank_accounts(id) ON DELETE SET NULL;
COMMENT ON TABLE public.organization_payout_accounts IS 'DEPRECATED: replaced by organization_bank_accounts';