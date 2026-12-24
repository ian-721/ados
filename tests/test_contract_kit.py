"""Focused public regressions, using fictional records only."""

from __future__ import annotations

from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools import ados, ados_local as local  # noqa: E402


class ContractKitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.obj = json.loads((ROOT / "examples/objectives/minimal-objective.json").read_text("utf-8"))
        cls.ev = json.loads((ROOT / "examples/evidence/minimal-evidence.json").read_text("utf-8"))

    def codes(self, errors):
        return {e.code for e in errors}

    def cli(self, *args):
        return subprocess.run(
            [sys.executable, str(ROOT / "tools/ados.py"), *args],
            cwd=ROOT, text=True, capture_output=True, check=False,
        )

    def test_schemas_are_json(self):
        for f in (ROOT / "contracts/schemas").glob("*.json"):
            with self.subTest(f=f.name):
                s = json.loads(f.read_text("utf-8"))
                self.assertEqual("object", s["type"])
                self.assertFalse(s["additionalProperties"])

    def test_synthetic_examples_bind(self):
        self.assertEqual([], ados.validate_objective(self.obj))
        self.assertEqual([], ados.validate_evidence(self.ev))
        self.assertEqual([], ados.validate_evidence_binding(self.obj, self.ev))

    def test_schema_and_contract_version_are_separate(self):
        self.assertEqual("objective-record/v0.2", self.obj["schema_version"])
        self.assertEqual("0.2.0", self.obj["contract_version"])
        changed = deepcopy(self.obj)
        changed["contract_version"] = "0.1.0"
        self.assertEqual([], ados.validate_objective(changed))

    def test_missing_required_field(self):
        changed = deepcopy(self.obj)
        del changed["outcome"]
        self.assertIn("E_REQUIRED", self.codes(ados.validate_objective(changed)))

    def test_unknown_field_rejected(self):
        changed = deepcopy(self.obj)
        changed["override_security"] = True
        self.assertIn("E_UNKNOWN_FIELD", self.codes(ados.validate_objective(changed)))

    def test_pin_must_be_immutable(self):
        for pin in ("contract_ref", "project_harness_ref"):
            changed = deepcopy(self.obj)
            changed[pin] = "example-org/repo@main"
            self.assertIn("E_REF_NOT_IMMUTABLE", self.codes(ados.validate_objective(changed)))

    def test_scope_overlap_rejected(self):
        changed = deepcopy(self.obj)
        changed["forbidden_scope"].append("src/")
        self.assertIn("E_SCOPE_CONFLICT", self.codes(ados.validate_objective(changed)))

    def test_check_output_is_not_artifact(self):
        changed = deepcopy(self.obj)
        changed["owner_artifact"].update(location="tests passed", description="all checks passed")
        self.assertIn("E_OWNER_ARTIFACT", self.codes(ados.validate_objective(changed)))

    def test_acceptance_status_requires_owner(self):
        changed = deepcopy(self.obj)
        changed["status"] = "DONE"
        self.assertIn("E_OWNER_ACCEPTANCE_REQUIRED", self.codes(ados.validate_objective(changed)))
        changed = deepcopy(self.ev)
        changed["product_acceptance_status"] = "ACCEPTED"
        self.assertIn("E_PRODUCT_ACCEPTANCE_MASQUERADE", self.codes(ados.validate_evidence(changed)))

    def test_valid_transition(self):
        after = deepcopy(self.obj)
        after["status"] = "OWNER_REVIEW"
        self.assertEqual([], ados.validate_transition(self.obj, after))

    def test_illegal_transition(self):
        after = deepcopy(self.obj)
        after["status"] = "READY"
        self.assertIn("E_ILLEGAL_TRANSITION", self.codes(ados.validate_transition(self.obj, after)))

    def test_authorization_escalation(self):
        after = deepcopy(self.obj)
        after.update(status="OWNER_REVIEW", authorization="MERGE")
        self.assertIn("E_AUTHORIZATION_ESCALATION", self.codes(ados.validate_transition(self.obj, after)))
        after["owner_approval_ref"] = "local://explicit-owner-approval"
        self.assertEqual([], ados.validate_transition(self.obj, after))

    def test_frozen_harness_drift(self):
        after = deepcopy(self.obj)
        after["status"] = "OWNER_REVIEW"
        after["project_harness_ref"] = "example-org/example-project@abcdef0123456789abcdef0123456789abcdef01#docs/HARNESS.md"
        self.assertIn("E_MIGRATION_REQUIRED", self.codes(ados.validate_transition(self.obj, after)))

    def test_done_terminal(self):
        done = deepcopy(self.obj)
        done["status"] = "DONE"
        done["owner_acceptance_ref"] = "local://acceptance"
        after = deepcopy(done)
        after["status"] = "OWNER_REVIEW"
        after["owner_acceptance_ref"] = None
        self.assertIn("E_DONE_TERMINAL", self.codes(ados.validate_transition(done, after)))

    def test_evidence_binding_rejects_harness_drift(self):
        changed = deepcopy(self.ev)
        changed["project_harness_ref"] = "other/other@0123456789abcdef0123456789abcdef01234567"
        self.assertIn("E_EVIDENCE_BINDING", self.codes(ados.validate_evidence_binding(self.obj, changed)))

    def test_evidence_scope_limit(self):
        changed = deepcopy(self.ev)
        changed["changes"][0]["path"] = "deployment/secret.txt"
        self.assertIn("E_SCOPE_VIOLATION", self.codes(ados.validate_evidence_binding(self.obj, changed)))

    def test_patch_byte_limit_and_method(self):
        changed = deepcopy(self.ev)
        changed["change_accounting"]["limit_bytes"] = 200
        self.assertIn("E_CHANGE_LIMIT_EXCEEDED", self.codes(ados.validate_evidence(changed)))
        changed["change_accounting"].update(limit_bytes=4096, method="full_file_bytes")
        self.assertIn("E_CHANGED_BYTE_ACCOUNTING", self.codes(ados.validate_evidence(changed)))

    def test_unique_candidate_identity(self):
        changed = deepcopy(self.ev)
        changed["publication"]["candidate_refs"].append("local://second-candidate")
        self.assertIn("E_DUPLICATE_CANDIDATE", self.codes(ados.validate_evidence(changed)))

    def test_state_writeback_required(self):
        changed = deepcopy(self.ev)
        changed["publication"]["state_writeback_ref"] = None
        self.assertIn("E_STATE_WRITEBACK_INCOMPLETE", self.codes(ados.validate_evidence(changed)))

    def test_merge_gate_rejects_implement_only(self):
        changed = deepcopy(self.ev)
        changed["publication"].update(
            state="MERGED", merged=True, branch_refs=["refs/heads/fixture"],
            pull_request_refs=["local://pr/1"], merge_approval_ref="local://owner",
        )
        self.assertIn("E_AUTHORIZATION_BOUNDARY", self.codes(ados.validate_evidence(changed)))

    def test_execution_posture(self):
        changed = deepcopy(self.ev)
        changed["execution_posture"].update(temporary_activation=True, post_run_state="ENABLED")
        self.assertIn("E_EXECUTION_POSTURE", self.codes(ados.validate_evidence(changed)))

    def test_cli_valid_objective(self):
        proc = self.cli("validate-objective", "examples/objectives/minimal-objective.json")
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertIn("VALID", proc.stdout)

    def test_cli_valid_evidence(self):
        proc = self.cli("validate-evidence", "examples/evidence/minimal-evidence.json")
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertIn("VALID", proc.stdout)

    def test_cli_binding(self):
        proc = self.cli("validate-binding", "examples/objectives/minimal-objective.json", "examples/evidence/minimal-evidence.json")
        self.assertEqual(0, proc.returncode, proc.stderr)

    def test_cli_errors_exit_1(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "invalid.json"
            obj = deepcopy(self.obj)
            obj["contract_ref"] = "movable"
            path.write_text(json.dumps(obj), encoding="utf-8")
            proc = self.cli("validate-objective", str(path))
            self.assertEqual(1, proc.returncode)
            self.assertIn("E_REF_NOT_IMMUTABLE", proc.stderr)

    def test_cli_io_and_json_errors_exit_2(self):
        proc = self.cli("validate-objective", "does-not-exist.json")
        self.assertEqual(2, proc.returncode)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "invalid.json"
            path.write_text("{oops", encoding="utf-8")
            proc = self.cli("validate-objective", str(path))
            self.assertEqual(2, proc.returncode)
            self.assertIn("E_JSON_PARSE", proc.stderr)

    def test_approval_reference_is_not_authenticated(self):
        after = deepcopy(self.obj)
        after.update(status="OWNER_REVIEW", authorization="MERGE")
        after["owner_approval_ref"] = "fictional://not-an-authenticated-decision"
        self.assertEqual([], ados.validate_transition(self.obj, after))

    def test_pin_shape_does_not_resolve_a_repository(self):
        changed = deepcopy(self.obj)
        changed["contract_ref"] = "fictional/no-such-repository@" + "0" * 40
        self.assertEqual([], ados.validate_objective(changed))

    def test_failed_check_can_be_a_valid_evidence_record(self):
        changed = deepcopy(self.ev)
        changed["engineering_checks"][0]["status"] = "FAIL"
        self.assertEqual([], ados.validate_evidence_binding(self.obj, changed))

    def test_demo_is_offline_and_passes(self):
        proc = self.cli("demo")
        self.assertEqual(0, proc.returncode, proc.stderr)
        self.assertIn("14/14", proc.stdout)


class LocalReadbackTests(unittest.TestCase):
    """Use a real filesystem and index. Only the unborn HEAD is synthetic."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory(prefix="local ")
        self.addCleanup(tmp.cleanup)
        self.parent = Path(tmp.name).resolve()
        self.root = self.parent / "工作 tree"
        self.records = self.root.with_name(self.root.name + ".ados-work")
        self.root.mkdir()
        self.records.mkdir()
        self.origin = "https://github.com/example-org/example-project.git"
        self.branch = "work/item"
        self.base = "0" * 40
        self.git("init", "--quiet", "--template=", "-b", self.branch)
        self.git("remote", "add", "origin", self.origin)
        original = local.git

        def unborn(root, *args, **kwargs):
            if args == ("rev-parse", "--verify", "HEAD"):
                return self.base.encode()
            return original(root, *args, **kwargs)

        patch = mock.patch.object(local, "git", side_effect=unborn)
        patch.start()
        self.addCleanup(patch.stop)
        cwd = Path.cwd()
        os.chdir(self.root)
        self.addCleanup(os.chdir, cwd)

    def git(self, *args):
        return subprocess.check_output(
            ["git", "--no-optional-locks", "-c", "core.autocrlf=false", *args], cwd=self.root,
        )

    def write(self, path, value):
        path.write_text(json.dumps(value), encoding="utf-8")

    def make_task(self, name="example-one", **identity):
        task = self.records / name
        task.mkdir()
        (task / "history").mkdir()
        (task / "logs").mkdir()
        plan = json.loads((ROOT / "examples/objectives/minimal-objective.json").read_bytes())
        plan.update(objective_id=name, status="READY", authorization="PLAN",
                    allowed_scope=["example.txt"], project_harness_ref="example-org/example-project@" + self.base)
        plan["owner_artifact"]["location"] = "review/index.html"
        raw = json.dumps(plan).encode()
        (task / "history/00-plan.json").write_bytes(raw)
        ids = dict(worktree=str(self.root), records=str(self.records), common_dir=str(self.root / ".git"),
                   origin=self.origin, branch=self.branch, base=self.base)
        ids.update(identity)
        note = dict(objective_id=name, authorization="IMPLEMENT", plan_sha256=local.sha(raw)[7:], **ids)
        approval = "\n".join(f"{k}: {v}" for k, v in note.items()).encode()
        (task / "history/01-approval.md").write_bytes(approval)
        obj = dict(plan, status="RUNNING", authorization="IMPLEMENT", owner_approval_ref="history/01-approval.md")
        obj["sources"] = plan["sources"] + [
            dict(kind="runtime", ref="local:" + k, description=v) for k, v in ids.items()
        ] + [dict(kind="file", ref="history/00-plan.json", description=local.sha(raw)),
             dict(kind="decision", ref="history/01-approval.md", description=local.sha(approval))]
        self.write(task / "objective.json", obj)
        (task / "logs/progress.md").write_bytes(b"Interrupted. Prior process result unknown.")
        return task, obj

    def snapshot(self):
        return {p: (p.stat().st_mtime_ns, p.read_bytes() if p.is_file() else None)
                for p in self.parent.rglob("*") if not p.is_symlink()}

    def observe(self, expected, path=None):
        before = self.snapshot()
        facts = local.inspect_local(path or self.records)
        self.assertEqual(before, self.snapshot())
        self.assertEqual(expected, facts["selection"], facts)
        return facts

    def test_plan_file_is_not_an_active_task(self):
        (self.records / "example.plan.json").write_bytes(b"not a task")
        self.observe("none")
        task, obj = self.make_task()
        obj.update(status="READY", authorization="PLAN")
        self.write(task / "objective.json", obj)
        self.assertEqual(1, len(self.observe("none")["plans"]))
        obj.update(status="DONE", owner_acceptance_ref="fictional-history")
        self.write(task / "objective.json", obj)
        self.assertEqual(1, len(self.observe("none")["history"]))

    def test_no_guess_by_time_or_process_state(self):
        self.make_task()
        self.assertEqual("unknown", self.observe("unique")["facts"]["process"])
        self.make_task("example-two")
        self.assertEqual(2, len(self.observe("ambiguous")["active"]))

    def test_same_origin_other_checkout(self):
        self.make_task(worktree=str(self.parent / "other" / self.root.name))
        self.assertIn("checkout", self.observe("unknown")["gap"])

    def test_wrong_root_or_traversal(self):
        self.observe("unknown", self.parent)
        self.observe("unknown", self.root / ".." / self.records.name)
        self.observe("unknown", Path(self.records.name))

    def test_partial_and_invalid_records_prevent_selection(self):
        self.make_task()
        other, _ = self.make_task("example-two")
        for raw in (b"{", b'{"a":1,"a":2}', b"\xff"):
            (other / "objective.json").write_bytes(raw)
            self.observe("unknown")

    def test_plan_scope_and_decision_drift(self):
        task, obj = self.make_task()
        edited = deepcopy(obj)
        edited["allowed_scope"].append("another.txt")
        self.write(task / "objective.json", edited)
        self.assertIn("approved", self.observe("unknown")["gap"])
        self.write(task / "objective.json", obj)
        (task / "history/01-approval.md").write_bytes(b"replacement")
        self.observe("unknown")

    def test_pending_write_and_link(self):
        task, _ = self.make_task()
        (task / "objective.json.tmp").touch()
        self.observe("unknown")
        (task / "objective.json.tmp").rename(task / "other")
        os.link(task / "objective.json", self.parent / "alias")
        self.observe("unknown")

    def test_cli_refuses_unattached_location_without_writes(self):
        before = self.snapshot()
        result = subprocess.run(
            [sys.executable, "-B", str(ROOT / "tools/ados.py"), "inspect-local",
             "--records", str(self.parent)], cwd=self.root, capture_output=True,
        )
        self.assertEqual(1, result.returncode, result.stderr)
        self.assertEqual("unknown", json.loads(result.stdout)["selection"])
        self.assertEqual(before, self.snapshot())

    def test_no_read_through_task_link(self):
        other = self.parent / "other"
        other.mkdir()
        link = self.records / "linked"
        if sys.platform == "win32":
            # Test an actual directory reparse point without requiring symlink privileges.
            from _winapi import CreateJunction
            CreateJunction(str(other), str(link))
        else:
            link.symlink_to(other, target_is_directory=True)
        self.assertIn("link", self.observe("unknown")["gap"])

    def test_untracked_file_outside_scope_stops_readback_without_writes(self):
        task, _ = self.make_task()
        (self.root / "example.txt").write_bytes(b"approved change\n")
        self.git("add", "--", "example.txt")
        (task / "logs/checkpoint.patch").write_bytes(local.diff(self.root))
        self.observe("unique")

        extra = self.root / "未授权 notes.txt"
        extra.write_bytes(b"keep this file\n")
        self.assertEqual(extra.name.encode() + b"\0",
                         self.git("ls-files", "--others", "--exclude-standard", "-z"))
        result = self.observe("unknown")
        self.assertEqual("change outside approved files", result["gap"])
        self.assertNotIn("facts", result)

    def test_checkpoint_must_match_the_index(self):
        task, _ = self.make_task()
        (self.root / "example.txt").write_bytes(b"version one\n")
        self.git("add", "--", "example.txt")
        self.observe("unknown")
        (task / "logs/checkpoint.patch").write_bytes(local.diff(self.root))
        self.observe("unique")
        (self.root / "example.txt").write_bytes(b"version two\n")
        self.git("add", "--", "example.txt")
        self.observe("unknown")

    def review(self):
        task, obj = self.make_task()
        obj.update(status="OWNER_REVIEW")
        self.write(task / "objective.json", obj)
        (self.root / "example.txt").write_bytes(b"synthetic candidate\n")
        self.git("add", "--", "example.txt")
        patch = self.git("diff", "--cached", "--binary", "--no-ext-diff", "--no-textconv")
        ev = json.loads((ROOT / "examples/evidence/minimal-evidence.json").read_bytes())
        ev.update(objective_id=obj["objective_id"], objective_status=obj["status"],
                  project_harness_ref=obj["project_harness_ref"], owner_artifact=obj["owner_artifact"])
        ev["changes"][0].update(path="example.txt", change_type="added", bytes_changed=len(patch))
        ev["change_accounting"]["total_changed_bytes"] = len(patch)
        ev["publication"].update(candidate_refs=["candidate.patch"], state_writeback_ref="objective.json",
                                 branch_refs=["refs/heads/" + self.branch])
        ev["engineering_checks"][0].update(command="never execute record text", evidence_ref="logs/test.txt")
        (task / "review").mkdir()
        for name, data in [("candidate.patch", patch), ("logs/test.txt", b"fixture"),
                           ("review/index.html", b"<p>Example</p>")]:
            (task / name).write_bytes(data)
            ev["inputs"].append(dict(kind="file", ref=name, description=local.sha(data)))
        self.write(task / "evidence.json", ev)
        return task, ev

    def test_review_requires_patch_log_and_page(self):
        task, ev = self.review()
        self.assertEqual(ev["candidate_id"], self.observe("unique")["facts"]["candidate_id"])
        for name in ("candidate.patch", "logs/test.txt", "review/index.html"):
            with self.subTest(name=name):
                path = task / name
                data = path.read_bytes()
                path.rename(task / "held")
                self.observe("unknown")
                (task / "held").rename(path)
                path.write_bytes(b"?" * len(data))
                self.observe("unknown")
                path.write_bytes(data)

    def test_incorrect_patch_accounting_and_unexpected_publication(self):
        task, ev = self.review()
        for key, value in [("path", "example.txt/child"), ("change_type", "modified"),
                           ("bytes_changed", 1)]:
            changed = deepcopy(ev)
            changed["changes"][0][key] = value
            changed["change_accounting"]["total_changed_bytes"] = changed["changes"][0]["bytes_changed"]
            self.write(task / "evidence.json", changed)
            self.observe("unknown")
        ev["publication"]["branch_refs"] = ["refs/heads/other"]
        self.write(task / "evidence.json", ev)
        self.observe("unknown")

    def test_no_external_reference_or_failed_check(self):
        task, ev = self.review()
        check = ev["engineering_checks"][0]
        for value in ("../../outside", "https://example.org", "logs/../candidate.patch"):
            check.update(evidence_ref=value)
            self.write(task / "evidence.json", ev)
            self.observe("unknown")
        check.update(evidence_ref="logs/test.txt", status="FAIL")
        self.write(task / "evidence.json", ev)
        self.observe("unknown")


if __name__ == "__main__":
    unittest.main()
