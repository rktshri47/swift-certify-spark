-- Buyer billing details (optional) on organizations
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS billing_gstin text,
  ADD COLUMN IF NOT EXISTS billing_address text,
  ADD COLUMN IF NOT EXISTS billing_state text;

-- Invoice numbering for real (live) payments
ALTER TABLE public.wallet_transactions
  ADD COLUMN IF NOT EXISTS invoice_number text UNIQUE,
  ADD COLUMN IF NOT EXISTS invoice_buyer jsonb;

CREATE TABLE IF NOT EXISTS public.invoice_counters (
  financial_year text PRIMARY KEY,
  last_number integer NOT NULL DEFAULT 0
);
ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.invoice_counters TO service_role;

CREATE OR REPLACE FUNCTION public.assign_invoice_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  ist timestamp := (NEW.created_at AT TIME ZONE 'Asia/Kolkata');
  y int := EXTRACT(YEAR FROM ist)::int;
  fy text;
  n int;
  o record;
BEGIN
  IF NEW.invoice_number IS NOT NULL OR NEW.payment_provider IS DISTINCT FROM 'razorpay' OR COALESCE(NEW.amount_minor, 0) <= 0 THEN
    RETURN NEW;
  END IF;
  IF EXTRACT(MONTH FROM ist) < 4 THEN y := y - 1; END IF;
  fy := y::text || '-' || lpad(((y + 1) % 100)::text, 2, '0');
  INSERT INTO public.invoice_counters (financial_year, last_number) VALUES (fy, 1)
    ON CONFLICT (financial_year) DO UPDATE SET last_number = invoice_counters.last_number + 1
    RETURNING last_number INTO n;
  NEW.invoice_number := 'CGM/' || fy || '/' || lpad(n::text, 5, '0');
  SELECT name, primary_email, primary_mobile, billing_gstin, billing_address, billing_state INTO o
    FROM public.organizations WHERE id = NEW.organization_id;
  NEW.invoice_buyer := jsonb_build_object('name', o.name, 'email', o.primary_email, 'mobile', o.primary_mobile,
    'gstin', o.billing_gstin, 'address', o.billing_address, 'state', o.billing_state);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS wallet_transactions_invoice_number ON public.wallet_transactions;
CREATE TRIGGER wallet_transactions_invoice_number BEFORE INSERT ON public.wallet_transactions
  FOR EACH ROW EXECUTE FUNCTION public.assign_invoice_number();

-- Backfill existing live payments in time order
DO $$
DECLARE r record; ist timestamp; y int; fy text; n int; o record;
BEGIN
  FOR r IN SELECT * FROM public.wallet_transactions
    WHERE invoice_number IS NULL AND payment_provider = 'razorpay' AND COALESCE(amount_minor, 0) > 0 ORDER BY created_at
  LOOP
    ist := (r.created_at AT TIME ZONE 'Asia/Kolkata'); y := EXTRACT(YEAR FROM ist)::int;
    IF EXTRACT(MONTH FROM ist) < 4 THEN y := y - 1; END IF;
    fy := y::text || '-' || lpad(((y + 1) % 100)::text, 2, '0');
    INSERT INTO public.invoice_counters (financial_year, last_number) VALUES (fy, 1)
      ON CONFLICT (financial_year) DO UPDATE SET last_number = invoice_counters.last_number + 1 RETURNING last_number INTO n;
    SELECT name, primary_email, primary_mobile FROM public.organizations WHERE id = r.organization_id INTO o;
    UPDATE public.wallet_transactions SET invoice_number = 'CGM/' || fy || '/' || lpad(n::text, 5, '0'),
      invoice_buyer = jsonb_build_object('name', o.name, 'email', o.primary_email, 'mobile', o.primary_mobile, 'gstin', null, 'address', null, 'state', null)
      WHERE id = r.id;
  END LOOP;
END $$;
