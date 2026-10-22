-- ============================================================
-- 059_conversation_assignment_visibility.sql
--
-- Restrict conversation visibility based on assignment:
-- - Conversations assigned to a specific agent are only visible to:
--   1) The assigned agent themselves
--   2) Account owners/admins (managers within the account)
--   3) Platform members (mega_admin/support) 
--   4) Reseller members (super_admin/support) for their accounts
-- - Unassigned conversations (queue) remain visible to account members
--   with agent+ role (so they can pick them up). Account admins/owners
--   always see all conversations regardless of assignment.
--
-- Reports/summaries of all attendances should only be visible to
-- managers (owner/admin/platform/reseller super_admin/support).
-- This migration enforces at DB level via RLS.
-- ============================================================

-- Drop and recreate conversations_select policy with assignment-based visibility
DROP POLICY IF EXISTS conversations_select ON conversations;

CREATE POLICY conversations_select ON conversations FOR SELECT USING (
  -- Platform members (mega_admin/support) see all conversations across all accounts
  (SELECT is_platform_member('support'))
  OR
  -- Reseller members see conversations for accounts in their reseller
  EXISTS (
    SELECT 1 FROM accounts a
    WHERE a.id = conversations.account_id
      AND a.reseller_id IS NOT NULL
      AND is_reseller_member(a.reseller_id, 'support')
  )
  OR
  -- Account members with assignment-based visibility
  (
    is_account_member(conversations.account_id)
    AND (
      -- Account managers (owner/admin) see ALL conversations in their account
      is_account_member(conversations.account_id, 'admin')
      OR
      -- Unassigned conversations in the queue are visible to agents who can pick them up
      conversations.assigned_agent_id IS NULL
      OR
      -- Assigned conversations are only visible to the assigned agent
      conversations.assigned_agent_id = auth.uid()
    )
  )
);

-- Also ensure conversations_update is properly restricted
DROP POLICY IF EXISTS conversations_update ON conversations;

CREATE POLICY conversations_update ON conversations FOR UPDATE USING (
  -- Platform/reseller managers see all
  (SELECT is_platform_member('support'))
  OR
  EXISTS (
    SELECT 1 FROM accounts a
    WHERE a.id = conversations.account_id
      AND a.reseller_id IS NOT NULL
      AND is_reseller_member(a.reseller_id, 'support')
  )
  OR
  -- Account managers can update any conversation in their account
  is_account_member(conversations.account_id, 'admin')
  OR
  -- Agents can only update conversations assigned to them or unassigned ones
  (
    is_account_member(conversations.account_id, 'agent')
    AND (
      conversations.assigned_agent_id IS NULL
      OR conversations.assigned_agent_id = auth.uid()
    )
  )
);

COMMENT ON POLICY conversations_select ON conversations IS 
'Visibility: platform/reseller managers see all; account admins/owners see all; agents see unassigned queue items or only conversations assigned to them';
