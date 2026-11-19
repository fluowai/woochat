import { describe, expect, it } from 'vitest';
import { exportToTypebot, importFromTypebot } from './typebot-converter';
import type { BuilderNode } from '@/components/flows/shared';

describe('typebot-converter', () => {
  it('imports a native Typebot JSON with text, choice, inputs, and edges', () => {
    const rawTypebot = {
      name: 'Onboarding Imobiliária',
      groups: [
        {
          id: 'grp_welcome',
          title: 'Boas-vindas',
          graphCoordinates: { x: 100, y: 150 },
          blocks: [
            {
              id: 'blk_text_1',
              type: 'text',
              content: {
                richText: [
                  {
                    children: [{ text: 'Olá! Sou a assistente virtual da Imobiliária.' }],
                  },
                ],
              },
              outgoingEdgeId: 'edge_1',
            },
            {
              id: 'blk_choice_1',
              type: 'choice',
              items: [
                { id: 'item_1', content: 'Comprar imóvel', outgoingEdgeId: 'edge_2' },
                { id: 'item_2', content: 'Alugar imóvel', outgoingEdgeId: 'edge_3' },
              ],
            },
          ],
        },
        {
          id: 'grp_email',
          title: 'Coleta de E-mail',
          graphCoordinates: { x: 500, y: 150 },
          blocks: [
            {
              id: 'blk_email_1',
              type: 'email input',
              options: { variableId: 'lead_email' },
              content: {
                richText: [{ children: [{ text: 'Qual o seu melhor e-mail?' }] }],
              },
            },
          ],
        },
      ],
      edges: [
        {
          id: 'edge_1',
          from: { blockId: 'blk_text_1' },
          to: { blockId: 'blk_choice_1' },
        },
        {
          id: 'edge_2',
          from: { itemId: 'item_1' },
          to: { blockId: 'blk_email_1' },
        },
      ],
    };

    const result = importFromTypebot(rawTypebot);
    expect(result.name).toBe('Onboarding Imobiliária');
    expect(result.nodes.length).toBe(4); // start + text + buttons + email

    const startNode = result.nodes[0];
    expect(startNode.node_type).toBe('start');
    expect(startNode.config.next_node_key).toBe('node_blk_text_1');

    const textNode = result.nodes.find((n) => n.node_key === 'node_blk_text_1');
    expect(textNode?.node_type).toBe('send_message');
    expect((textNode?.config as any).text).toContain('Olá! Sou a assistente virtual');
    expect((textNode?.config as any).next_node_key).toBe('node_blk_choice_1');

    const choiceNode = result.nodes.find((n) => n.node_key === 'node_blk_choice_1');
    expect(choiceNode?.node_type).toBe('send_buttons');
    const buttons = (choiceNode?.config as any).buttons;
    expect(buttons.length).toBe(2);
    expect(buttons[0].title).toBe('Comprar imóvel');
    expect(buttons[0].next_node_key).toBe('node_blk_email_1');

    const emailNode = result.nodes.find((n) => n.node_key === 'node_blk_email_1');
    expect(emailNode?.node_type).toBe('collect_email');
    expect((emailNode?.config as any).var_key).toBe('lead_email');
  });

  it('exports WACRM BuilderNode[] to a valid Typebot v6 schema', () => {
    const nodes: BuilderNode[] = [
      {
        node_key: 'start_1',
        node_type: 'start',
        config: { next_node_key: 'msg_1' },
      },
      {
        node_key: 'msg_1',
        node_type: 'send_message',
        position_x: 200,
        position_y: 100,
        config: { text: 'Olá visitante!', next_node_key: 'btn_1' },
      },
      {
        node_key: 'btn_1',
        node_type: 'send_buttons',
        position_x: 500,
        position_y: 100,
        config: {
          text: 'Você já é cliente?',
          buttons: [
            { reply_id: 'btn_sim', title: 'Sim', next_node_key: '' },
            { reply_id: 'btn_nao', title: 'Não', next_node_key: '' },
          ],
        },
      },
    ];

    const exported = exportToTypebot({ name: 'Funil Teste Export' }, nodes);
    expect(exported.version).toBe('6');
    expect(exported.name).toBe('Funil Teste Export');
    expect(exported.groups?.length).toBe(2); // msg_1 and btn_1 (start connects via edge)
    expect(exported.edges?.length).toBeGreaterThanOrEqual(1);

    const msgGroup = exported.groups?.find((g) => g.id === 'group_msg_1');
    expect(msgGroup?.blocks[0].type).toBe('text');
  });
});
