CREATE TABLE IF NOT EXISTS public.hidden_pages (
  path TEXT PRIMARY KEY,
  hidden_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hidden_pages_hidden_at
  ON public.hidden_pages(hidden_at DESC);
