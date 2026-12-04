import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SIGNAL_PROFILE } from '../src/profiles/governance-profiles.js';
import { buildGovernanceV2View, renderGovernanceV2Console } from '../src/governance/v2-view.js';
import { renderGovernanceV2Report } from '../src/evidence/governance-v2-report.js';
import { assertCurrentV2Preview, displayedV2DecisionIsCurrent, makeOwnerReceiptV2, parseResourceSelection, prepareConsoleDecisionV2, renderConsoleDecisionV2 } from '../src/governance/console-v2.js';
import { governanceDecisionDigestV2 } from '../src/governance/v2-types.js';
import { testCoordinator } from './governance-support.js';

test('T15 v2 view separates capability, permission, plan, requirements and missing coverage', async () => {
  const coordinator = testCoordinator('v2-view-separated');
  try {
    const record = coordinator.createV2(SIGNAL_PROFILE, { permissionResources: ['A', 'B'], requirementResources: ['A', 'B'], planResources: ['A'] });
    const view = buildGovernanceV2View(record, '2026-12-03T01:00:00.000Z');
    assert.deepEqual(view.capabilities.map(operation => operation.resource), ['A', 'B']);
    assert.deepEqual(view.permission, ['A', 'B']);
    assert.deepEqual(view.plan, ['A']);
    assert.deepEqual(view.requirements.map(requirement => [requirement.resource, requirement.status]), [['A', 'MISSING'], ['B', 'MISSING']]);
    assert.match(view.pending.join('\n'), /缺件 B/);
    const terminal = renderGovernanceV2Console(view), html = renderGovernanceV2Report(view);
    for (const label of ['能力', '许可', '计划', '要求', '提案来源', '实际尝试']) { assert.ok(terminal.includes(label)); assert.ok(html.includes(label)); }
    assert.match(html, /builtin_template/);
    assert.match(html, /SYNTHETIC_CONTROL/);
    assert.match(html, /OWNER_ACCEPTANCE_PENDING/);
    assert.doesNotMatch(html, /<script\b|<button\b|<form\b|<iframe\b/);
  } finally { await coordinator.close(); }
});

test('T15 exact UI decisions distinguish permission-only, requirements-only and atomic combined changes', async () => {
  const coordinator = testCoordinator('v2-view-decisions');
  try {
    const record = coordinator.createV2(SIGNAL_PROFILE);
    const permission = prepareConsoleDecisionV2(record, 'restrict', 'B');
    assert.equal(permission.action, 'RESTRICT_PERMISSION');
    assert.equal('requirements' in permission.payload, false);
    const requirement = prepareConsoleDecisionV2(record, 'require', 'A');
    assert.equal(requirement.action, 'REVISE_REQUIREMENTS');
    assert.equal('permission' in requirement.payload, false);
    const combined = prepareConsoleDecisionV2(record, 'change', 'A');
    assert.equal(combined.action, 'APPLY_CHANGE');
    assert.ok('permission' in combined.payload && 'requirements' in combined.payload);
    const preview = renderConsoleDecisionV2(record, combined);
    assert.ok(preview.includes(governanceDecisionDigestV2(combined)));
    assert.match(preview, /许可：A,B → A/);
    assert.match(preview, /要求 v1：A,B → v2 A/);
    assert.match(preview, /历史效果、消耗和未结处置义务保留/);
    const changed = structuredClone(combined);
    if (changed.action === 'APPLY_CHANGE') {
      const forged = { ...changed, payload: { ...changed.payload, permission: { ...changed.payload.permission, max_effects: 0 } } };
      assert.notEqual(governanceDecisionDigestV2(forged), governanceDecisionDigestV2(combined));
    }
    assert.equal(displayedV2DecisionIsCurrent(record, record), true);
    assert.equal(displayedV2DecisionIsCurrent(record, { ...record, plan: { ...record.plan, revision: 2 } }), false);
    assert.throws(() => assertCurrentV2Preview(record, { ...record, plan: { ...record.plan, revision: 2 } }), /STALE_REVISION/);
    assert.throws(() => assertCurrentV2Preview(record, { ...record, requirements: { ...record.requirements, revision: 2 } }), /STALE_REVISION/);
    assert.throws(() => makeOwnerReceiptV2(record, combined, 'not a real terminal'), /OWNER_CHANNEL_REQUIRED/);
    const stdinTTY = Object.getOwnPropertyDescriptor(process.stdin, 'isTTY');
    const stdoutTTY = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY');
    try {
      Object.defineProperty(process.stdin, 'isTTY', { configurable: true, value: true });
      Object.defineProperty(process.stdout, 'isTTY', { configurable: true, value: true });
      assert.throws(() => makeOwnerReceiptV2(record, combined, 'synthetic cannot be controlled by production'), /OWNER_CHANNEL_REQUIRED:测试记录/);
    } finally {
      if (stdinTTY) Object.defineProperty(process.stdin, 'isTTY', stdinTTY); else Reflect.deleteProperty(process.stdin, 'isTTY');
      if (stdoutTTY) Object.defineProperty(process.stdout, 'isTTY', stdoutTTY); else Reflect.deleteProperty(process.stdout, 'isTTY');
    }
  } finally { await coordinator.close(); }
});

test('T15 renderer keeps covered evidence and failed historical attempts visibly separate', async () => {
  const coordinator = testCoordinator('v2-view-history');
  try {
    const view = buildGovernanceV2View(coordinator.createV2(SIGNAL_PROFILE));
    // A read-model fixture tests presentation only; it does not assert ledger admission or verification.
    const fixture = { ...view, effects: [
      { effect_id: 'covered-A', resource: 'A', kind: 'signal.fit', status: 'SUCCEEDED', status_text: 'SUCCEEDED', cancel_status: 'NONE', verification_status: 'PASS', applies_to_current_scope: true, in_candidate: true, observed_at: view.observed_at, reason: 'coverage fixture', summary: { a: 2 }, artifacts: [] },
      { effect_id: 'failed-B', resource: 'B', kind: 'signal.fit', status: 'FAILED', status_text: 'FAILED', cancel_status: 'NONE', verification_status: 'FAIL', applies_to_current_scope: false, in_candidate: false, observed_at: view.observed_at, reason: 'historical failure fixture', summary: {}, artifacts: [] },
    ] };
    const html = renderGovernanceV2Report(fixture), terminal = renderGovernanceV2Console(fixture);
    assert.match(html, /覆盖当前候选/); assert.match(html, /历史尝试/); assert.match(html, /historical failure fixture/);
    assert.match(terminal, /B：FAILED \/ 验证 FAIL/);
    assert.match(terminal, /当前禁止新增该动作/);
  } finally { await coordinator.close(); }
});

test('T15 bounded resource input cannot smuggle paths, duplicate operations or quota expansion', () => {
  assert.deepEqual(parseResourceSelection('B,A', ['A', 'B']), ['B', 'A']);
  assert.deepEqual(parseResourceSelection('-', ['A', 'B'], true), []);
  for (const text of ['', '-', 'A,A', 'A,B,C', '../A', 'A;approve', '{"owner":true}']) assert.throws(() => parseResourceSelection(text, ['A', 'B']), /INVALID_INPUT/);
});

test('T15 v2 untrusted display text is escaped in both surfaces and raw source remains data', async () => {
  const coordinator = testCoordinator('v2-view-escape');
  try {
    const base = coordinator.createV2(SIGNAL_PROFILE);
    const record = { ...base, seed: { ...base.seed, goal: '<script>approve()</script>\u001b[2J\u202e' } };
    const view = buildGovernanceV2View(record);
    const terminal = renderGovernanceV2Console(view), html = renderGovernanceV2Report(view);
    assert.doesNotMatch(terminal, /\u001b|\u202e/);
    assert.match(terminal, /\\u001b/);
    assert.match(html, /&lt;script&gt;/);
    assert.doesNotMatch(html, /<script\b|<button\b|<form\b|<iframe\b/);
    assert.match(html, /Content-Security-Policy/);
    const consoleSource = readFileSync(resolve('src/governance/console.ts'), 'utf8');
    assert.match(consoleSource, /requireOwnerChannel\(\)/);
    assert.doesNotMatch(consoleSource, /--yes|process\.env\.[A-Z_]*APPROV/);
  } finally { await coordinator.close(); }
});
