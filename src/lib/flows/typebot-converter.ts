import type { BuilderNode } from '@/components/flows/shared';
import type { KeywordTriggerConfig } from './types';

// ============================================================
// Typebot Native Schema Definition (Typebot v2/v3/v6 format)
// ============================================================

export interface TypebotBlockItem {
  id: string;
  content?: string;
  outgoingEdgeId?: string;
}

export interface TypebotBlock {
  id: string;
  type: string;
  content?: Record<string, unknown>;
  options?: Record<string, unknown>;
  outgoingEdgeId?: string;
  items?: TypebotBlockItem[];
}

export interface TypebotGroup {
  id: string;
  title: string;
  graphCoordinates?: { x: number; y: number };
  blocks: TypebotBlock[];
}

export interface TypebotEdge {
  id: string;
  from: {
    blockId?: string;
    itemId?: string;
    groupId?: string;
  };
  to: {
    groupId?: string;
    blockId?: string;
  };
}

export interface TypebotVariable {
  id: string;
  name: string;
  value?: string;
}

export interface TypebotSchema {
  version?: string;
  id?: string;
  name?: string;
  groups?: TypebotGroup[];
  edges?: TypebotEdge[];
  variables?: TypebotVariable[];
}

/**
 * Extract plain text string from Typebot richText slate structure.
 */
function extractRichText(richText: unknown): string {
  if (!richText) return '';
  if (typeof richText === 'string') return richText;
  if (!Array.isArray(richText)) return '';

  const texts: string[] = [];
  for (const node of richText) {
    if (typeof node === 'object' && node !== null) {
      const children = (node as { children?: unknown[] }).children;
      if (Array.isArray(children)) {
        for (const child of children) {
          if (typeof child === 'object' && child !== null && 'text' in child) {
            texts.push(String((child as { text: unknown }).text || ''));
          }
        }
      }
    }
  }
  return texts.join('\n').trim();
}

/**
 * Import a Typebot .json export into WACRM BuilderNode[] format.
 */
export function importFromTypebot(rawJson: unknown): {
  name: string;
  trigger_config: KeywordTriggerConfig;
  nodes: BuilderNode[];
} {
  const schema = (typeof rawJson === 'object' && rawJson !== null
    ? rawJson
    : {}) as TypebotSchema;

  const flowName = schema.name?.trim() || 'Funil Importado do Typebot';
  const groups = schema.groups || [];
  const edges = schema.edges || [];

  const nodes: BuilderNode[] = [];
  const edgeTargetMap = new Map<string, string>(); // edgeId -> targetNodeKey
  const blockToNodeKey = new Map<string, string>(); // blockId -> node_key

  // Index the edges: find target node for each edge
  for (const edge of edges) {
    if (!edge.id) continue;
    let targetBlockId = edge.to?.blockId;
    if (!targetBlockId && edge.to?.groupId) {
      const targetGroup = groups.find((g) => g.id === edge.to.groupId);
      targetBlockId = targetGroup?.blocks?.[0]?.id;
    }
    if (targetBlockId) {
      edgeTargetMap.set(edge.id, `node_${targetBlockId.replace(/[^a-zA-Z0-9_]/g, '_')}`);
    }
  }

  // Pre-index all block IDs
  for (const g of groups) {
    for (const b of g.blocks || []) {
      const nodeKey = `node_${b.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      blockToNodeKey.set(b.id, nodeKey);
    }
  }

  let startTargetKey = '';

  // Process groups and their blocks into BuilderNode items
  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const group = groups[gIdx];
    const baseX = group.graphCoordinates?.x ?? gIdx * 340;
    const baseY = group.graphCoordinates?.y ?? 100;
    const blocks = group.blocks || [];

    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const block = blocks[bIdx];
      const nodeKey = blockToNodeKey.get(block.id) || `node_${gIdx}_${bIdx}`;

      if (!startTargetKey) {
        startTargetKey = nodeKey;
      }

      // Default next key is next block in same group or outgoing edge
      let nextKey: string = '';
      if (block.outgoingEdgeId && edgeTargetMap.has(block.outgoingEdgeId)) {
        nextKey = edgeTargetMap.get(block.outgoingEdgeId)!;
      } else if (bIdx + 1 < blocks.length) {
        nextKey = blockToNodeKey.get(blocks[bIdx + 1].id) || '';
      }

      const posX = baseX;
      const posY = baseY + bIdx * 180;

      const blockType = (block.type || '').toLowerCase();
      const content = block.content || {};
      const options = block.options || {};

      switch (blockType) {
        case 'text': {
          const body =
            extractRichText(content.richText) ||
            String(content.text || '') ||
            'Mensagem';
          nodes.push({
            node_key: nodeKey,
            node_type: 'send_message',
            position_x: posX,
            position_y: posY,
            config: {
              text: body,
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'image':
        case 'video':
        case 'audio': {
          const wooChatVoice = (content as { woochat_voice?: { text?: string; voice_profile_id?: string; speed?: number } }).woochat_voice;
          if (wooChatVoice) {
            nodes.push({ node_key: nodeKey, node_type: 'send_voice', position_x: posX, position_y: posY, config: { text: String(wooChatVoice.text || ''), voice_profile_id: String(wooChatVoice.voice_profile_id || 'woochat-consultant-pt'), speed: Number(wooChatVoice.speed || 1), next_node_key: nextKey } });
            break;
          }
          const kind = blockType === 'audio' ? 'audio' : blockType === 'video' ? 'video' : 'image';
          const url = String(content.url || options.url || '');
          nodes.push({
            node_key: nodeKey,
            node_type: 'send_media',
            position_x: posX,
            position_y: posY,
            config: {
              media_type: kind,
              media_url: url,
              caption: String(content.caption || ''),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'choice':
        case 'buttons': {
          const items = block.items || [];
          if (items.length <= 3) {
            const buttons = items.map((item, idx) => {
              const itemNext = item.outgoingEdgeId
                ? edgeTargetMap.get(item.outgoingEdgeId) || nextKey
                : nextKey;
              return {
                reply_id: `opt_${idx + 1}`,
                title: item.content?.trim() || `Opção ${idx + 1}`,
                next_node_key: itemNext,
              };
            });
            nodes.push({
              node_key: nodeKey,
              node_type: 'send_buttons',
              position_x: posX,
              position_y: posY,
              config: {
                text: extractRichText(content.richText) || 'Escolha uma opção:',
                buttons,
              },
            });
          } else {
            // More than 3 items: map to send_list
            const rows = items.map((item, idx) => {
              const itemNext = item.outgoingEdgeId
                ? edgeTargetMap.get(item.outgoingEdgeId) || nextKey
                : nextKey;
              return {
                reply_id: `row_${idx + 1}`,
                title: item.content?.trim() || `Item ${idx + 1}`,
                next_node_key: itemNext,
              };
            });
            nodes.push({
              node_key: nodeKey,
              node_type: 'send_list',
              position_x: posX,
              position_y: posY,
              config: {
                text: extractRichText(content.richText) || 'Selecione uma opção:',
                button_label: 'Ver opções',
                sections: [
                  {
                    title: 'Opções',
                    rows,
                  },
                ],
              },
            });
          }
          break;
        }

        case 'number input':
        case 'number': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'collect_number',
            position_x: posX,
            position_y: posY,
            config: {
              prompt_text: extractRichText(content.richText) || 'Digite um número:',
              var_key: String(options.variableId || 'numero').replace(/[^a-zA-Z0-9_]/g, '_'),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'email input':
        case 'email': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'collect_email',
            position_x: posX,
            position_y: posY,
            config: {
              prompt_text: extractRichText(content.richText) || 'Qual o seu e-mail?',
              var_key: String(options.variableId || 'email').replace(/[^a-zA-Z0-9_]/g, '_'),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'phone input':
        case 'phone': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'collect_phone',
            position_x: posX,
            position_y: posY,
            config: {
              prompt_text: extractRichText(content.richText) || 'Qual o seu telefone WhatsApp?',
              var_key: String(options.variableId || 'telefone').replace(/[^a-zA-Z0-9_]/g, '_'),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'date input':
        case 'date': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'collect_date',
            position_x: posX,
            position_y: posY,
            config: {
              prompt_text: extractRichText(content.richText) || 'Escolha uma data:',
              var_key: String(options.variableId || 'data').replace(/[^a-zA-Z0-9_]/g, '_'),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'rating': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'rating',
            position_x: posX,
            position_y: posY,
            config: {
              prompt_text: extractRichText(content.richText) || 'Como você avalia nosso atendimento?',
              scale: '1-5',
              var_key: String(options.variableId || 'nota').replace(/[^a-zA-Z0-9_]/g, '_'),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'file input':
        case 'file': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'collect_file',
            position_x: posX,
            position_y: posY,
            config: {
              prompt_text: extractRichText(content.richText) || 'Envie o arquivo solicitado:',
              var_key: String(options.variableId || 'arquivo').replace(/[^a-zA-Z0-9_]/g, '_'),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'set variable':
        case 'setvariable': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'set_variable',
            position_x: posX,
            position_y: posY,
            config: {
              var_key: String(options.variableId || 'var').replace(/[^a-zA-Z0-9_]/g, '_'),
              value: String(options.expression || options.value || ''),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'wait': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'wait_delay',
            position_x: posX,
            position_y: posY,
            config: {
              delay_seconds: Number(options.seconds || 2),
              show_typing: true,
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'redirect': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'redirect',
            position_x: posX,
            position_y: posY,
            config: {
              url: String(options.url || ''),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'code':
        case 'script': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'code_script',
            position_x: posX,
            position_y: posY,
            config: {
              code: String(options.content || ''),
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'webhook':
        case 'httprequest': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'webhook',
            position_x: posX,
            position_y: posY,
            config: {
              url: String(options.url || ''),
              method: (String(options.method || 'POST').toUpperCase() as any) || 'POST',
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'openai': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'ai_chat',
            position_x: posX,
            position_y: posY,
            config: {
              system_prompt: String(options.prompt || 'Você é um atendente inteligente.'),
              save_to_var: 'ai_reply',
              next_node_key: nextKey,
            },
          });
          break;
        }

        case 'abtest':
        case 'ab_split': {
          nodes.push({
            node_key: nodeKey,
            node_type: 'ab_split',
            position_x: posX,
            position_y: posY,
            config: {
              split_percentage: 50,
              branch_a_next_node_key: nextKey,
              branch_b_next_node_key: '',
            },
          });
          break;
        }

        default: {
          // Open question / text input fallback
          nodes.push({
            node_key: nodeKey,
            node_type: 'collect_input',
            position_x: posX,
            position_y: posY,
            config: {
              prompt_text: extractRichText(content.richText) || 'Como posso te ajudar?',
              var_key: 'resposta',
              next_node_key: nextKey,
            },
          });
          break;
        }
      }
    }
  }

  // Prepend standard Start node
  const startNode: BuilderNode = {
    node_key: 'node_start',
    node_type: 'start',
    position_x: 40,
    position_y: 100,
    config: {
      next_node_key: startTargetKey || (nodes[0]?.node_key ?? ''),
    },
  };

  const finalNodes = [startNode, ...nodes];

  return {
    name: flowName,
    trigger_config: {
      keywords: ['oi', 'ola', 'menu'],
      match_type: 'contains',
    },
    nodes: finalNodes,
  };
}

/**
 * Export WACRM BuilderNode[] tree into standard Typebot .json format.
 */
export function exportToTypebot(
  flow: { name: string; trigger_config?: unknown },
  nodes: BuilderNode[],
): TypebotSchema {
  const groups: TypebotGroup[] = [];
  const edges: TypebotEdge[] = [];
  const variables: TypebotVariable[] = [];

  // Group each non-start node into a dedicated Typebot group with visual layout coordinates
  let edgeCounter = 1;

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.node_type === 'start') {
      const next = (node.config as { next_node_key?: string }).next_node_key;
      if (next) {
        edges.push({
          id: `edge_${edgeCounter++}`,
          from: { groupId: 'group_start' },
          to: { groupId: `group_${next}` },
        });
      }
      continue;
    }

    const groupId = `group_${node.node_key}`;
    const blockId = `block_${node.node_key}`;
    const cfg = node.config as Record<string, unknown>;

    let blockType = 'text';
    let content: Record<string, unknown> = {};
    let options: Record<string, unknown> = {};
    let items: TypebotBlockItem[] | undefined;
    let outgoingEdgeId: string | undefined;

    const nextKey = typeof cfg.next_node_key === 'string' ? cfg.next_node_key : '';
    if (nextKey) {
      outgoingEdgeId = `edge_${edgeCounter++}`;
      edges.push({
        id: outgoingEdgeId,
        from: { blockId },
        to: { groupId: `group_${nextKey}` },
      });
    }

    switch (node.node_type) {
      case 'send_message': {
        blockType = 'text';
        content = {
          richText: [{ children: [{ text: String(cfg.text || '') }] }],
        };
        break;
      }
      case 'send_media': {
        const kind = String(cfg.media_type || 'image');
        blockType = kind === 'video' ? 'video' : kind === 'audio' ? 'audio' : 'image';
        content = {
          url: String(cfg.media_url || ''),
          caption: String(cfg.caption || ''),
        };
        break;
      }
      case 'send_voice': {
        blockType = 'audio';
        content = {
          url: '',
          caption: String(cfg.text || ''),
          woochat_voice: {
            text: String(cfg.text || ''),
            voice_profile_id: String(cfg.voice_profile_id || 'woochat-consultant-pt'),
            speed: Number(cfg.speed || 1),
          },
        };
        break;
      }
      case 'send_buttons': {
        blockType = 'choice';
        const buttons = Array.isArray(cfg.buttons) ? (cfg.buttons as Array<{ title?: string; next_node_key?: string }>) : [];
        items = buttons.map((b, idx) => {
          let itemEdgeId: string | undefined;
          if (b.next_node_key) {
            itemEdgeId = `edge_${edgeCounter++}`;
            edges.push({
              id: itemEdgeId,
              from: { itemId: `item_${node.node_key}_${idx}` },
              to: { groupId: `group_${b.next_node_key}` },
            });
          }
          return {
            id: `item_${node.node_key}_${idx}`,
            content: b.title || `Opção ${idx + 1}`,
            outgoingEdgeId: itemEdgeId,
          };
        });
        break;
      }
      case 'collect_number': {
        blockType = 'number input';
        options = { variableId: String(cfg.var_key || 'numero') };
        content = { richText: [{ children: [{ text: String(cfg.prompt_text || '') }] }] };
        break;
      }
      case 'collect_email': {
        blockType = 'email input';
        options = { variableId: String(cfg.var_key || 'email') };
        content = { richText: [{ children: [{ text: String(cfg.prompt_text || '') }] }] };
        break;
      }
      case 'collect_phone': {
        blockType = 'phone input';
        options = { variableId: String(cfg.var_key || 'telefone') };
        content = { richText: [{ children: [{ text: String(cfg.prompt_text || '') }] }] };
        break;
      }
      case 'rating': {
        blockType = 'rating';
        options = { variableId: String(cfg.var_key || 'nota') };
        content = { richText: [{ children: [{ text: String(cfg.prompt_text || '') }] }] };
        break;
      }
      case 'set_variable': {
        blockType = 'set variable';
        options = {
          variableId: String(cfg.var_key || 'var'),
          expression: String(cfg.value || ''),
        };
        break;
      }
      case 'wait_delay': {
        blockType = 'wait';
        options = { seconds: Number(cfg.delay_seconds || 2) };
        break;
      }
      case 'redirect': {
        blockType = 'redirect';
        options = { url: String(cfg.url || '') };
        break;
      }
      case 'webhook':
      case 'http_fetch': {
        blockType = 'httpRequest';
        options = {
          url: String(cfg.url || ''),
          method: String(cfg.method || 'POST'),
        };
        break;
      }
      case 'ai_chat': {
        blockType = 'openai';
        options = { prompt: String(cfg.system_prompt || '') };
        break;
      }
      default: {
        blockType = 'text';
        content = { richText: [{ children: [{ text: String((cfg.prompt_text as string) || (cfg.text as string) || '') }] }] };
        break;
      }
    }

    groups.push({
      id: groupId,
      title: node.node_key,
      graphCoordinates: {
        x: node.position_x ?? i * 320,
        y: node.position_y ?? 100,
      },
      blocks: [
        {
          id: blockId,
          type: blockType,
          content,
          options,
          items,
          outgoingEdgeId,
        },
      ],
    });
  }

  return {
    version: '6',
    name: flow.name,
    groups,
    edges,
    variables,
  };
}
