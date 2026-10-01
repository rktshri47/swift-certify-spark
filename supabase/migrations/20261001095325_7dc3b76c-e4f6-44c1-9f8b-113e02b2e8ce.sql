CREATE TYPE public.app_role AS ENUM ('platform_admin', 'org_admin', 'event_manager', 'volunteer');
CREATE TYPE public.event_type AS ENUM ('in_person', 'virtual', 'hybrid');
CREATE TYPE public.organization_tier AS ENUM ('free_community', 'pay_per_event', 'institutional_pro', 'enterprise');
CREATE TYPE public.wallet_transaction_type AS ENUM ('recharge', 'usage', 'adjustment', 'refund');

CREATE TABLE public.platform_settings (
  id text PRIMARY KEY DEFAULT 'global_config',
  credit_to_inr_rate numeric(8,2) NOT NULL DEFAULT 1.00 CHECK (credit_to_inr_rate > 0),
  credit_recharge_packs jsonb NOT NULL DEFAULT '[{"amount_inr":500,"credits":450,"bonus_label":""},{"amount_inr":1000,"credits":1000,"bonus_label":"Popular"},{"amount_inr":5000,"credits":6250,"bonus_label":"25% Extra Bonus"}]'::jsonb,
  default_free_tier_monthly_quota integer NOT NULL DEFAULT 100 CHECK (default_free_tier_monthly_quota >= 0),
  default_pay_per_event_quota integer NOT NULL DEFAULT 1000 CHECK (default_pay_per_event_quota >= 0),
  default_institutional_pro_quota integer NOT NULL DEFAULT 15000 CHECK (default_institutional_pro_quota >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  tier public.organization_tier NOT NULL DEFAULT 'free_community',
  logo_url text,
  primary_email text NOT NULL,
  primary_mobile text NOT NULL,
  wallet_balance_credits numeric(12,2) NOT NULL DEFAULT 0 CHECK (wallet_balance_credits >= 0),
  custom_certificate_quota integer CHECK (custom_certificate_quota IS NULL OR custom_certificate_quota >= 0),
  custom_rate_per_credit numeric(8,2) CHECK (custom_rate_per_credit IS NULL OR custom_rate_per_credit > 0),
  white_label_domain text,
  is_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.organizations TO authenticated;
GRANT ALL ON public.organizations TO service_role;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, organization_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role, _organization_id uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = _user_id
      AND ur.role = _role
      AND (_organization_id IS NULL OR ur.organization_id = _organization_id)
  )
$$;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_manage_organization(_user_id uuid, _organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'platform_admin', NULL)
      OR public.has_role(_user_id, 'org_admin', _organization_id)
      OR public.has_role(_user_id, 'event_manager', _organization_id)
$$;
GRANT EXECUTE ON FUNCTION public.can_manage_organization(uuid, uuid) TO authenticated;

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  event_type public.event_type NOT NULL DEFAULT 'in_person',
  start_date timestamptz NOT NULL,
  end_date timestamptz NOT NULL,
  venue_name text,
  venue_map_url text,
  virtual_meeting_url text,
  hero_image_url text,
  description_bilingual jsonb NOT NULL DEFAULT '{"en":"","hi":""}'::jsonb,
  rules_and_guidelines text,
  attachment_pdf_url text,
  co_hosts jsonb NOT NULL DEFAULT '[]'::jsonb,
  sponsors jsonb NOT NULL DEFAULT '[]'::jsonb,
  event_page_content jsonb NOT NULL DEFAULT '{"show_speakers":false,"speakers":[],"show_schedule":false,"schedule":[],"show_downloads":true,"video_teaser_url":""}'::jsonb,
  is_published boolean NOT NULL DEFAULT false,
  is_registration_open boolean NOT NULL DEFAULT true,
  is_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
GRANT SELECT ON public.events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Published events are public" ON public.events FOR SELECT TO anon, authenticated USING (is_published = true OR public.can_manage_organization(auth.uid(), organization_id));
CREATE POLICY "Managers create events" ON public.events FOR INSERT TO authenticated WITH CHECK (public.can_manage_organization(auth.uid(), organization_id));
CREATE POLICY "Managers update events" ON public.events FOR UPDATE TO authenticated USING (public.can_manage_organization(auth.uid(), organization_id)) WITH CHECK (public.can_manage_organization(auth.uid(), organization_id));
CREATE POLICY "Admins delete events" ON public.events FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'platform_admin', NULL) OR public.has_role(auth.uid(), 'org_admin', organization_id));

CREATE TABLE public.certificate_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE SET NULL,
  title text NOT NULL,
  orientation text NOT NULL DEFAULT 'landscape' CHECK (orientation IN ('landscape','portrait')),
  background_image_url text,
  canvas_schema jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.certificate_templates TO authenticated;
GRANT ALL ON public.certificate_templates TO service_role;
ALTER TABLE public.certificate_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organization staff read templates" ON public.certificate_templates FOR SELECT TO authenticated USING (public.can_manage_organization(auth.uid(), organization_id) OR public.has_role(auth.uid(), 'volunteer', organization_id));
CREATE POLICY "Managers create templates" ON public.certificate_templates FOR INSERT TO authenticated WITH CHECK (public.can_manage_organization(auth.uid(), organization_id));
CREATE POLICY "Managers update templates" ON public.certificate_templates FOR UPDATE TO authenticated USING (public.can_manage_organization(auth.uid(), organization_id)) WITH CHECK (public.can_manage_organization(auth.uid(), organization_id));
CREATE POLICY "Admins delete templates" ON public.certificate_templates FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'platform_admin', NULL) OR public.has_role(auth.uid(), 'org_admin', organization_id));

CREATE TABLE public.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  certificate_id varchar(24) UNIQUE NOT NULL,
  user_type text NOT NULL DEFAULT 'student' CHECK (user_type IN ('student','professional','delegate','volunteer')),
  name_english text NOT NULL,
  name_devanagari text,
  mobile_number text NOT NULL,
  email text NOT NULL,
  organization_or_school text,
  designation_or_grade text,
  apaar_id text,
  checkin_status boolean NOT NULL DEFAULT false,
  checkin_timestamp timestamptz,
  checkin_operator_id uuid,
  certificate_hash_sha256 varchar(64),
  certificate_issued_at timestamptz,
  feedback_rating integer CHECK (feedback_rating BETWEEN 1 AND 5),
  feedback_text text,
  is_locked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, mobile_number)
);
GRANT SELECT, UPDATE ON public.participants TO authenticated;
GRANT ALL ON public.participants TO service_role;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Event staff read participants" ON public.participants FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND (public.can_manage_organization(auth.uid(), e.organization_id) OR public.has_role(auth.uid(), 'volunteer', e.organization_id))));
CREATE POLICY "Event staff update checkins" ON public.participants FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND (public.can_manage_organization(auth.uid(), e.organization_id) OR public.has_role(auth.uid(), 'volunteer', e.organization_id)))) WITH CHECK (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND (public.can_manage_organization(auth.uid(), e.organization_id) OR public.has_role(auth.uid(), 'volunteer', e.organization_id))));
CREATE INDEX participants_lookup_idx ON public.participants (certificate_id, mobile_number, email);
CREATE INDEX participants_event_idx ON public.participants (event_id);

CREATE TABLE public.otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  contact_digest varchar(64) NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('registration','certificate_download')),
  otp_digest varchar(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 5),
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.otp_challenges TO service_role;
ALTER TABLE public.otp_challenges ENABLE ROW LEVEL SECURITY;
CREATE INDEX otp_challenges_lookup_idx ON public.otp_challenges (contact_digest, purpose, expires_at DESC);

CREATE TABLE public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  transaction_type public.wallet_transaction_type NOT NULL,
  credits numeric(12,2) NOT NULL,
  amount_minor integer,
  currency varchar(3),
  payment_provider text,
  provider_reference text,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.wallet_transactions TO authenticated;
GRANT ALL ON public.wallet_transactions TO service_role;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Organization admins read wallet" ON public.wallet_transactions FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'platform_admin', NULL) OR public.has_role(auth.uid(), 'org_admin', organization_id));
CREATE INDEX wallet_transactions_org_idx ON public.wallet_transactions (organization_id, created_at DESC);

CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.events(id) ON DELETE CASCADE,
  action text NOT NULL,
  performed_by uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read audit logs" ON public.audit_logs FOR SELECT TO authenticated USING (organization_id IS NOT NULL AND public.can_manage_organization(auth.uid(), organization_id));
CREATE INDEX audit_logs_org_event_idx ON public.audit_logs (organization_id, event_id, created_at DESC);

CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'platform_admin', NULL));
CREATE POLICY "Platform admins manage roles" ON public.user_roles FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'platform_admin', NULL)) WITH CHECK (public.has_role(auth.uid(), 'platform_admin', NULL));
CREATE POLICY "Organization members read organization" ON public.organizations FOR SELECT TO authenticated USING (public.can_manage_organization(auth.uid(), id) OR public.has_role(auth.uid(), 'volunteer', id));
CREATE POLICY "Platform admins create organizations" ON public.organizations FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'platform_admin', NULL));
CREATE POLICY "Organization admins update organization" ON public.organizations FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'platform_admin', NULL) OR public.has_role(auth.uid(), 'org_admin', id)) WITH CHECK (public.has_role(auth.uid(), 'platform_admin', NULL) OR public.has_role(auth.uid(), 'org_admin', id));
CREATE POLICY "Authenticated users read settings" ON public.platform_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Platform admins update settings" ON public.platform_settings FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'platform_admin', NULL)) WITH CHECK (public.has_role(auth.uid(), 'platform_admin', NULL));

CREATE OR REPLACE FUNCTION public.verify_certificate(_certificate_id text)
RETURNS TABLE(certificate_id text, participant_name text, participant_name_local text, event_title text, event_date timestamptz, organization_name text, certificate_hash text, issued_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.certificate_id::text, p.name_english, p.name_devanagari, e.title, e.start_date, o.name, p.certificate_hash_sha256::text, p.certificate_issued_at
  FROM public.participants p
  JOIN public.events e ON e.id = p.event_id
  JOIN public.organizations o ON o.id = e.organization_id
  WHERE p.certificate_id = upper(trim(_certificate_id))
    AND p.certificate_issued_at IS NOT NULL
    AND e.is_published = true
  LIMIT 1
$$;
GRANT EXECUTE ON FUNCTION public.verify_certificate(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
CREATE TRIGGER platform_settings_updated_at BEFORE UPDATE ON public.platform_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER organizations_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER events_updated_at BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER certificate_templates_updated_at BEFORE UPDATE ON public.certificate_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER participants_updated_at BEFORE UPDATE ON public.participants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.platform_settings (id) VALUES ('global_config');
INSERT INTO public.organizations (id, name, slug, tier, primary_email, primary_mobile, wallet_balance_credits, is_verified)
VALUES ('11111111-1111-4111-8111-111111111111', 'National Learning Collective', 'national-learning-collective', 'institutional_pro', 'events@example.org', '+91 90000 00000', 12480, true);
INSERT INTO public.events (id, organization_id, title, slug, event_type, start_date, end_date, venue_name, description_bilingual, rules_and_guidelines, co_hosts, sponsors, event_page_content, is_published, is_registration_open, is_completed)
VALUES (
  '22222222-2222-4222-8222-222222222222',
  '11111111-1111-4111-8111-111111111111',
  'Future Skills Summit 2026',
  'future-skills-summit-2026',
  'hybrid',
  '2026-11-18 04:30:00+00',
  '2026-11-18 12:30:00+00',
  'Bharat Mandapam, New Delhi',
  '{"en":"A national gathering for educators, students and industry leaders building practical pathways into tomorrow’s careers.","hi":"शिक्षकों, विद्यार्थियों और उद्योग नेतृत्व का राष्ट्रीय सम्मेलन, जहाँ भविष्य के करियर के लिए व्यावहारिक मार्ग बनाए जाते हैं।"}',
  'Please carry a valid photo ID. Entry opens at 09:00 IST. Digital badges are accepted at all gates.',
  '[{"name":"Skill India Mission"},{"name":"Digital Learning Forum"}]',
  '[{"name":"National Knowledge Network"},{"name":"Open Education Alliance"}]',
  '{"show_speakers":true,"speakers":[{"name":"Dr. Meera Rao","role":"Education Policy Lead"},{"name":"Arjun Malhotra","role":"Future of Work Researcher"},{"name":"Farah Khan","role":"Community Technology Director"}],"show_schedule":true,"schedule":[{"time":"10:00","title":"Opening keynote"},{"time":"11:15","title":"Skills labs and demonstrations"},{"time":"14:00","title":"Industry pathways panel"},{"time":"16:30","title":"Certificate desk opens"}],"show_downloads":true,"video_teaser_url":""}',
  true,
  true,
  false
);
INSERT INTO public.certificate_templates (id, organization_id, event_id, title, orientation, canvas_schema)
VALUES (
  '33333333-3333-4333-8333-333333333333',
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  'Future Skills Participation Certificate',
  'landscape',
  '{"dimensions":{"width":1754,"height":1240},"fields":{"recipient_name":{"x":877,"y":610,"fontSize":54,"fontFamily":"Noto Sans Devanagari","color":"#17211d","align":"center"},"secondary_text":{"x":877,"y":710,"fontSize":26,"fontFamily":"Noto Sans","color":"#4e5b55","align":"center"},"qr_code":{"x":1460,"y":950,"size":150}}}'
);
INSERT INTO public.participants (id, event_id, certificate_id, user_type, name_english, name_devanagari, mobile_number, email, organization_or_school, designation_or_grade, checkin_status, checkin_timestamp, certificate_hash_sha256, certificate_issued_at)
VALUES ('44444444-4444-4444-8444-444444444444', '22222222-2222-4222-8222-222222222222', 'CGM-2026-DEMO1', 'student', 'Aarav Sharma', 'आरव शर्मा', '+91 90000 00001', 'aarav@example.org', 'Government Model School', 'Grade 12', true, '2026-11-18 05:10:00+00', 'a5d42f7c8ea1c17adf7f4d759488ea19edbfadb734f90d58dc43cdfd163ef247', '2026-11-18 12:35:00+00');