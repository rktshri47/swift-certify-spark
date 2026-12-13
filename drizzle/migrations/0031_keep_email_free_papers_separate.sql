DROP INDEX public.event_abstracts_dedupe;
CREATE UNIQUE INDEX event_abstracts_dedupe ON public.event_abstracts (event_id, lower(author_email), lower(title)) WHERE author_email <> '';
COMMENT ON INDEX public.event_abstracts_dedupe IS 'Matching real author email and title prevent duplicate papers; empty contacts never identify an author.';