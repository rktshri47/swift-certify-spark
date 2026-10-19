CREATE TABLE public.event_paper_settings (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  deadline timestamptz,
  tracks jsonb NOT NULL DEFAULT '[]'::jsonb,
  word_limit integer NOT NULL DEFAULT 300,
  allow_ai_upload boolean NOT NULL DEFAULT true,
  souvenir jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.event_paper_settings TO service_role;
ALTER TABLE public.event_paper_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.event_abstracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  submission_no text NOT NULL UNIQUE,
  title text NOT NULL,
  track text,
  presentation_type text NOT NULL DEFAULT 'oral',
  abstract_text text NOT NULL,
  keywords text[] NOT NULL DEFAULT '{}',
  author_name text NOT NULL,
  author_email text NOT NULL,
  author_mobile text NOT NULL,
  author_affiliation text,
  co_authors jsonb NOT NULL DEFAULT '[]'::jsonb,
  figure_path text,
  figure_caption text,
  source_file_path text,
  intake_mode text NOT NULL DEFAULT 'text',
  status text NOT NULL DEFAULT 'submitted',
  in_souvenir boolean NOT NULL DEFAULT true,
  organizer_note text,
  participant_id uuid REFERENCES public.participants(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decided_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_abstracts_event_idx ON public.event_abstracts(event_id, created_at DESC);
CREATE UNIQUE INDEX event_abstracts_dedupe ON public.event_abstracts(event_id, lower(author_email), lower(title));
GRANT ALL ON public.event_abstracts TO service_role;
ALTER TABLE public.event_abstracts ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER event_abstracts_updated BEFORE UPDATE ON public.event_abstracts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER event_paper_settings_updated BEFORE UPDATE ON public.event_paper_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();