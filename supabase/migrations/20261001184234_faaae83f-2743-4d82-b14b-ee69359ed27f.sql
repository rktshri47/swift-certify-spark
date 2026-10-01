CREATE TABLE public.staff_contacts (
  user_id uuid PRIMARY KEY,
  mobile_number text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.staff_contacts TO authenticated;
GRANT ALL ON public.staff_contacts TO service_role;

ALTER TABLE public.staff_contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff read own contact"
ON public.staff_contacts
FOR SELECT
TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "Platform admins manage staff contacts"
ON public.staff_contacts
FOR ALL
TO authenticated
USING (private.has_role(auth.uid(), 'platform_admin'::public.app_role, NULL::uuid))
WITH CHECK (private.has_role(auth.uid(), 'platform_admin'::public.app_role, NULL::uuid));

CREATE TRIGGER set_staff_contacts_updated_at
BEFORE UPDATE ON public.staff_contacts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.otp_challenges
  ADD COLUMN user_id uuid,
  ADD COLUMN email_dispatched boolean NOT NULL DEFAULT false,
  ADD COLUMN mobile_dispatched boolean NOT NULL DEFAULT false;

CREATE INDEX otp_challenges_user_purpose_created_idx
ON public.otp_challenges (user_id, purpose, created_at DESC);

CREATE OR REPLACE FUNCTION private.has_staff_access(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.staff_contacts sc ON sc.user_id = ur.user_id
    WHERE ur.user_id = _user_id
      AND sc.is_active = true
  )
$$;

REVOKE ALL ON FUNCTION private.has_staff_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_staff_access(uuid) TO authenticated, service_role;