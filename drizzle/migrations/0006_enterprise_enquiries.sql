CREATE TABLE public.enterprise_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  institution_name text NOT NULL,
  contact_name text NOT NULL,
  email text NOT NULL,
  mobile text NOT NULL,
  city text,
  branches integer,
  yearly_certificates integer,
  message text,
  status text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.enterprise_enquiries TO authenticated;
GRANT ALL ON public.enterprise_enquiries TO service_role;
ALTER TABLE public.enterprise_enquiries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own enquiries" ON public.enterprise_enquiries FOR SELECT TO authenticated USING (auth.uid() = user_id);