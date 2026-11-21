// ============================================================
// Sales-vertical ("segment") definitions.
//
// A segment is DATA, not code paths: the funnel stages, the custom
// contact fields, the loss reasons and the origins a business of
// that vertical starts from. Real-estate rules must never leak into
// the CRM core — onboarding reads a definition and seeds rows.
//
// Adding Home Care / serviços later = add a definition here.
// ============================================================

export type SegmentId =
  | 'imobiliarias'
  | 'home_care'
  | 'servicos'
  | 'advocacia'
  | 'clinicas'
  | 'automotivo'
  | 'generico';

export const SEGMENT_IDS: readonly SegmentId[] = [
  'imobiliarias',
  'home_care',
  'servicos',
  'advocacia',
  'clinicas',
  'automotivo',
  'generico',
];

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
