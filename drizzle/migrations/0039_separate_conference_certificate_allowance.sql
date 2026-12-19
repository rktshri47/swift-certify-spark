ALTER TABLE public.platform_settings ADD COLUMN default_conference_pro_quota integer NOT NULL DEFAULT 500;
UPDATE public.platform_settings SET default_conference_pro_quota = default_pay_per_event_quota WHERE id = 'global_config';
COMMENT ON COLUMN public.platform_settings.default_conference_pro_quota IS 'Total included certificates per Conference Pro full event, not a monthly allowance.';
CREATE OR REPLACE FUNCTION public.issue_certificate_with_credit(_participant uuid, _hash text, _issued_at timestamp with time zone)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE p record; o record; s record; quota int; used int; month_start timestamptz; charged boolean := false; cost int;
BEGIN
  SELECT pa.id, pa.event_id, pa.certificate_id, pa.certificate_issued_at, pa.certificate_hash_sha256, e.organization_id, e.certificate_only, e.event_level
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
    WHEN 'pay_per_event' THEN CASE WHEN p.event_level = 'conference_pro' THEN s.default_conference_pro_quota ELSE s.default_pay_per_event_quota END
    WHEN 'institutional_pro' THEN s.default_institutional_pro_quota
    ELSE s.default_enterprise_quota END);
  month_start := (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')) AT TIME ZONE 'Asia/Kolkata';
  IF o.tier = 'pay_per_event' AND p.certificate_only THEN
    quota := s.default_free_tier_monthly_quota;
    SELECT count(*) INTO used FROM participants pa JOIN events e ON e.id = pa.event_id
      WHERE e.organization_id = o.id AND e.certificate_only AND pa.certificate_issued_at >= month_start;
  ELSIF o.tier = 'pay_per_event' THEN
    SELECT count(*) INTO used FROM participants pa
      WHERE pa.event_id = p.event_id AND pa.certificate_issued_at IS NOT NULL;
  ELSE
    SELECT count(*) INTO used FROM participants pa JOIN events e ON e.id = pa.event_id
      WHERE e.organization_id = o.id AND pa.certificate_issued_at >= month_start;
  END IF;
  IF used >= COALESCE(quota, 0) AND cost > 0 THEN
    IF o.wallet_balance_credits < cost THEN RETURN jsonb_build_object('status','insufficient','organization_id',o.id); END IF;
    UPDATE organizations SET wallet_balance_credits = wallet_balance_credits - cost WHERE id = o.id;
    INSERT INTO wallet_transactions(organization_id, credits, transaction_type, description, provider_reference)
      VALUES (o.id, -cost, 'usage', 'Certificate ' || p.certificate_id, 'cert:' || p.id);
    charged := true;
  END IF;
  UPDATE participants SET certificate_hash_sha256 = _hash, certificate_issued_at = _issued_at WHERE id = _participant;
  RETURN jsonb_build_object('status','issued','hash',_hash,'issued_at',_issued_at,'charged',charged);
END $function$;