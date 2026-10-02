ALTER TABLE public.platform_settings ADD COLUMN IF NOT EXISTS default_enterprise_quota integer NOT NULL DEFAULT 15000;
ALTER TABLE public.organizations ADD COLUMN IF NOT EXISTS low_balance_notified_at timestamptz;

CREATE OR REPLACE FUNCTION public.issue_certificate_with_credit(_participant uuid, _hash text, _issued_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; o record; s record; quota int; used int; month_start timestamptz; charged boolean := false;
BEGIN
  SELECT pa.id, pa.event_id, pa.certificate_id, pa.certificate_issued_at, pa.certificate_hash_sha256, e.organization_id
    INTO p FROM participants pa JOIN events e ON e.id = pa.event_id WHERE pa.id = _participant;
  IF p.id IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
  SELECT * INTO o FROM organizations WHERE id = p.organization_id FOR UPDATE;
  SELECT certificate_issued_at, certificate_hash_sha256 INTO p.certificate_issued_at, p.certificate_hash_sha256 FROM participants WHERE id = _participant;
  IF p.certificate_issued_at IS NOT NULL THEN
    RETURN jsonb_build_object('status','already','hash',p.certificate_hash_sha256,'issued_at',p.certificate_issued_at);
  END IF;
  SELECT * INTO s FROM platform_settings WHERE id = 'global_config';
  quota := COALESCE(o.custom_certificate_quota, CASE o.tier
    WHEN 'free_community' THEN s.default_free_tier_monthly_quota
    WHEN 'pay_per_event' THEN s.default_pay_per_event_quota
    WHEN 'institutional_pro' THEN s.default_institutional_pro_quota
    ELSE s.default_enterprise_quota END);
  month_start := (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata')) AT TIME ZONE 'Asia/Kolkata';
  SELECT count(*) INTO used FROM participants pa JOIN events e ON e.id = pa.event_id
    WHERE e.organization_id = o.id AND pa.certificate_issued_at >= month_start;
  IF used >= quota THEN
    IF o.wallet_balance_credits < 1 THEN RETURN jsonb_build_object('status','insufficient','organization_id',o.id); END IF;
    UPDATE organizations SET wallet_balance_credits = wallet_balance_credits - 1 WHERE id = o.id;
    INSERT INTO wallet_transactions(organization_id, credits, transaction_type, description, provider_reference)
      VALUES (o.id, -1, 'usage', 'Certificate ' || p.certificate_id, 'cert:' || p.id);
    charged := true;
  END IF;
  UPDATE participants SET certificate_hash_sha256 = _hash, certificate_issued_at = _issued_at WHERE id = _participant;
  RETURN jsonb_build_object('status','issued','hash',_hash,'issued_at',_issued_at,'charged',charged);
END $$;
REVOKE ALL ON FUNCTION public.issue_certificate_with_credit(uuid,text,timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_certificate_with_credit(uuid,text,timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.adjust_wallet(_org uuid, _credits int, _reason text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal int;
BEGIN
  UPDATE organizations SET wallet_balance_credits = wallet_balance_credits + _credits WHERE id = _org AND wallet_balance_credits + _credits >= 0 RETURNING wallet_balance_credits INTO bal;
  IF bal IS NULL THEN RAISE EXCEPTION 'insufficient_or_missing'; END IF;
  INSERT INTO wallet_transactions(organization_id, credits, transaction_type, description) VALUES (_org, _credits, 'adjustment', _reason);
  RETURN bal;
END $$;
REVOKE ALL ON FUNCTION public.adjust_wallet(uuid,int,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_wallet(uuid,int,text) TO service_role;