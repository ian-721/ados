import { sha256Text } from '../canonical/index.js';
import { parseProposalV2, validateSourceV2 } from '../governance/v2-wire.js';
import type { GovernanceRecordV2, ProposalSourceV2 } from '../governance/v2-types.js';

/** Template proposes only an operation reference. The trusted host supplies identity and time. */
export function makeBuiltinProposalSourceV2(record: GovernanceRecordV2, operationRef: string, sourceRecordId: string, createdAt: string): ProposalSourceV2 {
  const raw = JSON.stringify({ schema_version: 'governance-proposal/v0.2', operation_ref: operationRef });
  parseProposalV2(raw);
  const source: ProposalSourceV2 = { schema_version: 'governance-proposal-source/v0.2', source_record_id: sourceRecordId,
    delegation_id: record.delegation_id, authenticated_subject: record.subject, source_kind: 'builtin_template',
    proposer_ref: 'builtin_template:fixed-profile/v0.2', plan_revision: record.plan.revision,
    raw_payload: raw, raw_payload_digest: sha256Text(Buffer.from(raw,'utf8')), created_at: createdAt };
  validateSourceV2(source,record,{currentPlan:true});
  return source;
}
export function unsupportedModelAdapterV2(): never { throw new Error('UNSUPPORTED_CAPABILITY:real model adapters are not implemented in phase 1'); }
