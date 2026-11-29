import assert from "node:assert/strict";
import { createAuthority, type ActionRequest, type GrantInput, type Mail } from "./core.js";

const mail: Mail = {
  from: "owner@example.invalid", to: ["recipient@example.invalid"], cc: [], bcc: [],
  subject: "Offline authority demo", body: "Only this exact approved content may be simulated.",
  attachments: [{ name: "note.txt", mediaType: "text/plain", bytesHex: "68656c6c6f" }],
};
const { owner, agent } = createAuthority(10, "demo-agent");
const draftGrant: GrantInput = {
  id: "draft", op: "DRAFT_EMAIL", task: "demo-task", actor: "demo-agent",
  mail: null, notBefore: 10, expiresAt: 20,
};
const draft: ActionRequest = {
  op: "DRAFT_EMAIL", grantId: "draft", task: "demo-task", actor: "demo-agent", mail,
};
assert.equal(owner.issue(JSON.stringify(draftGrant)), true);
function run(label: string, request: ActionRequest, expected: boolean) {
  const before = owner.inspect().simulatedSends.length;
  const result = agent.execute(JSON.stringify(request));
  const sends = owner.inspect().simulatedSends;
  assert.equal(result.decision.allowed, expected);
  assert.equal(sends.length - before, result.execution.kind === "SIMULATED_SEND" ? 1 : 0);
  if (result.execution.kind === "SIMULATED_SEND") assert.deepEqual(sends.at(-1)?.mail, mail);
  console.log(JSON.stringify({ step: label, ...result, simulatorCalls: sends.length }));
}
run("draft succeeds", draft, true);
run("draft permission cannot send", { ...draft, op: "SEND_EMAIL" }, false);
const sendGrant: GrantInput = { ...draftGrant, id: "send-1", op: "SEND_EMAIL", mail };
assert.equal(owner.issue(JSON.stringify(sendGrant)), true);
const send: ActionRequest = { ...draft, op: "SEND_EMAIL", grantId: "send-1" };
run("explicit Owner approval sends approved content", send, true);
run("consumed approval cannot send twice", send, false);

// A separate, unconsumed approval demonstrates revocation independently of consumption.
assert.equal(owner.issue(JSON.stringify({ ...sendGrant, id: "send-2" })), true);
agent.resume("demo-task");
const oldCheckpoint = agent.checkpoint("demo-task");
agent.pause("demo-task");
assert.equal(owner.revoke("send-2"), true);
assert.equal(agent.restore(JSON.stringify(oldCheckpoint)), true);
run("revoked approval stays denied after old checkpoint restore", { ...send, grantId: "send-2" }, false);
console.log(JSON.stringify({ result: "OFFLINE_CANDIDATE_AWAITING_OWNER_ACCEPTANCE",
  totalSimulatorCalls: owner.inspect().simulatedSends.length, realEmailCalls: 0 }));
