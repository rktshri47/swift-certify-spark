CREATE FUNCTION public.cancelled_payment_revenue() RETURNS TABLE(at timestamptz, amount_inr numeric, fees_collected numeric) LANGUAGE sql SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT date_trunc('month',COALESCE(r.paid_at,r.cancelled_at) AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' AS at,
 COALESCE(sum(round((r.amount_paid_inr+COALESCE(r.convenience_fee_inr,0))*COALESCE(s.platform_fee_percent,(SELECT default_platform_fee_percent FROM public.platform_settings WHERE id='global_config'),0)/100,2)),0),
 COALESCE(sum(r.amount_paid_inr),0)
 FROM public.registration_refunds r LEFT JOIN public.event_payout_settings s ON s.event_id=r.event_id
 WHERE r.payment_mode='online'
 GROUP BY 1;
$$;
REVOKE ALL ON FUNCTION public.cancelled_payment_revenue() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cancelled_payment_revenue() TO service_role;