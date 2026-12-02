-- Run this once in Supabase SQL Editor (Project: s4s / pafutsmqpsgpmfyttswm)
-- https://supabase.com/dashboard/project/pafutsmqpsgpmfyttswm/sql/new

CREATE TABLE IF NOT EXISTS public.crossword_rooms (
  code TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Crossword',
  puzzle JSONB NOT NULL DEFAULT '{}'::jsonb,
  minutes INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'lobby',
  started_at BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL DEFAULT 0,
  players JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.crossword_rooms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dev_open_access" ON public.crossword_rooms;
CREATE POLICY "dev_open_access" ON public.crossword_rooms
  FOR ALL USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.crossword_word_bank (
  id BIGSERIAL PRIMARY KEY,
  word TEXT NOT NULL,
  question TEXT NOT NULL,
  letters INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT crossword_word_bank_word_question_key UNIQUE (word, question)
);

CREATE INDEX IF NOT EXISTS idx_crossword_word_bank_word ON public.crossword_word_bank (word);

ALTER TABLE public.crossword_word_bank ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "dev_open_access" ON public.crossword_word_bank;
CREATE POLICY "dev_open_access" ON public.crossword_word_bank
  FOR ALL USING (true) WITH CHECK (true);
