CREATE TABLE IF NOT EXISTS public.student_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  category TEXT NOT NULL DEFAULT 'Général',
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 20 AND 5000),
  author_user_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  author_email TEXT NOT NULL,
  author_phone TEXT NOT NULL,
  author_photo_path TEXT,
  image_paths JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_projects_created_at
ON public.student_projects(created_at DESC);
