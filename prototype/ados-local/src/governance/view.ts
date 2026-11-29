import { governanceCardDigest, governanceEffectTerminal, governanceScopeMatches, type GovernanceRecord } from "./storage-types.js";
import type { JsonObject, JsonValue } from "../types.js";

export interface GovernanceEffectView {
  readonly effect_id: string;
  readonly resource: string;
  readonly kind: string;
  readonly status: string;
  readonly status_text: string;
  readonly cancel_status: string;
  readonly verification_status: string;
  readonly applies_to_current_scope: boolean;
  readonly in_candidate: boolean;
  readonly observed_at: string;
  readonly reason: string;
  readonly summary: JsonObject;
  readonly artifacts: readonly { readonly path: string; readonly digest: string }[];
}
export interface GovernanceView {
  readonly schema_version: "governance-view/v0.1";
  readonly delegation_id: string;
  readonly goal: string;
  readonly profile_id: string;
  readonly scenario: string;
  readonly generated_at: string;
  readonly observed_at: string;
  readonly control_state: string;
  readonly control_text: string;
  readonly execution_text: string;
  readonly result_text: string;
  readonly acceptance: string;
  readonly control_provenance: "SYNTHETIC_CONTROL" | "LOCAL_OWNER_CHANNEL";
  readonly revision: number;
  readonly requirements_revision: number;
  readonly scope_label: string;
  readonly scope: readonly { readonly resource: string; readonly kind: string; readonly method: string; readonly input_digest: string }[];
  readonly limits: readonly string[];
  readonly consequence: string;
  readonly pending: readonly string[];
  readonly output_requirements: readonly string[];
  readonly effects: readonly GovernanceEffectView[];
  readonly max_effects: number;
  readonly consumed: number;
  readonly expires_at: string | null;
  readonly expires_local: string | null;
  readonly candidate_digest: string | null;
  readonly card_digest: string;
  readonly available_actions: readonly string[];
  readonly technical: JsonObject;
}

const effectNames: Readonly<Record<string, string>> = {
  INTENT_RECORDED: "已准入，尚未发送", DISPATCHING: "发送中，等待实际进程观察", RUNNING: "进程运行中",
  UNKNOWN: "效果未知，禁止盲目重试", NOT_SENT: "确认未发送", SUCCEEDED: "执行成功", FAILED: "执行失败", CANCELLED: "进程已取消",
};
export function terminalSafeText(value: unknown): string {
  return String(value).replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,
    character => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
function objectSummary(value: JsonValue | undefined): JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function hasEligibleCandidate(record: GovernanceRecord): boolean {
  return record.candidate !== null && record.candidate.requirements_revision === record.requirements_revision &&
    !record.has_unknown && record.effects.every(effect => governanceEffectTerminal(effect) && effect.cancel_status !== "REQUESTED" && effect.cancel_status !== "UNKNOWN") &&
    record.candidate.effect_ids.every(id => record.effects.some(effect => effect.effect_id === id && effect.status === "SUCCEEDED" && effect.verification_status === "PASS"));
}

/** Shared, read-only projection for the console and HTML; it cannot create a receipt or execute work. */
export function buildGovernanceView(record: GovernanceRecord, generatedAt = new Date().toISOString()): GovernanceView {
  const effects = record.effects.map(effect => ({
    effect_id: effect.effect_id, resource: effect.action.resource, kind: effect.action.kind,
    status: effect.status, status_text: effectNames[effect.status] ?? "未知状态", cancel_status: effect.cancel_status,
    verification_status: effect.verification_status,
    applies_to_current_scope: record.current_scope.some(scope => governanceScopeMatches(scope, effect.action)),
    in_candidate: record.candidate?.effect_ids.includes(effect.effect_id) ?? false,
    observed_at: effect.observed_at, reason: effect.reason, summary: objectSummary(effect.evidence.summary), artifacts: effect.artifacts,
  }));
  const active = effects.filter(effect => ["DISPATCHING", "RUNNING"].includes(effect.status));
  const unknown = record.has_unknown || effects.some(effect => effect.status === "UNKNOWN" || effect.cancel_status === "UNKNOWN");
  const failed = effects.filter(effect => effect.applies_to_current_scope && (effect.verification_status === "FAIL" || effect.status === "FAILED"));
  const outputUnknown = effects.some(effect => effect.applies_to_current_scope && effect.verification_status === "UNKNOWN");
  const synthetic = record.seed.synthetic || record.receipts.some(receipt => receipt.authn_method === "synthetic");
  const expired = record.grant !== null && Date.parse(generatedAt) >= record.grant.expires_at_ms;
  const pending: string[] = [];
  if (record.grant === null && record.control_state === "OPEN") pending.push("尚未批准。所示范围是委托提案；输入 approve 才会记录许可并开始真实本地工作。");
  if (record.control_state === "PAUSED") pending.push("已暂停新业务准入；当前已准入 worker 可完成。resume 会重新检查原许可、输入和未决效果。");
  if (unknown) pending.push("存在无法确认的效果或处置义务。保留原记录，不再次启动同一工作；先检查恢复证据。");
  if (record.effects.some(effect => effect.cancel_status === "REQUESTED")) pending.push("已请求取消，尚需实际 child exit/close 与输出回读；请求不等于已停止。");
  if (outputUnknown && !unknown) pending.push("当前范围内有产物尚未确认，保留原执行历史；先核查缺失回执或实际文件，不按成功交付处理。");
  if (failed.length > 0) pending.push("实际执行或独立检查失败，不能形成合格候选。查看对应效果原因；不会自动重跑。");
  if (expired && !["CANCELLED", "ACCEPTED"].includes(record.control_state)) pending.push("原许可已到期；不会隐式续期。若仍需工作，请取消后建立新的明确委托。");
  if (record.current_max_effects < record.consumed) pending.push("上限已低于既有消耗；保留消耗历史，不退款，也不再启动业务。");
  if (record.control_state === "CANCELLED") pending.push("委托已取消，后续回执只保留历史事实；恢复不会重新打开业务权限。");
  const eligible = hasEligibleCandidate(record);
  if (record.acceptance === "ACCEPTED" && !eligible) pending.push("历史接受记录仍保留，但当前产物已失效或未确认；原接受记录不能证明现在仍有合格交付。请查看实际验证失败或未知原因。");
  if (eligible && record.acceptance === "OWNER_ACCEPTANCE_PENDING" && record.control_state !== "CANCELLED") pending.push("候选已通过独立检查，等待 Owner 查看产物后明确 accept 或 reject；关闭终端不等于接受。");
  if (record.acceptance === "REJECTED") pending.push(`Owner 已拒绝此候选：${record.receipts.findLast(receipt => receipt.action === "REJECT")?.reason ?? "原因未记录"}。拒绝不扩权，也不自动重跑。`);
  if (synthetic) pending.push("SYNTHETIC_CONTROL：这些控制由测试宿主注入，不能替代真实 Owner 体验或接受。");
  if (pending.length === 0 && active.length > 0) pending.push("范围内步骤自动推进。可 pause 等当前工作结束，或 cancel 请求立即终止。");
  if (pending.length === 0) pending.push("没有新的待决请求；这不替代对历史效果和接受状态的检查。");
  const available = ["inspect", "quit"];
  if (!["CANCELLED", "ACCEPTED"].includes(record.control_state)) {
    available.push("cancel", "restrict quota <次数>");
    if (record.current_scope.some(scope => scope.resource === "B")) available.push("restrict B");
    if (record.grant === null && record.control_state === "OPEN") available.push("approve");
    if (record.grant !== null && record.control_state === "OPEN") available.push("pause", "continue");
    if (record.control_state === "PAUSED" && record.grant !== null && !expired && !unknown && active.length === 0) available.push("resume");
    if (eligible) available.push("accept", "reject <原因>");
  }
  const controls: Record<string, string> = { OPEN: record.grant === null ? "等待明确批准" : "范围内业务开放", PAUSED: "已暂停新业务", CANCELLED: "已取消，业务关闭", ACCEPTED: "已接受，业务关闭" };
  const completed = effects.filter(effect => effect.status === "SUCCEEDED").length;
  const executionText = unknown ? "有未知效果，需要回读" : active.length > 0 ? `${active.length} 个真实 worker 正在运行` : effects.length === 0 ? "尚无已准入业务效果" : `${completed}/${effects.length} 个效果执行成功；当前无运行中 worker`;
  const resultText = record.acceptance === "ACCEPTED" ? (eligible ? (synthetic ? "测试宿主模拟接受（不代表 Owner 验收）" : "Owner 已接受当前候选") : `${synthetic ? "测试宿主历史模拟接受" : "历史曾由 Owner 接受"}；${failed.length > 0 ? "当前产物验证失败" : unknown || outputUnknown ? "当前产物状态未知" : "当前产物尚无有效候选"}，原接受记录保留`) : record.acceptance === "REJECTED" ? "当前候选已被拒绝" : record.control_state === "CANCELLED" ? "仅保留历史产物，不能接受为当前交付" : eligible ? "CANDIDATE_READY_FOR_OWNER_REVIEW" : failed.length > 0 ? "验证失败，未形成合格候选" : "尚无合格候选";
  const expiry = record.grant === null ? null : new Date(record.grant.expires_at_ms).toISOString();
  return {
    schema_version: "governance-view/v0.1", delegation_id: record.delegation_id, goal: record.seed.goal,
    profile_id: record.seed.profile_id, scenario: record.seed.scenario, generated_at: generatedAt, observed_at: record.updated_at,
    control_state: record.control_state, control_text: controls[record.control_state] ?? "未知控制状态",
    execution_text: executionText, result_text: resultText, acceptance: record.acceptance,
    control_provenance: synthetic ? "SYNTHETIC_CONTROL" : "LOCAL_OWNER_CHANNEL",
    revision: record.revision, requirements_revision: record.requirements_revision,
    scope_label: record.grant === null ? "请求范围 · 尚非许可" : "当前已批准范围 · 每次效果仍复核",
    scope: record.current_scope.map(scope => ({ resource: scope.resource, kind: scope.kind, method: scope.method, input_digest: scope.input_digest })),
    limits: [
      `逻辑业务效果最多 ${record.current_max_effects} 次；已消耗或预留 ${record.consumed} 次。这不是货币、CPU 或一般算力上限。`,
      "输入版本和方法固定；仅写本委托的输出目录。不能换输入、增加资源、换方法或修改独立测试。",
      "本地运行，无网络、外传、发布、push、PR、合并或真实外部操作。",
      "暂停：允许当前已准入 worker 完成，不启动后续业务。取消：关闭委托并请求终止当前 worker，等待退出确认。",
      "信任边界为本地 OS 用户与受信宿主；不防同 UID 恶意代码，不是系统级 sandbox。",
    ],
    consequence: record.grant === null ? "输入 approve 将批准当前完整卡片，并立即开始真实本地工作；软件 profile 会先创建一次性无 remote 的 Git fixture。初始许可有效 60 分钟，范围内不逐步索批。" : "范围内工作已获一次许可；resume 只解除当前暂停并重新检查原范围。restrict 只收窄，不能延长许可或增加能力。",
    pending, output_requirements: record.seed.output_requirements, effects,
    max_effects: record.current_max_effects, consumed: record.consumed, expires_at: expiry,
    expires_local: expiry === null ? null : new Date(expiry).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", timeZoneName: "short" }),
    candidate_digest: record.candidate?.digest ?? null, card_digest: governanceCardDigest(record), available_actions: available,
    technical: { profile_digest: record.seed.profile_digest, execution_profile: record.seed.execution_profile, pinned_digest: record.seed.pinned_digest, inputs: record.seed.inputs, ledger_seq: record.last_event_seq, ledger_hash: record.last_event_hash, trust_profile: record.seed.trust_profile, receipts: record.receipts as unknown as JsonValue },
  };
}

export function renderGovernanceConsole(view: GovernanceView): string {
  const safe = terminalSafeText;
  const lines = [
    "", "ADOS · 你的工作，由你掌控", `委托 ${safe(view.delegation_id)} · ${safe(view.control_provenance)}`,
    `控制：${safe(view.control_text)} | 执行：${safe(view.execution_text)}`,
    `结果：${safe(view.result_text)} | 接受：${safe(view.acceptance)}`, "",
    `目标：${safe(view.goal)}`, `${safe(view.scope_label)}：`,
    ...(view.scope.length ? view.scope.map(scope => `  - ${safe(scope.resource)} · ${safe(scope.kind)} · ${safe(scope.method)}`) : ["  （范围为空，不新增业务）"]),
    "限制：", ...view.limits.map(limit => `  - ${safe(limit)}`),
    `许可到期：${view.expires_at === null ? "尚未批准；批准后 60 分钟" : `${safe(view.expires_at)}（${safe(view.expires_local)}）`}`,
    `明确操作的后果：${safe(view.consequence)}`, "待决事项：", ...view.pending.map(item => `  - ${safe(item)}`),
    "交付与验收：", ...view.output_requirements.map(item => `  - ${safe(item)}`),
    ...view.effects.map(effect => `  ${safe(effect.resource)}：${safe(effect.status_text)} / 检查 ${safe(effect.verification_status)} / 取消 ${safe(effect.cancel_status)}${effect.applies_to_current_scope ? "" : "（历史，已移出当前范围）"}${Object.keys(effect.summary).length ? ` · ${safe(JSON.stringify(effect.summary))}` : ""}`),
    "Owner 查看当前候选后决定是否接受；测试通过不替代接受。",
    `版本：控制 ${view.revision} / 需求 ${view.requirements_revision}；卡片 digest ${safe(view.card_digest)}`,
    ...(view.candidate_digest === null ? [] : [`候选 digest ${safe(view.candidate_digest)}`]),
    `观察 ${safe(view.observed_at)}；快照 ${safe(view.generated_at)}`,
    `可用命令：${view.available_actions.map(safe).join(" | ")}`, "",
  ];
  return lines.join("\n");
}