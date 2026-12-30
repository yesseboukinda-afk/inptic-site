ALTER TABLE public.app_sessions
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS app_sessions_last_activity_idx
  ON public.app_sessions(last_activity_at);
