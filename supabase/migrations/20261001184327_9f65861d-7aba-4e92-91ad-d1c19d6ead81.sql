ALTER TABLE public.otp_challenges
  DROP CONSTRAINT otp_challenges_purpose_check;

ALTER TABLE public.otp_challenges
  ADD CONSTRAINT otp_challenges_purpose_check
  CHECK (purpose = ANY (ARRAY['registration'::text, 'certificate_download'::text, 'staff_auth'::text]));