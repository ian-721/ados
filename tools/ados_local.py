"""Read back an explicitly attached ADOS checkout. No discovery or execution of record content."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess

if __package__:
    from .ados_core import validate_objective
    from .ados_evidence import validate_evidence_binding, validate_transition
else:
    from ados_core import validate_objective
    from ados_evidence import validate_evidence_binding, validate_transition


class Gap(ValueError):
    """A fact required for reconciliation is unknown or inconsistent."""


def require(ok, message):
    if not ok:
        raise Gap(message)


def plain(path, *, directory=False):
    info = path.lstat()
    require(not stat.S_ISLNK(info.st_mode) and not (
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    ), "link or reparse point")
    if directory:
        require(stat.S_ISDIR(info.st_mode), "directory required")
    else:
        require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1, "regular private file required")


def read(root, name):
    # Only fixed names or a single whitelisted log basename reach this function.
    path = root / name
    require(not re.fullmatch(r"CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]", path.stem, re.I),
            "unsupported device name")
    try:
        plain(path.parent, directory=True)
        plain(path)
        before = path.stat()
        with path.open("rb") as stream:
            data = stream.read(8 * 1024 * 1024 + 1)
        after = path.stat()
        require(os.path.samestat(before, after) and before.st_mtime_ns == after.st_mtime_ns
                and len(data) == after.st_size, f"changed or oversized: {name}")
    except OSError as exc:
        raise Gap(f"unavailable: {name}") from exc
    require(0 < len(data) <= 8 * 1024 * 1024, f"empty or oversized: {name}")
    return data


def document(data):
    def unique(items):
        result = dict(items)
        require(len(result) == len(items), "duplicate JSON key")
        return result

    value = json.loads(data.decode("utf-8"), object_pairs_hook=unique)
    require(isinstance(value, dict), "expected a JSON record")
    return value


def sha(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


def git(root, *args, outside=False, input_data=b""):
    env = dict(os.environ, LC_ALL="C", GIT_NO_LAZY_FETCH="1", GIT_ALLOW_PROTOCOL="",
               GIT_TERMINAL_PROMPT="0")
    require(not any(env.get(key) for key in (
        "GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE",
        "GIT_OBJECT_DIRECTORY", "GIT_ALTERNATE_OBJECT_DIRECTORIES", "GIT_CEILING_DIRECTORIES",
    )), "Git location override")
    result = subprocess.run(
        ["git", "--no-optional-locks", "--no-pager", "--literal-pathspecs",
         "-c", "core.fsmonitor=false", "-c", "core.untrackedCache=false", *args],
        cwd=root, env=env, input=input_data, capture_output=True, timeout=30,
    )
    if outside:
        require(result.returncode == 128 and result.stderr.startswith(
            b"fatal: not a git repository (or any of the parent directories)"),
            "records must be outside Git")
    else:
        require(result.returncode == 0, f"Git could not read {args[0]}")
    return result.stdout


def identity(root, records):
    # The caller must independently verify project membership before passing the absolute path.
    require(root.name.casefold() != "kit" and
            "ados-software-01" not in {part.casefold() for part in root.parts},
            "unsupported checkout")
    require(records.is_absolute() and records == root.with_name(root.name + ".ados-work")
            and ".." not in records.parts, "expected the attached sibling records root")
    for directory in (*root.parents, root, records, root / ".git"):
        plain(directory, directory=True)
    require(not os.path.lexists(records / ".git"), "unexpected Git metadata under records")
    git(records, "rev-parse", "--show-toplevel", outside=True)

    def value(*args):
        return git(root, *args).decode("utf-8").rstrip("\r\n")

    require(Path(value("rev-parse", "--show-toplevel")) == root and
            Path(value("rev-parse", "--path-format=absolute", "--git-common-dir")) == root / ".git",
            "not an independent checkout")
    for marker in ("index.lock", "HEAD.lock", "MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD",
                   "rebase-merge", "rebase-apply", "sequencer"):
        require(not os.path.lexists(root / ".git" / marker), "Git operation in progress")
    origin = value("remote", "get-url", "--all", "origin")
    require(re.fullmatch(r"https://github\.com/[\w.-]+/[\w.-]+\.git", origin, re.ASCII),
            "unsupported origin")
    base = value("rev-parse", "--verify", "HEAD")
    branch = value("branch", "--show-current")
    require(branch and value("worktree", "list", "--porcelain").splitlines() == [
        "worktree " + root.as_posix(), "HEAD " + base, "branch refs/heads/" + branch,
    ], "detached or shared checkout")
    return dict(worktree=str(root), records=str(records), common_dir=str(root / ".git"),
                origin=origin, branch=branch, base=base)


def diff(root, *args):
    return git(root, "diff", "--cached", "--binary", "--no-ext-diff", "--no-textconv", *args)


def changes(root):
    # Asking for both sides as delete/add prevents an in-scope rename hiding its other endpoint.
    def names(*args):
        return [entry.decode("utf-8") for entry in git(root, *args).split(b"\0") if entry]

    options = ["--name-only", "-z", "--no-renames", "--no-ext-diff", "--no-textconv",
               "--ignore-submodules=none"]
    flags = git(root, "ls-files", "-v", "-z").split(b"\0")
    require(all(not entry or entry.startswith(b"H ") for entry in flags),
            "unmerged or hidden index entries")
    # Reject checkout-specific content filters before asking Git to compare worktree bytes.
    files = [entry[2:] for entry in flags if entry]
    if files:
        filters = git(root, "check-attr", "-z", "--stdin", "filter",
                      input_data=b"\0".join(files) + b"\0").split(b"\0")
        require(all(value in (b"unspecified", b"unset") for value in filters[2::3]),
                "content filter requires independent inspection")
    return dict(staged=names("diff", "--cached", *options),
                unstaged=names("diff", *options),
                untracked=names("ls-files", "-z", "--others", "--exclude-standard"))


def bind(task, obj, actual):
    raw = read(task, "history/00-plan.json")
    plan = document(raw)
    require(not validate_objective(plan) and plan["status"] == "READY" and
            plan["authorization"] == "PLAN", "invalid original plan")
    require(obj["authorization"] == "IMPLEMENT" and
            obj.get("owner_approval_ref") == "history/01-approval.md", "approval reference")
    decision = read(task, "history/01-approval.md")
    expected = plan["sources"] + [
        dict(kind="runtime", ref="local:" + key, description=value) for key, value in actual.items()
    ] + [dict(kind="file", ref="history/00-plan.json", description=sha(raw)),
         dict(kind="decision", ref="history/01-approval.md", description=sha(decision))]
    require(obj["sources"] == expected, "checkout, branch, plan or decision mismatch")
    pin = actual["origin"].removeprefix("https://github.com/").removesuffix(".git")
    require(plan["project_harness_ref"].split("#")[0] == pin + "@" + actual["base"],
            "harness does not match origin and HEAD")
    lines = decision.decode("utf-8").splitlines()
    context = dict(objective_id=task.name, authorization="IMPLEMENT", plan_sha256=sha(raw)[7:], **actual)
    for key, value in context.items():
        require([s for s in lines if s.startswith(key + ":")] == [f"{key}: {value}"],
                "approval context mismatch")
    frozen = dict(plan, authorization="IMPLEMENT", status=obj["status"],
                  sources=expected, owner_approval_ref="history/01-approval.md")
    require(obj == frozen, "objective differs from approved plan")
    require(not validate_transition(plan, dict(frozen, status="RUNNING")), "invalid activation")
    return plan["allowed_scope"]


def check_review(root, task, obj, changed, patch):
    ev = document(read(task, "evidence.json"))
    require(not validate_evidence_binding(obj, ev), "invalid evidence or binding")
    pub = ev["publication"]
    require(ev["product_acceptance_status"] == "PENDING_OWNER" and not ev["blockers"]
            and pub["state"] == "VERIFIED" and not pub["merged"] and not pub["released"]
            and pub["branch_refs"] == ["refs/heads/" + git(root, "branch", "--show-current").decode().strip()]
            and pub["candidate_refs"] == ["candidate.patch"] and not pub["pull_request_refs"]
            and pub["state_writeback_ref"] == "objective.json", "publication or decision conflict")

    def artifact(name):
        data = read(task, name)
        refs = [s["description"] for s in ev["inputs"] if s["kind"] == "file" and s["ref"] == name]
        require(refs == [sha(data)], f"missing or mismatched digest: {name}")
        return data

    require(patch and artifact("candidate.patch") == patch, "candidate patch differs from index")
    require(ev["owner_artifact"] == obj["owner_artifact"] and
            ev["owner_artifact"]["location"] == "review/index.html", "review location mismatch")
    artifact("review/index.html")
    logs = []
    for check in ev["engineering_checks"]:
        name = check["evidence_ref"]
        require(re.fullmatch(r"logs/[A-Za-z0-9][A-Za-z0-9_-]*\.(txt|log|md)", name),
                "expected a local check log")
        require(check["status"] == "PASS", "check not recorded as passing")
        artifact(name)
        logs.append(name)

    entries = diff(root, "--name-status", "-z", "--find-renames").split(b"\0")
    types = {"M": "modified", "A": "added", "D": "deleted", "R": "renamed"}
    parts, paths = [], set()
    for item in ev["changes"]:
        require(len(entries) > 1 and entries[0], "extra declared change")
        kind = types.get(chr(entries.pop(0)[0]))
        pair = [item["path"]]
        if "from_path" in item:
            pair.insert(0, item["from_path"])
        require(kind == item["change_type"] and (kind == "renamed") == (len(pair) == 2)
                and entries[:len(pair)] == [p.encode() for p in pair], "change list mismatch")
        del entries[:len(pair)]
        paths.update(pair)
        part = diff(root, "--", *pair)
        require(len(part) == item["bytes_changed"], "per-file patch size mismatch")
        parts.append(part)
    require(entries == [b""] and paths == set(changed["staged"]) and b"".join(parts) == patch,
            "total patch or file set mismatch")
    require(document(read(task, "evidence.json")) == ev, "evidence changed during inspection")
    return dict(candidate_id=ev["candidate_id"], patch="candidate.patch", sha256=sha(patch)[7:],
                page="review/index.html", check_logs=logs, checks="declared PASS, logs located")


def reconcile(root, records, task, obj, actual):
    scope = bind(task, obj, actual)
    changed = changes(root)
    require(all(name in scope for group in changed.values() for name in group),
            "change outside approved files")
    facts = dict(branch=actual["branch"], head=actual["base"], changes=changed,
                 process="unknown", decision="history/01-approval.md", plan="history/00-plan.json")
    require(not any(changed[k] for k in ("unstaged", "untracked")),
            "working tree differs from index")
    patch = diff(root)
    if obj["status"] == "OWNER_REVIEW":
        facts.update(check_review(root, task, obj, changed, patch))
    else:
        require(not os.path.lexists(task / "evidence.json"), "unreconciled evidence")
        read(task, "logs/progress.md")
        facts["progress"] = "logs/progress.md"
        if patch or os.path.lexists(task / "logs/checkpoint.patch"):
            require(read(task, "logs/checkpoint.patch") == patch, "checkpoint differs from index")
            facts["checkpoint_sha256"] = sha(patch)[7:]
    require(identity(root, records) == actual and changes(root) == changed and diff(root) == patch
            and document(read(task, "objective.json")) == obj, "readback changed during inspection")
    return facts


def inspect_local(records):
    """Return observations only. Never grant authority, pick by recency or repair a partial write."""
    result = dict(selection="unknown", active=[], history=[], plans=[])
    try:
        root = Path.cwd()
        records = Path(records)
        actual = identity(root, records)
        children = set(records.iterdir())
        observed = {}
        active = []
        for task in sorted(children):
            is_directory = stat.S_ISDIR(task.lstat().st_mode)
            plain(task, directory=is_directory)
            if not is_directory:
                require(not task.name.endswith((".tmp", ".lock")), "pending write")
                continue
            require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{2,127}", task.name)
                    and not task.name.endswith("."), "unsupported task directory")
            observed[task] = task.stat().st_mtime_ns
            require(not any(p.name.lower().endswith((".tmp", ".lock")) for p in task.iterdir()),
                    "pending write")
            obj = document(read(task, "objective.json"))
            require(not validate_objective(obj) and obj["objective_id"] == task.name,
                    "invalid objective or directory mismatch")
            summary = dict(id=task.name, title=obj["outcome"].strip().splitlines()[0][:80],
                           status=obj["status"], authorization=obj["authorization"])
            if obj["status"] == "DONE":
                result["history"].append(summary)
            elif obj["status"] == "READY":
                result["plans"].append(summary)
            else:
                result["active"].append(summary)
                active.append((task, obj))
        if len(active) == 1:
            result["facts"] = reconcile(root, records, *active[0], actual)
        require(children == set(records.iterdir()) and
                all(folder.stat().st_mtime_ns == stamp for folder, stamp in observed.items()),
                "task directories changed")
        result["selection"] = "none" if not active else "unique" if len(active) == 1 else "ambiguous"
    except Gap as exc:
        result.pop("facts", None)
        result["gap"] = str(exc)
    except (OSError, ValueError, RecursionError, subprocess.SubprocessError):
        result.pop("facts", None)
        result["gap"] = "unreadable or incomplete local observation"
    return result


def report(records):
    result = inspect_local(records)
    print(json.dumps(result, indent=2, sort_keys=True))
    return int(result["selection"] == "unknown")
