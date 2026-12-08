ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS plan_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS plan_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS lapsed_tier public.organization_tier;

-- Existing yearly/custom plans: one year from the day the plan was given.
UPDATE public.organizations o
SET plan_started_at = src.started, plan_expires_at = src.started + interval '1 year'
FROM (
  SELECT o2.id, COALESCE((
    SELECT max(a.created_at) FROM public.audit_logs a
    WHERE a.action IN ('plan_upgrade','plan_upgrade_demo','organization_plan_updated')
      AND (a.organization_id = o2.id OR a.metadata->>'organizationId' = o2.id::text)
  ), o2.created_at) AS started
  FROM public.organizations o2
  WHERE o2.tier IN ('institutional_pro','enterprise') AND o2.plan_expires_at IS NULL
) src
WHERE o.id = src.id;

CREATE INDEX IF NOT EXISTS organizations_plan_expires_idx ON public.organizations (plan_expires_at) WHERE plan_expires_at IS NOT NULL;

-- A yearly or custom plan can never exist without an end date.
CREATE OR REPLACE FUNCTION public.ensure_plan_validity()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.tier IN ('institutional_pro','enterprise') THEN
    IF NEW.plan_expires_at IS NULL THEN
      NEW.plan_started_at := COALESCE(NEW.plan_started_at, now());
      NEW.plan_expires_at := NEW.plan_started_at + interval '1 year';
    END IF;
    IF NEW.plan_started_at IS NULL THEN NEW.plan_started_at := now(); END IF;
    NEW.lapsed_tier := NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS organizations_plan_validity ON public.organizations;
CREATE TRIGGER organizations_plan_validity BEFORE INSERT OR UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.ensure_plan_validity();

-- Ends plans whose date has passed: back to Free (or Pay per event while passes remain).
CREATE OR REPLACE FUNCTION public.settle_expired_plans(_org uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
        tier = (CASE WHEN o.paid_event_passes > 0 THEN 'pay_per_event' ELSE 'free_community' END)::organization_tier,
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
END $$;

REVOKE EXECUTE ON FUNCTION public.settle_expired_plans(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.settle_expired_plans(uuid) TO service_role;

-- Validity dates are billing fields: only the platform may change them.
CREATE OR REPLACE FUNCTION public.guard_org_billing_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user IN ('service_role','postgres','supabase_admin') OR private.has_role(auth.uid(), 'platform_admin'::app_role, NULL::uuid) THEN
    RETURN NEW;
  END IF;
  IF NEW.tier IS DISTINCT FROM OLD.tier OR NEW.wallet_balance_credits IS DISTINCT FROM OLD.wallet_balance_credits
     OR NEW.paid_event_passes IS DISTINCT FROM OLD.paid_event_passes OR NEW.custom_certificate_quota IS DISTINCT FROM OLD.custom_certificate_quota
     OR NEW.custom_rate_per_credit IS DISTINCT FROM OLD.custom_rate_per_credit OR NEW.is_verified IS DISTINCT FROM OLD.is_verified
     OR NEW.plan_started_at IS DISTINCT FROM OLD.plan_started_at OR NEW.plan_expires_at IS DISTINCT FROM OLD.plan_expires_at
     OR NEW.lapsed_tier IS DISTINCT FROM OLD.lapsed_tier THEN
    RAISE EXCEPTION 'Plan and wallet fields can only be changed by the platform.';
  END IF;
  RETURN NEW;
END $function$;

-- Issuing a certificate first ends an expired plan, so an old plan's allowance is never used.
CREATE OR REPLACE FUNCTION public.issue_certificate_with_credit(_participant uuid, _hash text, _issued_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p record; o record; s record; quota int; used int; month_start timestamptz; charged boolean := false; cost int;
BEGIN
  SELECT pa.id, pa.event_id, pa.certificate_id, pa.certificate_issued_at, pa.certificate_hash_sha256, e.organization_id
    INTO p FROM participants pa JOIN events e ON e.id = pa.event_id WHERE pa.id = _participant;
  IF p.id IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
  PERFORM settle_expired_plans(p.organization_id);
  SELECT * INTO o FROM organizations WHERE id = p.organization_id FOR UPDATE;
  SELECT certificate_issued_at, certificate_hash_sha256 INTO p.certificate_issued_at, p.certificate_hash_sha256 FROM participants WHERE id = _participant;
  IF p.certificate_issued_at IS NOT NULL THEN
    RETURN jsonb_build_object('status','already','hash',p.certificate_hash_sha256,'issued_at',p.certificate_issued_at);
  END IF;
  SELECT * INTO s FROM platform_settings WHERE id = 'global_config';
  cost := GREATEST(0, COALESCE(s.credits_per_certificate, 1));
  quota := COALESCE(o.custom_certificate_quota, CASE o.tier
    WHEN 'free_community' THEN s.default_free_tier_monthly_quota
    WHEN 'pay_per_event' THEN s.default_pay_per_event_quota
    WHEN 'institutional_pro' THEN s.default_institutional_pro_quota
    ELSE s.default_enterprise_quota END);
  IF o.tier = 'pay_per_event' THEN
    -- Pay per event: a fixed allowance for the whole event, never reset monthly.
    SELECT count(*) INTO used FROM participants pa
      WHERE pa.event_id = p.event_id AND pa.certificate_issued_at IS NOT NULL;
  ELSE
    month_start := (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')) AT TIME ZONE 'Asia/Kolkata';
    SELECT count(*) INTO used FROM participants pa JOIN events e ON e.id = pa.event_id
      WHERE e.organization_id = o.id AND pa.certificate_issued_at >= month_start;
  END IF;
  IF used >= quota AND cost > 0 THEN
    IF o.wallet_balance_credits < cost THEN RETURN jsonb_build_object('status','insufficient','organization_id',o.id); END IF;
    UPDATE organizations SET wallet_balance_credits = wallet_balance_credits - cost WHERE id = o.id;
    INSERT INTO wallet_transactions(organization_id, credits, transaction_type, description, provider_reference)
      VALUES (o.id, -cost, 'usage', 'Certificate ' || p.certificate_id, 'cert:' || p.id);
    charged := true;
  END IF;
  UPDATE participants SET certificate_hash_sha256 = _hash, certificate_issued_at = _issued_at WHERE id = _participant;
  RETURN jsonb_build_object('status','issued','hash',_hash,'issued_at',_issued_at,'charged',charged);
END $function$;