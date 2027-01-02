CREATE FUNCTION public.wallet_totals(_org uuid) RETURNS TABLE(added numeric, used numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT COALESCE(sum(credits) FILTER (WHERE credits > 0), 0), COALESCE(-sum(credits) FILTER (WHERE credits < 0), 0)
  FROM public.wallet_transactions WHERE organization_id = _org;
$$;
REVOKE ALL ON FUNCTION public.wallet_totals(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_totals(uuid) TO service_role;