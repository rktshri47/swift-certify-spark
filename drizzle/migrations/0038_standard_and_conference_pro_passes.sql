ALTER TABLE public.events ADD COLUMN event_level text NOT NULL DEFAULT 'standard';
ALTER TABLE public.events ADD CONSTRAINT events_event_level_check CHECK (event_level IN ('standard','conference_pro'));
COMMENT ON COLUMN public.events.event_level IS 'What a full event unlocks: standard, or conference_pro (papers, review, souvenir). Set at creation from the pass used; raised only by a paid upgrade.';
UPDATE public.events SET event_level = 'conference_pro' WHERE NOT certificate_only;

ALTER TABLE public.organizations ADD COLUMN conference_passes integer NOT NULL DEFAULT 0;
ALTER TABLE public.organizations ADD CONSTRAINT organizations_conference_passes_check CHECK (conference_passes >= 0);
COMMENT ON COLUMN public.organizations.conference_passes IS 'Unused Conference Pro Passes; paid_event_passes holds unused Standard Event Passes. One pass = one full event.';

ALTER TABLE public.platform_settings ADD COLUMN price_conference_pro_inr integer NOT NULL DEFAULT 8999;

-- Plan, pass and wallet fields change only through the platform. Runs as the caller, so the
-- signed-in role is what is checked (a definer function would always see its owner).
CREATE OR REPLACE FUNCTION public.guard_org_billing_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') OR private.has_role(auth.uid(), 'platform_admin'::app_role, NULL::uuid) THEN
    RETURN NEW;
  END IF;
  IF NEW.tier IS DISTINCT FROM OLD.tier OR NEW.wallet_balance_credits IS DISTINCT FROM OLD.wallet_balance_credits
     OR NEW.paid_event_passes IS DISTINCT FROM OLD.paid_event_passes OR NEW.conference_passes IS DISTINCT FROM OLD.conference_passes
     OR NEW.custom_certificate_quota IS DISTINCT FROM OLD.custom_certificate_quota
     OR NEW.custom_rate_per_credit IS DISTINCT FROM OLD.custom_rate_per_credit OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
     OR NEW.plan_started_at IS DISTINCT FROM OLD.plan_started_at OR NEW.plan_expires_at IS DISTINCT FROM OLD.plan_expires_at
     OR NEW.lapsed_tier IS DISTINCT FROM OLD.lapsed_tier THEN
    RAISE EXCEPTION 'Plan and wallet fields can only be changed by the platform.';
  END IF;
  RETURN NEW;
END $function$;

-- An event's kind and level decide what was paid for, so only the platform's own code changes them.
CREATE OR REPLACE FUNCTION public.guard_event_plan_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('authenticated','anon')
     AND (NEW.event_level IS DISTINCT FROM OLD.event_level OR NEW.certificate_only IS DISTINCT FROM OLD.certificate_only
          OR NEW.organization_id IS DISTINCT FROM OLD.organization_id) THEN
    RAISE EXCEPTION 'The event kind and level can only be changed by the platform.';
  END IF;
  RETURN NEW;
END $function$;
CREATE TRIGGER events_guard_plan_fields BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.guard_event_plan_fields();

CREATE OR REPLACE FUNCTION public.settle_expired_plans(_org uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE n integer;
BEGIN
  WITH due AS (
    SELECT id, tier, custom_certificate_quota, plan_expires_at FROM organizations
    WHERE tier IN ('institutional_pro','enterprise') AND plan_expires_at IS NOT NULL AND plan_expires_at <= now()
      AND (_org IS NULL OR id = _org)
    FOR UPDATE
  ), done AS (
    UPDATE organizations o
    SET lapsed_tier = due.tier,
        tier = (CASE WHEN o.paid_event_passes > 0 OR o.conference_passes > 0 THEN 'pay_per_event' ELSE 'free_community' END)::organization_tier,
        custom_certificate_quota = NULL
    FROM due WHERE o.id = due.id
    RETURNING o.id, due.tier AS old_tier, due.custom_certificate_quota AS old_quota, due.plan_expires_at AS ended_at
  ), logged AS (
    INSERT INTO audit_logs(organization_id, action, metadata)
    SELECT id, 'plan_expired', jsonb_build_object('plan', old_tier, 'endedAt', ended_at, 'specialLimit', old_quota) FROM done
    RETURNING 1
  )
  SELECT count(*) INTO n FROM logged;
  RETURN n;
END $function$;