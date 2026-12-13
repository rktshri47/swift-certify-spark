CREATE INDEX IF NOT EXISTS events_organization_id_idx ON public.events (organization_id);
CREATE INDEX IF NOT EXISTS user_roles_organization_id_idx ON public.user_roles (organization_id);
CREATE INDEX IF NOT EXISTS certificate_templates_organization_id_idx ON public.certificate_templates (organization_id);
CREATE INDEX IF NOT EXISTS certificate_templates_event_id_idx ON public.certificate_templates (event_id);
CREATE INDEX IF NOT EXISTS otp_challenges_event_id_idx ON public.otp_challenges (event_id);
CREATE INDEX IF NOT EXISTS audit_logs_event_id_idx ON public.audit_logs (event_id);
CREATE INDEX IF NOT EXISTS event_abstracts_participant_id_idx ON public.event_abstracts (participant_id);
CREATE INDEX IF NOT EXISTS event_payout_settings_payout_account_id_idx ON public.event_payout_settings (payout_account_id);
CREATE INDEX IF NOT EXISTS event_payouts_organization_id_idx ON public.event_payouts (organization_id);

-- Same conditions as before; the signed-in user is looked up once per query instead of once per row.
ALTER POLICY "Managers read audit logs" ON public.audit_logs
  USING ((organization_id IS NOT NULL) AND private.can_manage_organization((select auth.uid()), organization_id));

ALTER POLICY "Admins delete templates" ON public.certificate_templates
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid) OR private.has_role((select auth.uid()), 'org_admin'::app_role, organization_id));
ALTER POLICY "Managers create templates" ON public.certificate_templates
  WITH CHECK (private.can_manage_organization((select auth.uid()), organization_id));
ALTER POLICY "Managers update templates" ON public.certificate_templates
  USING (private.can_manage_organization((select auth.uid()), organization_id))
  WITH CHECK (private.can_manage_organization((select auth.uid()), organization_id));
ALTER POLICY "Organization staff read templates" ON public.certificate_templates
  USING (private.can_manage_organization((select auth.uid()), organization_id) OR private.has_role((select auth.uid()), 'volunteer'::app_role, organization_id));

ALTER POLICY "Users read own enquiries" ON public.enterprise_enquiries
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Admins delete events" ON public.events
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid) OR private.has_role((select auth.uid()), 'org_admin'::app_role, organization_id));
ALTER POLICY "Managers update events" ON public.events
  USING (private.can_manage_organization((select auth.uid()), organization_id))
  WITH CHECK (private.can_manage_organization((select auth.uid()), organization_id));

-- Signed-out visitors see published events only; signed-in people also see their organization's events.
DROP POLICY "Published events are public" ON public.events;
CREATE POLICY "Published events are public" ON public.events
  FOR SELECT TO anon USING (is_published = true);
CREATE POLICY "Signed-in read published or managed events" ON public.events
  FOR SELECT TO authenticated
  USING ((is_published = true) OR private.can_manage_organization((select auth.uid()), organization_id));

ALTER POLICY "Organization admins update organization" ON public.organizations
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid) OR private.has_role((select auth.uid()), 'org_admin'::app_role, id))
  WITH CHECK (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid) OR private.has_role((select auth.uid()), 'org_admin'::app_role, id));
ALTER POLICY "Organization members read organization" ON public.organizations
  USING (private.can_manage_organization((select auth.uid()), id) OR private.has_role((select auth.uid()), 'volunteer'::app_role, id));
ALTER POLICY "Platform admins create organizations" ON public.organizations
  WITH CHECK (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid));

ALTER POLICY "Event staff read participants" ON public.participants
  USING (EXISTS (SELECT 1 FROM public.events e
    WHERE e.id = participants.event_id
      AND (private.can_manage_organization((select auth.uid()), e.organization_id) OR private.has_role((select auth.uid()), 'volunteer'::app_role, e.organization_id))));

ALTER POLICY "Platform admins read settings" ON public.platform_settings
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid));
ALTER POLICY "Platform admins update settings" ON public.platform_settings
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid))
  WITH CHECK (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid));

ALTER POLICY "Platform admins manage staff contacts" ON public.staff_contacts
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid))
  WITH CHECK (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid));
ALTER POLICY "Staff read own contact" ON public.staff_contacts
  USING (user_id = (select auth.uid()));

ALTER POLICY "Platform admins manage roles" ON public.user_roles
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid))
  WITH CHECK (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid));
ALTER POLICY "Users read own roles" ON public.user_roles
  USING ((user_id = (select auth.uid())) OR private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid));

ALTER POLICY "Organization admins read wallet" ON public.wallet_transactions
  USING (private.has_role((select auth.uid()), 'platform_admin'::app_role, NULL::uuid) OR private.has_role((select auth.uid()), 'org_admin'::app_role, organization_id));