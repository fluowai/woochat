-- ============================================================
-- Migration 082: Advanced Funnel Features (A/B Testing & Meta Flows)
-- ============================================================
-- Expands the flow_nodes.node_type CHECK constraint to support:
--   - ab_split: Split traffic between branches A and B with weighted percentage
--   - meta_flow: WhatsApp Native Interactive Flows (Meta Forms)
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
    'ab_split',
    'meta_flow',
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
