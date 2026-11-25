-- 107_team_sectors_and_strict_assignment_visibility.sql
--
-- Adds an optional sector directory for account teams and makes the
-- assignment rule strict: agents only see conversations assigned to them.
-- Owners/admins retain account-wide visibility. The existing account_role
-- hierarchy remains the access-level source of truth.

CREATE TABLE IF NOT EXISTS public.team_sectors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (account_id, slug)
);

ALTER TABLE public.team_sectors ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_team_sectors_account_active
  ON public.team_sectors(account_id, active);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS sector_id UUID REFERENCES public.team_sectors(id) ON DELETE SET NULL;

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS sector_id UUID REFERENCES public.team_sectors(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_sector_id ON public.profiles(sector_id);
CREATE INDEX IF NOT EXISTS idx_conversations_sector_id ON public.conversations(sector_id);
CREATE INDEX IF NOT EXISTS idx_conversations_assigned_agent_id
  ON public.conversations(assigned_agent_id);

-- Preserve existing assignments when sectors are introduced.
UPDATE public.conversations c
SET sector_id = p.sector_id
FROM public.profiles p
WHERE c.assigned_agent_id = p.user_id
  AND c.sector_id IS NULL
  AND p.sector_id IS NOT NULL;

DROP POLICY IF EXISTS team_sectors_select ON public.team_sectors;
CREATE POLICY team_sectors_select ON public.team_sectors
  FOR SELECT TO authenticated
  USING (is_account_member(account_id));

DROP POLICY IF EXISTS team_sectors_insert ON public.team_sectors;
CREATE POLICY team_sectors_insert ON public.team_sectors
  FOR INSERT TO authenticated
  WITH CHECK (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS team_sectors_update ON public.team_sectors;
CREATE POLICY team_sectors_update ON public.team_sectors
  FOR UPDATE TO authenticated
  USING (is_account_member(account_id, 'admin'))
  WITH CHECK (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS team_sectors_delete ON public.team_sectors;
CREATE POLICY team_sectors_delete ON public.team_sectors
  FOR DELETE TO authenticated
  USING (is_account_member(account_id, 'admin'));

DROP POLICY IF EXISTS conversations_select ON public.conversations;
CREATE POLICY conversations_select ON public.conversations FOR SELECT USING (
  (SELECT is_platform_member('support'))
  OR EXISTS (
    SELECT 1 FROM public.accounts a
    WHERE a.id = conversations.account_id
      AND a.reseller_id IS NOT NULL
      AND is_reseller_member(a.reseller_id, 'support')
  )
  OR (
    is_account_member(conversations.account_id)
    AND (
      is_account_member(conversations.account_id, 'admin')
      OR conversations.assigned_agent_id = auth.uid()
    )
  )
);

COMMENT ON COLUMN public.profiles.sector_id IS
  'Optional team sector; account_role remains the access-level source of truth.';
COMMENT ON POLICY conversations_select ON public.conversations IS
  'Owners/admins see account conversations; agents/viewers see only assigned conversations; platform/reseller support retains its existing support scope.';
