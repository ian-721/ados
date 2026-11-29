import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildGovernanceView, renderGovernanceConsole, terminalSafeText } from "../src/governance/view.js";
import { displayedDecisionIsCurrent, governanceMain, makeOwnerReceipt, ownerRestorableRecords, parseConsoleRestriction } from "../src/governance/console.js";
import { renderGovernanceReport, safeArtifactHref } from "../src/evidence/governance-report.js";
import { SIGNAL_PROFILE } from "../src/profiles/governance-profiles.js";
import { syntheticControl, testCoordinator, testRuntime } from "./governance-support.js";

test("G16 read model escapes untrusted terminal controls and HTML while preserving Owner-first section order", async () => {
  const c = testCoordinator("view-untrusted");
  try {
    const base = c.create(SIGNAL_PROFILE, "untrusted-display-test");
    const record = { ...base, seed: { ...base.seed, goal: '<script>alert("fake approve")</script>\u001b[2J\u202e', output_requirements: ['<img src=x onerror="approve()">'] } };
    const view = buildGovernanceView(record, "2026-11-29T10:00:00.000Z");
    const terminal = renderGovernanceConsole(view), html = renderGovernanceReport(view);
    assert.equal(terminal.includes("\u001b"), false);
    assert.equal(terminal.includes("\u202e"), false);
    assert.match(terminal, /\\u001b\[2J\\u202e/);
    assert.equal(html.includes('<script>alert("fake approve")</script>'), false);
    assert.match(html, /&lt;script&gt;/);
    assert.equal(html.includes('<img src=x onerror="approve()">'), false);
    assert.equal(/<script\b|<button\b|<form\b|<iframe\b/.test(html), false);
    assert.match(html, /Content-Security-Policy/);
    const order = ['id="goal"', "你委托的范围", "明确限制", "在终端确认会发生什么", "仍需你决定或检查的事项", "<h3>交付与验收</h3>", "技术摘要与证据身份"];
    for (let i = 1; i < order.length; i += 1) assert.ok(html.indexOf(order[i]!) > html.indexOf(order[i - 1]!));
    assert.match(html, /SYNTHETIC_CONTROL/);
    assert.match(html, /OWNER_ACCEPTANCE_PENDING/);
    assert.equal(view.generated_at, "2026-11-29T10:00:00.000Z");
    assert.equal(view.observed_at, record.updated_at);
    assert.equal(view.effects.length, 0);
    assert.match(view.scope_label, /尚非许可/);
    assert.equal(existsSync(join(c.runtimeRoot, "runs")), false);
    assert.equal(terminalSafeText("worker\r\napprove\u0007"), "worker\\u000d\\u000aapprove\\u0007");
  } finally { await c.close(); }
});

test("G14 displayed card freshness detects unseen approval, quota use and candidate changes", async () => {
  const c = testCoordinator("view-stale");
  try {
    const proposal = c.create(SIGNAL_PROFILE, "display-freshness");
    assert.equal(displayedDecisionIsCurrent(proposal, c.current()), true);
    await syntheticControl(c, "APPROVE");
    const approved = c.current();
    assert.equal(displayedDecisionIsCurrent(proposal, approved), false);
    await c.start();
    const finished = c.current();
    assert.equal(approved.revision, finished.revision); // Execution changes the digest even without a control revision.
    assert.equal(displayedDecisionIsCurrent(approved, finished), false);
    assert.equal(displayedDecisionIsCurrent(finished, finished), true);
    assert.ok(finished.candidate);
    const oldCandidate = finished.candidate.digest;
    await syntheticControl(c, "RESTRICT", { allowed_actions: finished.current_scope.filter(scope => scope.resource === "A"), max_effects: 1 });
    assert.notEqual(c.current().candidate?.digest, oldCandidate);
    assert.equal(displayedDecisionIsCurrent(finished, c.current()), false);
    const view = buildGovernanceView(c.current());
    assert.equal(view.effects.find(effect => effect.resource === "B")?.applies_to_current_scope, false);
    assert.equal(view.effects.find(effect => effect.resource === "A")?.in_candidate, true);
    assert.match(view.pending.join("\n"), /上限已低于既有消耗/);
    assert.match(view.result_text, /CANDIDATE_READY/);
  } finally { await c.close(); }
});

test("G16 non-TTY real approval rejects before opening a writable store; restrictive commands cannot expand scope", async () => {
  assert.notEqual(process.stdin.isTTY, true);
  const runtime = testRuntime("console-no-tty");
  await assert.rejects(governanceMain([], runtime), /OWNER_CHANNEL_REQUIRED/);
  assert.equal(existsSync(join(runtime, ".ados-local")), false);
  const c = testCoordinator("console-restrict");
  try {
    const record = c.create(SIGNAL_PROFILE, "restriction-ui");
    assert.throws(() => makeOwnerReceipt(record, "APPROVE", "must not synthesize presence"), /OWNER_CHANNEL_REQUIRED/);
    assert.equal(c.current().receipts.length, 0);
    assert.deepEqual(parseConsoleRestriction(record, "B").allowed_actions.map(scope => scope.resource), ["A"]);
    assert.equal(parseConsoleRestriction(record, "quota 0").max_effects, 0);
    assert.throws(() => parseConsoleRestriction(record, "quota 3"), /SCOPE_MISMATCH/);
    assert.throws(() => parseConsoleRestriction(record, "method other"), /INVALID_INPUT/);
    assert.equal(c.current().grant, null);
    const ownerRecord = { ...record, seed: { ...record.seed, synthetic: false } };
    assert.deepEqual(ownerRestorableRecords([record, ownerRecord]), [ownerRecord]);
    assert.deepEqual(ownerRestorableRecords([record]), []);
  } finally { await c.close(); }
});

test("report links remain inside this delegation; actual snapshot links verified SVG and shows separate control/result states", async () => {
  const c = testCoordinator("view-links");
  try {
    c.create(SIGNAL_PROFILE, "real-view-output"); await syntheticControl(c, "APPROVE"); await c.start();
    const record = c.current(), output = c.report();
    const html = readFileSync(output, "utf8");
    assert.match(html, /<img src="\.\.\/runs\//);
    assert.match(html, /控制、执行、结果分别显示/);
    assert.match(html, /CANDIDATE_READY_FOR_OWNER_REVIEW/);
    assert.match(html, /@media\(max-width:360px\)/);
    assert.match(html, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    const path = record.effects[0]!.artifacts.find(artifact => artifact.path.endsWith("chart.svg"))!.path;
    assert.ok(safeArtifactHref(path, record.delegation_id, output, c.runtimeRoot)?.startsWith("../runs/"));
    for (const forbidden of ["https://example.invalid/steal", "javascript:approve()", "../outside.html", "runs/other/receipt.json", resolve(c.runtimeRoot, path)]) assert.equal(safeArtifactHref(forbidden, record.delegation_id, output, c.runtimeRoot), null);
    await syntheticControl(c, "CANCEL");
    const cancelled = buildGovernanceView(c.current());
    assert.match(cancelled.control_text, /取消/);
    assert.match(cancelled.result_text, /历史/);
    assert.equal(cancelled.available_actions.includes("accept"), false);
    assert.equal(cancelled.available_actions.includes("resume"), false);
  } finally { await c.close(); }
});
// Real historical acceptance remains evidence of the old decision, never a green claim about changed files.
test("accepted history with later artifact corruption displays invalid current output after reopen", async () => {
  const c = testCoordinator("view-accepted-tamper");
  let closed = false;
  let reopened: ReturnType<typeof testCoordinator> | undefined;
  try {
    c.create(SIGNAL_PROFILE, "accepted-then-tampered"); await syntheticControl(c, "APPROVE"); await c.start();
    await syntheticControl(c, "ACCEPT");
    const accepted = c.current(), id = accepted.delegation_id;
    const path = accepted.candidate!.artifacts.find(artifact => artifact.path.endsWith("result.json"))!.path;
    const originalResult = readFileSync(join(c.runtimeRoot, path));
    const receiptPath = accepted.candidate!.artifacts.find(artifact => artifact.path.endsWith("receipt.json"))!.path;
    await c.close(); closed = true;
    writeFileSync(join(c.runtimeRoot, path), "{}\n", "utf8");
    reopened = testCoordinator("view-accepted-reopen", {}, c.runtimeRoot);
    await reopened.open(id);
    const record = reopened.current(), view = buildGovernanceView(record);
    assert.equal(record.acceptance, "ACCEPTED");
    assert.equal(record.candidate, null);
    assert.ok(record.receipts.some(receipt => receipt.action === "ACCEPT"));
    assert.ok(record.effects.some(effect => effect.verification_status === "FAIL"));
    assert.match(view.result_text, /历史模拟接受/);
    assert.match(view.result_text, /当前产物验证失败/);
    assert.match(view.pending.join("\n"), /历史接受记录仍保留/);
    assert.equal(view.result_text.includes("已接受当前候选"), false);
    assert.match(renderGovernanceReport(view), /当前产物验证失败/);
    await reopened.close();
    writeFileSync(join(c.runtimeRoot, path), originalResult);
    const missingReceipt = join(c.runtimeRoot, receiptPath);
    assert.ok(resolve(missingReceipt).startsWith(resolve(c.runtimeRoot)));
    rmSync(missingReceipt); // Known synthetic task artifact; exercise actual missing-receipt recovery.
    reopened = testCoordinator("view-accepted-missing-receipt", {}, c.runtimeRoot);
    await reopened.open(id);
    assert.equal(reopened.current().acceptance, "ACCEPTED");
    assert.ok(reopened.current().effects.some(effect => effect.verification_status === "UNKNOWN"));
    assert.match(buildGovernanceView(reopened.current()).result_text, /历史模拟接受.*当前产物状态未知/);
  } finally { if (reopened) await reopened.close(); if (!closed) await c.close(); }
});

test("cancelled excluded B remains historical without falsely blocking verified A candidate", async () => {
  let reached!: () => void;
  const checkpoint = new Promise<void>(resolveCheckpoint => { reached = resolveCheckpoint; });
  const c = testCoordinator("view-running-restrict", { checkpoint: request => request.resource === "B", onCheckpoint: () => reached() });
  try {
    c.create(SIGNAL_PROFILE, "running-B-removed"); await syntheticControl(c, "APPROVE");
    const running = c.start(); await checkpoint;
    await syntheticControl(c, "RESTRICT", { allowed_actions: c.current().current_scope.filter(scope => scope.resource === "A"), max_effects: 1 });
    await running;
    const record = c.current(), view = buildGovernanceView(record);
    const b = record.effects.find(effect => effect.action.resource === "B")!;
    assert.equal(b.status, "CANCELLED");
    assert.equal(b.verification_status, "FAIL");
    assert.equal(b.cancel_status, "CONFIRMED");
    assert.ok(record.candidate);
    assert.equal(view.effects.find(effect => effect.resource === "B")?.applies_to_current_scope, false);
    assert.match(view.result_text, /CANDIDATE_READY_FOR_OWNER_REVIEW/);
    assert.equal(view.pending.some(item => item.includes("不能形成合格候选")), false);
    assert.match(renderGovernanceReport(view), /历史 · 已移出范围/);
  } finally { await c.close(); }
});