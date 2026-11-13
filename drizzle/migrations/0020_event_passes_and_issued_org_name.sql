ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS paid_event_passes integer NOT NULL DEFAULT 0;
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS issued_org_name text;

-- Billing fields may only change through the server (service role) or a platform admin.
CREATE OR REPLACE FUNCTION public.guard_org_billing_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF current_user IN ('service_role','postgres','supabase_admin') OR private.has_role(auth.uid(), 'platform_admin'::app_role, NULL::uuid) THEN
    RETURN NEW;
  END IF;
  IF NEW.tier IS DISTINCT FROM OLD.tier OR NEW.wallet_balance_credits IS DISTINCT FROM OLD.wallet_balance_credits
     OR NEW.paid_event_passes IS DISTINCT FROM OLD.paid_event_passes OR NEW.custom_certificate_quota IS DISTINCT FROM OLD.custom_certificate_quota
     OR NEW.custom_rate_per_credit IS DISTINCT FROM OLD.custom_rate_per_credit OR NEW.is_verified IS DISTINCT FROM OLD.is_verified THEN
    RAISE EXCEPTION 'Plan and wallet fields can only be changed by the platform.';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS organizations_guard_billing ON public.organizations;
CREATE TRIGGER organizations_guard_billing BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.guard_org_billing_fields();

-- Freeze the organization name onto a certificate the moment it is first issued.
CREATE OR REPLACE FUNCTION public.freeze_issued_org_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.certificate_issued_at IS NOT NULL AND NEW.issued_org_name IS NULL THEN
    SELECT o.name INTO NEW.issued_org_name FROM public.events e JOIN public.organizations o ON o.id = e.organization_id WHERE e.id = NEW.event_id;
  END IF;
  IF OLD.issued_org_name IS NOT NULL THEN NEW.issued_org_name := OLD.issued_org_name; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS participants_freeze_org_name ON public.participants;
CREATE TRIGGER participants_freeze_org_name BEFORE UPDATE ON public.participants FOR EACH ROW EXECUTE FUNCTION public.freeze_issued_org_name();

-- Backfill already-issued certificates with today's name.
UPDATE public.participants p SET issued_org_name = o.name FROM public.events e JOIN public.organizations o ON o.id = e.organization_id
WHERE p.event_id = e.id AND p.certificate_issued_at IS NOT NULL AND p.issued_org_name IS NULL;