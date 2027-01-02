CREATE TABLE public.registration_refunds (
 participant_id uuid PRIMARY KEY,
 event_id uuid NOT NULL REFERENCES public.events(id),
 registration_id text NOT NULL,
 name text NOT NULL,
 email text NOT NULL,
 mobile text NOT NULL,
 amount_paid_inr numeric(12,2) NOT NULL,
 convenience_fee_inr numeric(12,2),
 payment_mode text,
 payment_reference text,
 paid_at timestamptz,
 cancelled_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX registration_refunds_event_idx ON public.registration_refunds(event_id,cancelled_at,participant_id);
GRANT ALL ON public.registration_refunds TO service_role;
REVOKE ALL ON public.registration_refunds FROM anon, authenticated;
ALTER TABLE public.registration_refunds ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.preserve_cancelled_payment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
 IF OLD.checkin_status OR OLD.certificate_issued_at IS NOT NULL THEN
  RAISE EXCEPTION 'An attended or issued registration cannot be cancelled';
 END IF;
 IF OLD.payment_status = 'paid' OR COALESCE(OLD.amount_paid_inr,0) > 0 THEN
  INSERT INTO public.registration_refunds(participant_id,event_id,registration_id,name,email,mobile,amount_paid_inr,convenience_fee_inr,payment_mode,payment_reference,paid_at)
  VALUES(OLD.id,OLD.event_id,OLD.certificate_id,OLD.name_english,OLD.email,OLD.mobile_number,COALESCE(OLD.amount_paid_inr,0),OLD.convenience_fee_inr,OLD.payment_mode,OLD.payment_reference,OLD.payment_received_at);
 END IF;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.preserve_cancelled_payment() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER preserve_cancelled_payment BEFORE DELETE ON public.participants FOR EACH ROW EXECUTE FUNCTION public.preserve_cancelled_payment();
CREATE FUNCTION public.event_payment_totals(_event_id uuid) RETURNS TABLE(online_collected numeric, covered_fees numeric, convenience_collected numeric, online_count bigint, covered_count bigint, cancelled_collected numeric, cancelled_count bigint) LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
 WITH payments AS (
  SELECT amount_paid_inr::numeric AS amount, convenience_fee_inr AS fee, payment_mode AS mode, false AS cancelled FROM public.participants WHERE event_id=_event_id AND payment_status='paid'
  UNION ALL
  SELECT amount_paid_inr,convenience_fee_inr,payment_mode,true FROM public.registration_refunds WHERE event_id=_event_id
 )
 SELECT COALESCE(sum(amount) FILTER(WHERE mode='online'),0), COALESCE(sum(amount) FILTER(WHERE mode='online' AND fee IS NOT NULL),0), COALESCE(sum(fee) FILTER(WHERE mode='online'),0),count(*) FILTER(WHERE mode='online'),count(*) FILTER(WHERE mode='online' AND fee IS NOT NULL),COALESCE(sum(amount) FILTER(WHERE cancelled),0),count(*) FILTER(WHERE cancelled) FROM payments;
$$;
REVOKE ALL ON FUNCTION public.event_payment_totals(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.event_payment_totals(uuid) TO service_role;