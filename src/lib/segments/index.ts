import { SEGMENT_DEFINITIONS } from '@/lib/segments/catalog';
import {
  SEGMENT_IDS,
  type SeedCustomField,
  type SeedPipelineStage,
  type SegmentDefinition,
  type SegmentField,
  type SegmentId,
} from '@/lib/segments/types';
import type { ModuleCode } from '@/lib/saas/modules';

export * from '@/lib/segments/types';
export { SEGMENT_DEFINITIONS } from '@/lib/segments/catalog';

/** Resolve a segment definition, falling back to the generic one. */
export function resolveSegment(id: string | null | undefined): SegmentDefinition {
  if (id && id in SEGMENT_DEFINITIONS) {
    return SEGMENT_DEFINITIONS[id as SegmentId];
  }
  return SEGMENT_DEFINITIONS.generico;
}

export function getSegment(id: SegmentId): SegmentDefinition {
  return SEGMENT_DEFINITIONS[id];
}

/** Type guard: is the stored value one of the known segment ids? */
export function isSegmentId(value: unknown): value is SegmentId {
  return typeof value === 'string' && (SEGMENT_IDS as readonly string[]).includes(value);
}

export function listSegments(): SegmentDefinition[] {
  return SEGMENT_IDS.map((id) => SEGMENT_DEFINITIONS[id]);
}

/** Return the default enabled module codes for a given niche/segment. */
export function getDefaultModulesForSegment(
  id: string | null | undefined,
): readonly ModuleCode[] {
  return resolveSegment(id).defaultModules;
}

/**
 * Map a segment's fields to `custom_fields` rows. Today every field is
 * stored as `text` (the only type the contact UI edits); the intended
 * semantic type and select options ride along in `field_options` so a
 * future editor/migration can promote them without guessing.
 */
export function buildCustomFieldSeeds(segment: SegmentDefinition): SeedCustomField[] {
  return segment.fields.map((field) => ({
    field_name: field.name,
    field_type: 'text',
    field_options: field.options
      ? { semantic: field.type, options: field.options }
      : { semantic: field.type },
  }));
}

/** Map stages to `pipeline_stages` rows (position is 0-based order). */
export function buildPipelineStageSeeds(segment: SegmentDefinition): SeedPipelineStage[] {
  return segment.stages.map((stage, i) => ({
    name: stage.name,
    position: i,
    color: stage.color,
  }));
}

/** Find a field by its key, or null. */
export function findField(
  segment: SegmentDefinition,
  key: string,
): SegmentField | null {
  return segment.fields.find((f) => f.key === key) ?? null;
}
