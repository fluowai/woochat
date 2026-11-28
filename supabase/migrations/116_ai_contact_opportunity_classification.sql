-- Distinguishes relationship contacts from real commercial opportunities.
-- Idempotent so it is safe to apply after the existing conversation migrations.
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS commercial_classification TEXT NOT NULL DEFAULT 'contact'
    CHECK (commercial_classification IN ('contact', 'opportunity')),
  ADD COLUMN IF NOT EXISTS commercial_confidence NUMERIC(4,3),
  ADD COLUMN IF NOT EXISTS commercial_reason TEXT,
  ADD COLUMN IF NOT EXISTS commercial_last_evaluated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_conversations_commercial_classification
  ON public.conversations(account_id, commercial_classification);
