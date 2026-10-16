CREATE OR REPLACE FUNCTION private.can_manage_organization(_user_id uuid, _organization_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT private.has_role(_user_id, 'platform_admin', NULL)
      OR private.has_role(_user_id, 'org_admin', _organization_id)
      OR private.has_role(_user_id, 'event_manager', _organization_id)
$$;