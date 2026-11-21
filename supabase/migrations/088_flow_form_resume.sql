-- Store the exact form a run is awaiting and the durable resumption state.
ALTER TABLE flow_runs
  ADD COLUMN IF NOT EXISTS waiting_form_session_id uuid REFERENCES flow_form_sessions(id) ON DELETE SET NULL;

ALTER TABLE flow_form_sessions
  ADD COLUMN IF NOT EXISTS resume_state text CHECK (resume_state IN ('queued', 'processing', 'advancing', 'completed', 'review')),
  ADD COLUMN IF NOT EXISTS resume_attempt_id uuid,
  ADD COLUMN IF NOT EXISTS resume_started_at timestamptz;

-- Existing open links remain valid only if they are the current form for the run.
UPDATE flow_runs AS run
SET waiting_form_session_id = latest.id
FROM (
  SELECT DISTINCT ON (session.flow_run_id, session.node_key) session.id, session.flow_run_id, session.node_key
  FROM flow_form_sessions AS session
  WHERE session.flow_run_id IS NOT NULL
  ORDER BY session.flow_run_id, session.node_key, session.created_at DESC, session.id DESC
) AS latest
JOIN flow_form_sessions AS session ON session.id = latest.id
WHERE run.id = latest.flow_run_id
  AND run.account_id = session.account_id
  AND run.flow_id = session.flow_id
  AND run.current_node_key = latest.node_key
  AND run.status = 'active'
  AND run.waiting_form_session_id IS NULL
  AND session.status = 'pending'
  AND session.expires_at > now();

-- Public links are served by token-aware service-role handlers.
DROP POLICY IF EXISTS account_members_manage_form_sessions ON flow_form_sessions;
