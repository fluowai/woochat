// ============================================================
// Sales-vertical ("segment" / niche) definitions.
//
// A segment is DATA, not code paths: the funnel stages, the custom
// contact fields, the loss reasons, the origins and the default
// activated modules a business of that niche starts from.
// ============================================================

import type { ModuleCode } from '@/lib/saas/modules';
import type { VerticalModuleCode } from '@/lib/verticals/catalog';

export type SegmentId =
  | 'imobiliarias'
  | 'clinicas'
  | 'advocacia'
  | 'automotivo'
  | 'barbearia'
  | 'home_care'
  | 'vendas_b2b'
  | 'servicos'
  | 'infoprodutos'
  | 'comercio_local'
  | 'generico';

export const SEGMENT_IDS: readonly SegmentId[] = [
  'imobiliarias',
  'clinicas',
  'advocacia',
  'automotivo',
  'barbearia',
  'home_care',
  'vendas_b2b',
  'servicos',
  'infoprodutos',
  'comercio_local',
  'generico',
];

export type NicheCategory = 'local_business' | 'b2b' | 'digital' | 'general';

export interface SegmentStage {
  /** Stable slug, unique within a segment. */
  key: string;
  /** pt-BR label shown on the Kanban. */
  name: string;
  color: string;
  /** Terminal winning stage. */
  isWon?: boolean;
  /** Terminal losing stage. */
  isLost?: boolean;
}

/**
 * Intended semantic type of a field. Only `text` is rendered by the
 * current contact UI, so the seed builder maps everything to the
 * `text` column value and preserves the semantic + options inside
 * `field_options` for a future richer editor.
 */
export type SegmentFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'select'
  | 'checkbox'
  | 'user';

export interface SegmentField {
  /** Stable slug. */
  key: string;
  /** pt-BR label. */
  name: string;
  type: SegmentFieldType;
  /** Allowed values for `select`. */
  options?: string[];
}

export interface SegmentDefinition {
  id: SegmentId;
  /** pt-BR display name. */
  name: string;
  /** Concise pt-BR description shown on signup cards and settings. */
  shortDescription: string;
  /** Visual category used to group niches in onboarding UI. */
  category: NicheCategory;
  /** Lucide icon name for rendering niche cards consistently. */
  iconName:
    | 'Building2'
    | 'HeartPulse'
    | 'Gavel'
    | 'Car'
    | 'Scissors'
    | 'HeartHandshake'
    | 'Compass'
    | 'Briefcase'
    | 'Rocket'
    | 'Store'
    | 'Layers';
  /** Modules enabled automatically when this niche is chosen. */
  defaultModules: readonly ModuleCode[];
  /** Optional dedicated vertical workspace module (/modules/<slug>). */
  verticalModule?: VerticalModuleCode;
  /** Suggested AI agent template IDs from agent-templates.ts. */
  recommendedAgentTemplateIds?: readonly string[];
  /** Name of the seeded pipeline. */
  pipelineName: string;
  stages: SegmentStage[];
  fields: SegmentField[];
  /** Canonical loss reasons (used by the "mark lost" action + reports). */
  lossReasons: string[];
  /** Canonical lead sources. */
  origins: string[];
}

/** Row shape for `custom_fields` (001/017 schema). */
export interface SeedCustomField {
  field_name: string;
  /** Always `text` today — see SegmentFieldType note. */
  field_type: string;
  field_options: { semantic: SegmentFieldType; options?: string[] } | null;
}

/** Row shape for `pipeline_stages`. */
export interface SeedPipelineStage {
  name: string;
  position: number;
  color: string;
}
