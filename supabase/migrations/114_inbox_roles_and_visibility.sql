-- Adds operational account roles and enforces role-based inbox visibility.

ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'coordinator';
ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'supervisor';
ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'bko';
ALTER TYPE public.account_role_enum ADD VALUE IF NOT EXISTS 'quality';

CREATE OR REPLACE FUNCTION public.is_account_member(
  target_account_id UUID,
  min_role public.account_role_enum DEFAULT 'viewer'
) RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.account_id = target_account_id
      AND CASE p.account_role
        WHEN 'owner' THEN 6 WHEN 'admin' THEN 5 WHEN 'coordinator' THEN 4
        WHEN 'supervisor' THEN 3 WHEN 'bko' THEN 3 WHEN 'quality' THEN 3
        WHEN 'agent' THEN 2 WHEN 'viewer' THEN 1 END >= CASE min_role
        WHEN 'owner' THEN 6 WHEN 'admin' THEN 5 WHEN 'coordinator' THEN 4
        WHEN 'supervisor' THEN 3 WHEN 'bko' THEN 3 WHEN 'quality' THEN 3
        WHEN 'agent' THEN 2 WHEN 'viewer' THEN 1 END
  );
$$;

DROP POLICY IF EXISTS whatsapp_channels_select ON public.whatsapp_channels;
CREATE POLICY whatsapp_channels_select ON public.whatsapp_channels
  FOR SELECT USING (is_account_member(account_id, 'supervisor'));

DROP POLICY IF EXISTS account_invitations_select ON public.account_invitations;
CREATE POLICY account_invitations_select ON public.account_invitations
  FOR SELECT USING (is_account_member(account_id, 'supervisor'));
DROP POLICY IF EXISTS account_invitations_modify ON public.account_invitations;
CREATE POLICY account_invitations_modify ON public.account_invitations
  FOR ALL USING (is_account_member(account_id, 'supervisor'))
  WITH CHECK (is_account_member(account_id, 'supervisor'));

DROP POLICY IF EXISTS conversations_select ON public.conversations;
CREATE POLICY conversations_select ON public.conversations FOR SELECT USING (
  (SELECT is_platform_member('support'))
  OR EXISTS (
    SELECT 1 FROM public.accounts a
    WHERE a.id = conversations.account_id AND a.reseller_id IS NOT NULL
      AND is_reseller_member(a.reseller_id, 'support')
  )
  OR (
    is_account_member(conversations.account_id, 'viewer')
    AND (is_account_member(conversations.account_id, 'supervisor')
      OR conversations.assigned_agent_id = auth.uid())
  )
);

COMMENT ON POLICY conversations_select ON public.conversations IS
  'Managers see all account conversations; attendants see only conversations assigned to themselves.';
