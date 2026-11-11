-- Exit scans: hours attended = checkout_timestamp - checkin_timestamp.
ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS checkout_timestamp timestamptz,
  ADD COLUMN IF NOT EXISTS checkout_operator_id uuid;

-- HQ → branch hierarchy, one level deep (an HQ cannot itself be a branch).
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS parent_organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS organizations_parent_idx ON public.organizations(parent_organization_id);

CREATE OR REPLACE FUNCTION private.check_organization_parent()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.parent_organization_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.parent_organization_id = NEW.id THEN RAISE EXCEPTION 'An organization cannot be its own HQ'; END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE id = NEW.parent_organization_id AND parent_organization_id IS NOT NULL) THEN
    RAISE EXCEPTION 'The chosen HQ is itself a branch';
  END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE parent_organization_id = NEW.id) THEN
    RAISE EXCEPTION 'This organization already has branches, so it cannot become a branch';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS organizations_parent_check ON public.organizations;
CREATE TRIGGER organizations_parent_check BEFORE INSERT OR UPDATE OF parent_organization_id ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION private.check_organization_parent();
