CREATE TABLE public.event_online_settings (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  meeting_url text,
  join_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.event_online_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.event_online_settings TO service_role;
ALTER TABLE public.event_online_settings ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER event_online_settings_updated_at BEFORE UPDATE ON public.event_online_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
COMMENT ON TABLE public.event_online_settings IS 'Private joining details; server only. Never copy into events, which is publicly readable once published.';
COMMENT ON COLUMN public.events.virtual_meeting_url IS 'DEPRECATED: never used; published events are publicly readable. Replaced by event_online_settings.meeting_url';

ALTER TABLE public.participants ADD COLUMN attendance_mode text
  CONSTRAINT participants_attendance_mode_check CHECK (attendance_mode IS NULL OR attendance_mode = 'online');
COMMENT ON COLUMN public.participants.attendance_mode IS 'online = attended through the Join button or marked online by the organizer; NULL = attended at the venue, or not attended.';