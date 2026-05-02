-- Session type enum
CREATE TYPE public.session_type AS ENUM ('essay', 'just_a_minute', 'conversation');

-- user_progress
CREATE TABLE public.user_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE UNIQUE,
  sessions_completed INTEGER NOT NULL DEFAULT 0,
  total_score NUMERIC NOT NULL DEFAULT 0,
  best_score NUMERIC NOT NULL DEFAULT 0,
  practice_hours NUMERIC NOT NULL DEFAULT 0,
  accuracy NUMERIC NOT NULL DEFAULT 0,
  clarity NUMERIC NOT NULL DEFAULT 0,
  fluency NUMERIC NOT NULL DEFAULT 0,
  pronunciation NUMERIC NOT NULL DEFAULT 0,
  professional_tone NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own progress" ON public.user_progress
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own progress" ON public.user_progress
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own progress" ON public.user_progress
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own progress" ON public.user_progress
  FOR DELETE USING (auth.uid() = user_id);

-- sessions
CREATE TABLE public.sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type public.session_type NOT NULL,
  topic TEXT NOT NULL,
  content TEXT,
  score NUMERIC,
  feedback JSONB,
  duration INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own sessions" ON public.sessions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own sessions" ON public.sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own sessions" ON public.sessions
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own sessions" ON public.sessions
  FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_sessions_user ON public.sessions(user_id, created_at DESC);

-- past_sessions
CREATE TABLE public.past_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  overall NUMERIC NOT NULL,
  accuracy NUMERIC NOT NULL,
  clarity NUMERIC NOT NULL,
  fluency NUMERIC NOT NULL,
  pronunciation NUMERIC NOT NULL,
  professional_tone NUMERIC NOT NULL
);

ALTER TABLE public.past_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own past sessions" ON public.past_sessions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own past sessions" ON public.past_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own past sessions" ON public.past_sessions
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own past sessions" ON public.past_sessions
  FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_past_sessions_user ON public.past_sessions(user_id, date DESC);

-- updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_user_progress_updated_at
  BEFORE UPDATE ON public.user_progress
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Auto-create user_progress on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_progress (user_id) VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();