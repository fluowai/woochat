-- ============================================================
-- Migration 081: Full Typebot Feature Compatibility for Funnels (Flows)
-- ============================================================
-- Expands the flow_nodes.node_type CHECK constraint to support the
-- complete Typebot taxonomy without suppressing any native features:
--   - Bubbles: send_message, send_media, embed
--   - Inputs: collect_input, collect_number, collect_email,
--             collect_phone, collect_date, send_buttons, send_list,
--             rating, collect_file, payment
--   - Logic: start, condition, set_variable, wait_delay, redirect,
--            code_script, handoff, end
--   - Integrations: webhook, http_fetch, ai_chat, crm_lead,
--                   send_email, google_sheets, set_tag
-- ============================================================

ALTER TABLE flow_nodes
  DROP CONSTRAINT IF EXISTS flow_nodes_node_type_check;

ALTER TABLE flow_nodes
  ADD CONSTRAINT flow_nodes_node_type_check
  CHECK (node_type IN (
    'start',
    'send_message',
    'send_media',
    'embed',
    'collect_input',
    'collect_number',
    'collect_email',
    'collect_phone',
    'collect_date',
    'send_buttons',
    'send_list',
    'rating',
    'collect_file',
    'payment',
    'condition',
    'set_variable',
    'wait_delay',
    'redirect',
    'code_script',
    'handoff',
    'end',
    'webhook',
    'http_fetch',
    'ai_chat',
    'crm_lead',
    'send_email',
    'google_sheets',
    'set_tag'
  ));
