import { parseStrictJson } from '../authority/wire.js';
import { GOVERNANCE_EVENT_TYPES, reduceGovernanceEvent, type GovernanceStoredEvent } from './storage-reducer.js';
import type { GovernanceRecord } from './storage-types.js';
import type { GovernanceRecordV2 } from './v2-types.js';
import { V2_EVENT_TYPES, reduceGovernanceEventV2 } from './v2-reducer.js';
import type { GovernanceRecordV3 } from './v3-types.js';
import { V3_EVENT_TYPES, reduceGovernanceEventV3 } from './v3-reducer.js';
import type { GovernanceRecordV4 } from './v4-types.js';
import { V4_EVENT_TYPES, reduceGovernanceEventV4 } from './v4-reducer.js';

export type AnyGovernanceRecord = GovernanceRecord | GovernanceRecordV2 | GovernanceRecordV3 | GovernanceRecordV4;

/** Event namespace and object version must agree; unknown versions never fall back to v1. */
export function reduceVersionedGovernanceEvent(previous: AnyGovernanceRecord | undefined, event: GovernanceStoredEvent): AnyGovernanceRecord {
  if (GOVERNANCE_EVENT_TYPES.has(event.event_type)) {
    if (previous !== undefined && previous.schema_version !== 'governance-delegation/v0.1') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return reduceGovernanceEvent(previous, event);
  }
  if (V2_EVENT_TYPES.has(event.event_type)) {
    if (previous !== undefined && previous.schema_version !== 'governance-delegation/v0.2') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return reduceGovernanceEventV2(previous, event);
  }
  if (V3_EVENT_TYPES.has(event.event_type)) {
    if (previous !== undefined && previous.schema_version !== 'governance-delegation/v0.3') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return reduceGovernanceEventV3(previous, event);
  }
  if (V4_EVENT_TYPES.has(event.event_type)) {
    if (previous !== undefined && previous.schema_version !== 'governance-delegation/v0.4') throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
    return reduceGovernanceEventV4(previous, event);
  }
  throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
}

export function governanceEventVersion(eventType: string): 'v0.1' | 'v0.2' | 'v0.3' | 'v0.4' {
  if (GOVERNANCE_EVENT_TYPES.has(eventType)) return 'v0.1';
  if (V2_EVENT_TYPES.has(eventType)) return 'v0.2';
  if (V3_EVENT_TYPES.has(eventType)) return 'v0.3';
  if (V4_EVENT_TYPES.has(eventType)) return 'v0.4';
  throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
}

/** Projection shape is independently checked by replay; this boundary rejects unknown semantics on reads. */
export function readVersionedGovernanceRecord(raw: string): AnyGovernanceRecord {
  const record = parseStrictJson(raw) as unknown as AnyGovernanceRecord;
  if (record === null || typeof record !== 'object' ||
      !['governance-delegation/v0.1', 'governance-delegation/v0.2', 'governance-delegation/v0.3', 'governance-delegation/v0.4'].includes(record.schema_version) ||
      record.seed?.schema_version !== record.schema_version) throw new Error('UNSUPPORTED_GOVERNANCE_VERSION');
  return record;
}
