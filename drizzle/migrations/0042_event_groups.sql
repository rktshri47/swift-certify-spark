ALTER TABLE public.events
  ADD COLUMN groups_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN group_max_size integer NOT NULL DEFAULT 4 CHECK (group_max_size BETWEEN 2 AND 50),
  ADD COLUMN group_switch_allowed boolean NOT NULL DEFAULT true,
  ADD COLUMN group_lock_at timestamptz;

CREATE TABLE public.event_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 60),
  name_key text GENERATED ALWAYS AS (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) STORED,
  group_code text NOT NULL,
  invite_token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  lead_participant_id uuid REFERENCES public.participants(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT event_groups_name_unique UNIQUE (event_id, name_key),
  CONSTRAINT event_groups_code_unique UNIQUE (event_id, group_code)
);
CREATE INDEX event_groups_lead_idx ON public.event_groups (lead_participant_id);
REVOKE ALL ON public.event_groups FROM anon, authenticated;
GRANT ALL ON public.event_groups TO service_role;
ALTER TABLE public.event_groups ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER event_groups_updated_at BEFORE UPDATE ON public.event_groups FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.participants
  ADD COLUMN group_id uuid REFERENCES public.event_groups(id) ON DELETE SET NULL,
  ADD COLUMN group_joined_at timestamptz,
  ADD COLUMN wanted_group_id uuid REFERENCES public.event_groups(id) ON DELETE SET NULL,
  ADD COLUMN issued_group_name text,
  ADD COLUMN issued_group_role text;
CREATE INDEX participants_group_idx ON public.participants (group_id) WHERE group_id IS NOT NULL;
CREATE INDEX participants_wanted_group_idx ON public.participants (wanted_group_id) WHERE wanted_group_id IS NOT NULL;

ALTER TABLE public.pending_registrations
  ADD COLUMN wanted_group_id uuid REFERENCES public.event_groups(id) ON DELETE SET NULL;
CREATE INDEX pending_registrations_wanted_group_idx ON public.pending_registrations (wanted_group_id) WHERE wanted_group_id IS NOT NULL;

-- Puts one person into a group. Every route (invite link, payment, organizer) uses this, so the last place is never given twice.
CREATE FUNCTION public.join_event_group(_participant uuid, _group uuid, _by_staff boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p record; g record; e record; n int;
BEGIN
  SELECT id, event_id, group_id, payment_status, certificate_issued_at INTO p FROM participants WHERE id = _participant FOR UPDATE;
  IF p.id IS NULL THEN RETURN 'not_found'; END IF;
  -- Both groups are locked in one fixed order, so two people swapping groups cannot block each other.
  PERFORM 1 FROM event_groups WHERE id IN (_group, p.group_id) ORDER BY id FOR UPDATE;
  SELECT id, event_id INTO g FROM event_groups WHERE id = _group;
  IF g.id IS NULL OR g.event_id <> p.event_id THEN RETURN 'not_found'; END IF;
  SELECT groups_enabled, group_max_size, group_switch_allowed, group_lock_at, is_completed INTO e FROM events WHERE id = p.event_id;
  IF NOT e.groups_enabled THEN RETURN 'off'; END IF;
  IF p.group_id = _group THEN
    UPDATE participants SET wanted_group_id = NULL WHERE id = p.id AND wanted_group_id IS NOT NULL;
    RETURN 'joined';
  END IF;
  IF NOT _by_staff THEN
    IF e.is_completed OR p.certificate_issued_at IS NOT NULL OR e.group_lock_at <= now() THEN RETURN 'locked'; END IF;
    IF p.group_id IS NOT NULL AND NOT e.group_switch_allowed THEN RETURN 'no_switch'; END IF;
  END IF;
  SELECT count(*) INTO n FROM participants WHERE group_id = _group;
  IF n >= e.group_max_size THEN RETURN 'full'; END IF;
  IF NOT _by_staff AND p.payment_status = 'pending' THEN
    UPDATE participants SET wanted_group_id = _group WHERE id = p.id;
    RETURN 'fee';
  END IF;
  UPDATE participants SET group_id = _group, group_joined_at = now(), wanted_group_id = NULL WHERE id = p.id;
  RETURN 'joined';
END $$;

-- Makes a group with this person as lead. An empty name means "<name>'s Group", numbered when it is already used.
CREATE FUNCTION public.create_event_group(_participant uuid, _name text DEFAULT NULL, _by_staff boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p record; e record; base text; wanted text; code text; gid uuid; broke text; i int := 1; tries int := 0;
BEGIN
  SELECT id, event_id, group_id, name_english, payment_status, certificate_issued_at INTO p FROM participants WHERE id = _participant FOR UPDATE;
  IF p.id IS NULL THEN RETURN jsonb_build_object('status', 'not_found'); END IF;
  SELECT groups_enabled, group_lock_at, is_completed INTO e FROM events WHERE id = p.event_id;
  IF NOT e.groups_enabled THEN RETURN jsonb_build_object('status', 'off'); END IF;
  IF NOT _by_staff THEN
    IF e.is_completed OR p.certificate_issued_at IS NOT NULL OR e.group_lock_at <= now() THEN RETURN jsonb_build_object('status', 'locked'); END IF;
    IF p.payment_status = 'pending' THEN RETURN jsonb_build_object('status', 'fee'); END IF;
    IF p.group_id IS NOT NULL THEN RETURN jsonb_build_object('status', 'has_group'); END IF;
  END IF;
  base := regexp_replace(btrim(COALESCE(_name, '')), '\s+', ' ', 'g');
  IF base <> '' AND char_length(base) NOT BETWEEN 2 AND 60 THEN RETURN jsonb_build_object('status', 'bad_name'); END IF;
  wanted := CASE WHEN base = '' THEN btrim(left(regexp_replace(btrim(p.name_english), '\s+', ' ', 'g'), 45)) || '''s Group' ELSE base END;
  LOOP
    tries := tries + 1;
    IF tries > 300 THEN RETURN jsonb_build_object('status', 'failed'); END IF;
    code := 'GRP-' || CASE WHEN tries <= 20 THEN (1000 + floor(random() * 9000))::int ELSE (100000 + floor(random() * 900000))::int END;
    BEGIN
      INSERT INTO event_groups (event_id, name, group_code, lead_participant_id)
        VALUES (p.event_id, wanted || CASE WHEN i > 1 THEN ' ' || i ELSE '' END, code, p.id) RETURNING id INTO gid;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      GET STACKED DIAGNOSTICS broke = CONSTRAINT_NAME;
      IF broke = 'event_groups_name_unique' THEN
        IF base <> '' THEN RETURN jsonb_build_object('status', 'name_taken'); END IF;
        i := i + 1;
      END IF;
    END;
  END LOOP;
  UPDATE participants SET group_id = gid, group_joined_at = now(), wanted_group_id = NULL WHERE id = p.id;
  RETURN jsonb_build_object('status', 'created', 'group_id', gid);
END $$;

CREATE FUNCTION public.leave_event_group(_participant uuid, _by_staff boolean DEFAULT false)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE p record; e record;
BEGIN
  SELECT id, event_id, group_id, certificate_issued_at INTO p FROM participants WHERE id = _participant FOR UPDATE;
  IF p.id IS NULL THEN RETURN 'not_found'; END IF;
  SELECT group_switch_allowed, group_lock_at, is_completed INTO e FROM events WHERE id = p.event_id;
  IF NOT _by_staff THEN
    IF e.is_completed OR p.certificate_issued_at IS NOT NULL OR e.group_lock_at <= now() THEN RETURN 'locked'; END IF;
    IF p.group_id IS NOT NULL AND NOT e.group_switch_allowed THEN RETURN 'no_switch'; END IF;
  END IF;
  UPDATE participants SET group_id = NULL, group_joined_at = NULL, wanted_group_id = NULL WHERE id = p.id;
  RETURN 'left';
END $$;

-- A group never stays without a lead, and an empty group disappears (also when a registration is cancelled).
CREATE FUNCTION public.tidy_group_after_leave()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE nxt uuid; cur uuid;
BEGIN
  IF OLD.group_id IS NULL THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.group_id IS NOT DISTINCT FROM OLD.group_id THEN RETURN NULL; END IF;
  SELECT lead_participant_id INTO cur FROM event_groups WHERE id = OLD.group_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT id INTO nxt FROM participants WHERE group_id = OLD.group_id ORDER BY group_joined_at NULLS LAST, created_at, id LIMIT 1;
  IF nxt IS NULL THEN
    DELETE FROM event_groups WHERE id = OLD.group_id;
  ELSIF cur IS NULL OR cur = OLD.id THEN
    UPDATE event_groups SET lead_participant_id = nxt WHERE id = OLD.group_id;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER participants_tidy_group AFTER UPDATE OF group_id OR DELETE ON public.participants
  FOR EACH ROW EXECUTE FUNCTION public.tidy_group_after_leave();

-- Someone who came through an invite joins as soon as no fee is due, whichever way the fee was settled.
CREATE FUNCTION public.join_wanted_group()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.wanted_group_id IS NULL OR NEW.payment_status = 'pending' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND OLD.payment_status IS DISTINCT FROM 'pending' THEN RETURN NULL; END IF;
  BEGIN
    PERFORM join_event_group(NEW.id, NEW.wanted_group_id, false);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'group join after payment failed: %', SQLERRM;
  END;
  RETURN NULL;
END $$;
CREATE TRIGGER participants_join_wanted_group AFTER INSERT OR UPDATE OF payment_status ON public.participants
  FOR EACH ROW EXECUTE FUNCTION public.join_wanted_group();

-- What an issued certificate says about the group is written once, when it is issued.
CREATE FUNCTION public.freeze_issued_group()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.certificate_issued_at IS NULL THEN
    NEW.issued_group_name := NULL; NEW.issued_group_role := NULL;
  ELSIF OLD.certificate_issued_at IS NULL THEN
    NEW.issued_group_name := NULL; NEW.issued_group_role := NULL;
    IF NEW.group_id IS NOT NULL THEN
      SELECT g.name, CASE WHEN g.lead_participant_id = NEW.id THEN 'lead' ELSE 'member' END
        INTO NEW.issued_group_name, NEW.issued_group_role
        FROM event_groups g JOIN events e ON e.id = g.event_id
        WHERE g.id = NEW.group_id AND e.groups_enabled;
    END IF;
  ELSE
    NEW.issued_group_name := OLD.issued_group_name; NEW.issued_group_role := OLD.issued_group_role;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER participants_freeze_group BEFORE UPDATE ON public.participants
  FOR EACH ROW EXECUTE FUNCTION public.freeze_issued_group();

REVOKE ALL ON FUNCTION public.join_event_group(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_event_group(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leave_event_group(uuid, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.tidy_group_after_leave() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.join_wanted_group() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.freeze_issued_group() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_event_group(uuid, uuid, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.create_event_group(uuid, text, boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.leave_event_group(uuid, boolean) TO service_role;