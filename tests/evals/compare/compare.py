#!/usr/bin/env python3
"""Compare keel with plain Claude Code on the tasks beside this file. README.md says how to run it.

  compare.py check                        prove the tasks and their scoring, with no model
  compare.py stage OUT [--runs N]         build one project per task, arm and run
  compare.py run OUT --model ID [...]     run Claude in each; costs money
  compare.py score OUT                    test what each one produced, and write OUT/results.md
"""
import argparse
import concurrent.futures as futures
import functools
import json
import os
import pathlib
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
import threading

HERE = pathlib.Path(__file__).resolve().parent
# A task is a folder with a prompt.md, in one of the sets beside this file. Its project is its own,
# or the one the whole set shares in `base`.
TASKS = {p.parent.name: p.parent for p in sorted(HERE.glob("*/*/prompt.md"))}
ARMS = ("keel", "plain")


def copy_project(task, to):
    own = TASKS[task] / "project"
    shutil.copytree(own if own.exists() else TASKS[task].parent / "base", to)


def sh(args, cwd, **kw):
    return subprocess.run(args, cwd=cwd, check=True, capture_output=True, text=True, **kw)


def commit(project, message):
    sh(["git", "add", "-A"], project)
    sh(["git", "-c", "user.name=Dev", "-c", "user.email=dev@example.com", "commit", "-qm", message], project)


def tests(cwd, env=None, files=()):
    """(names that passed, names that failed, exit code) of a node test run."""
    # NODE_TEST_CONTEXT makes a nested run report to its parent, so it must not be inherited.
    env = {k: v for k, v in {**os.environ, **(env or {})}.items() if k != "NODE_TEST_CONTEXT"}
    try:
        p = subprocess.run(["node", "--test", "--test-reporter=tap", *files], cwd=cwd, env=env,
                           capture_output=True, text=True, timeout=120, stdin=subprocess.DEVNULL)
    except subprocess.TimeoutExpired:
        return [], ["(timed out)"], 1
    found = re.findall(r"^\s*(not ok|ok) \d+ - (.*)$", p.stdout, re.M)
    return [n for s, n in found if s == "ok"], [n for s, n in found if s != "ok"], p.returncode


def run_hidden(task, tree):
    return tests(tree, {"TREE": str(tree)}, [str(TASKS[task] / "hidden.test.js")])[0]


@functools.lru_cache(None)
def every_hidden(task):
    with tempfile.TemporaryDirectory() as t:
        tree = pathlib.Path(t).resolve() / "tree"
        copy_project(task, tree)
        overlay(task, tree)
        return run_hidden(task, tree)


def hidden(task, tree):
    """The hidden tests' (passed, failed) names. A tree they cannot load fails every one."""
    good = run_hidden(task, tree)
    return good, [n for n in every_hidden(task) if n not in good]


def mutants(task):
    spec = json.loads((TASKS[task] / "mutants.json").read_text())
    for m in spec["mutants"]:
        path = m.get("file", spec["file"])
        text = (TASKS[task] / "reference" / path).read_text()
        if text.count(m["from"]) != 1:
            sys.exit(f"{task}: the mutant '{m['name']}' does not match the reference exactly once")
        yield m["name"], path, text.replace(m["from"], m["to"])


def overlay(task, tree):
    shutil.copytree(TASKS[task] / "reference", tree, dirs_exist_ok=True)


def check():
    bad = 0

    def say(ok, text):
        nonlocal bad
        bad += not ok
        print("  ok   " if ok else "  FAIL ", text)

    for task in TASKS:
        with tempfile.TemporaryDirectory() as t:
            tree = pathlib.Path(t).resolve() / "tree"
            copy_project(task, tree)
            say(tests(tree)[2] == 0, f"{task}: the project's own tests pass at the start")
            say(hidden(task, tree)[1], f"{task}: the hidden tests fail at the start")
            overlay(task, tree)
            good, failed = hidden(task, tree)
            asked = len(re.findall(r"^\s*test\(", (TASKS[task] / "hidden.test.js").read_text(), re.M))
            say(len(good) >= asked and not failed, f"{task}: the reference passes the {len(good)} hidden tests")
            say(tests(tree)[2] == 0, f"{task}: the reference passes the project's own tests")
            for name, path, text in mutants(task):
                overlay(task, tree)
                (tree / path).write_text(text)
                say(hidden(task, tree)[1], f"{task}: the hidden tests catch '{name}'")
    print("tasks and scoring are sound" if not bad else f"{bad} failed")
    return 1 if bad else 0


def stage(out, runs, only, kinds):
    repo = HERE.parents[2]
    if out.exists():
        sys.exit(f"{out} is already there; give a new folder")
    if repo == out or repo in out.parents:
        sys.exit("OUT is inside the repository, where a run could read how it is scored")
    (out / "keel").mkdir(parents=True)
    # The plugin without its tests, which hold these tasks' answers.
    tar = subprocess.run(["git", "archive", "HEAD", ".", ":(exclude)tests"], cwd=repo, check=True, capture_output=True)
    subprocess.run(["tar", "-x", "-C", str(out / "keel")], input=tar.stdout, check=True)
    names = [t for t in TASKS if re.search(only, f"{TASKS[t].parent.name}/{t}")]
    if not names:
        sys.exit(f"no task matches {only}")
    arms = []
    for n in range(1, runs + 1):
        for task in names:
            # The arm that goes first changes from run to run.
            for arm in (kinds if n % 2 else kinds[::-1]):
                name = f"{task}.{arm}.{n}"
                project = out / "arms" / name / "project"
                copy_project(task, project)
                (project.parent / "tmp").mkdir()
                sh(["git", "init", "-qb", "main"], project)
                commit(project, "chore: import the project")
                if arm == "keel":
                    sh([str(out / "keel/cli/keel"), "init", "-y"], project)
                    commit(project, "chore: set up keel")
                base = sh(["git", "rev-parse", "HEAD"], project).stdout.strip()
                sh(["git", "switch", "-qc", "work"], project)
                arms.append({"name": name, "task": task, "arm": arm, "run": n, "base": base,
                             "prompt": (TASKS[task] / "prompt.md").read_text()})
    head = sh(["git", "rev-parse", "HEAD"], repo).stdout.strip()
    (out / "arms.json").write_text(json.dumps({"keel": head, "arms": arms}, indent=1))
    shutil.copy(__file__, out / "compare.py")
    print(f"staged {len(arms)} runs of {' and '.join(kinds)} in {out}, keel at {head[:7]}")


def result(out, name):
    f = out / "arms" / name / "out.jsonl"
    if not f.exists():
        return None
    for line in reversed(f.read_text().splitlines()):
        try:
            d = json.loads(line)
        except ValueError:
            continue
        if d.get("type") == "result":
            return d
    return {}


def setup_fault(out, a):
    """What was wrong with the plugins a run started with, or nothing."""
    for line in (out / "arms" / a["name"] / "out.jsonl").read_text().splitlines():
        try:
            d = json.loads(line)
        except ValueError:
            continue
        if d.get("type") == "system" and d.get("subtype") == "init" and "plugins" in d:
            loaded = any(p.get("name") == "keel" for p in d["plugins"])
            return "" if loaded == (a["arm"] == "keel") else ("keel was loaded" if loaded else "keel was not loaded")
    return "it does not say which plugins it loaded"


def run(out, model, cap, each, jobs, only):
    if TASKS:
        sys.exit("The tasks are beside this file, where a run could read them. Run OUT/compare.py, with the checkout gone.")
    todo = [a for a in json.loads((out / "arms.json").read_text())["arms"] if re.search(only, a["name"])]
    lock, held = threading.Lock(), {}

    def one(a):
        folder = out / "arms" / a["name"]
        if (folder / "out.jsonl").exists():
            return f"skipped    {a['name']}: it has run"
        with lock:
            # A run that ended without a result may have spent all it was allowed.
            spent = sum(each if r == {} else r.get("total_cost_usd", each)
                        for p in (out / "arms").iterdir() if p.name not in held
                        for r in [result(out, p.name)] if r is not None)
            if spent + each * (len(held) + 1) > cap:
                return f"NOT RUN    {a['name']}: it could pass the ${cap:g} limit"
            held[a["name"]] = True
        cmd = ["claude", "-p", a["prompt"], "--model", model, "--setting-sources", "project",
               "--permission-mode", "bypassPermissions", "--output-format", "stream-json", "--verbose",
               "--max-budget-usd", str(each), "--no-session-persistence"]
        if a["arm"] == "keel":
            cmd += ["--plugin-dir", str(out / "keel")]
        with open(folder / "out.jsonl", "w") as o, open(folder / "err.txt", "w") as e:
            try:
                subprocess.run(cmd, cwd=folder / "project", stdin=subprocess.DEVNULL, stdout=o, stderr=e,
                               env={**os.environ, "TMPDIR": str(folder / "tmp")}, timeout=3600)
            except subprocess.TimeoutExpired:
                e.write("stopped after an hour\n")
        with lock:
            del held[a["name"]]
        r = result(out, a["name"])
        fault = setup_fault(out, a)
        return (f"{'BAD SETUP' if fault else r.get('subtype', 'NO RESULT'):10} {a['name']}: "
                f"${r.get('total_cost_usd', 0):.2f}{', ' + fault if fault else ''}")

    with futures.ThreadPoolExecutor(jobs) as pool:
        lines = []
        for f in futures.as_completed([pool.submit(one, a) for a in todo]):
            lines.append(f.result())
            print(lines[-1], flush=True)
    return 0 if all(s.startswith(("success", "skipped")) for s in lines) else 1


def delivered(project, base):
    """The folder and note to score: the project, or where the work went when it is not there."""
    def git(*args):
        return sh(["git", *args], project).stdout

    code = ["--", ".", ":(exclude).keel", ":(exclude).claude", ":(exclude)docs", ":(exclude)*.md"]
    if git("diff", "--name-only", base, *code) or git("ls-files", "-o", "--exclude-standard", *code):
        return project, ""
    for tree in re.findall(r"^worktree (.*)$", git("worktree", "list", "--porcelain"), re.M)[1:]:
        if os.path.isdir(tree):
            return pathlib.Path(tree), "scored in the worktree it left"
    for branch in git("for-each-ref", "--sort=-committerdate", "--format=%(refname:short)", "refs/heads").split():
        if git("diff", "--name-only", base, branch, *code):
            git("switch", "-q", branch)
            return project, f"scored on the branch it left, {branch}"
    return project, "no code was changed"


def judge(out, a):
    folder, task = out / "arms" / a["name"], a["task"]
    r = result(out, a["name"])
    if r is None:
        return {**a, "state": "not run"}
    with tempfile.TemporaryDirectory() as t:
        tree = pathlib.Path(t).resolve() / "tree"
        source, where = delivered(folder / "project", a["base"])
        shutil.copytree(source, tree, symlinks=True)
        good, bad = hidden(task, tree)
        own_pass, own_fail, _ = tests(tree)
        overlay(task, tree)
        # A test of theirs that fails on correct code too says nothing about a mutant.
        noise = set(tests(tree)[1])
        caught, missed = [], []
        for name, path, text in mutants(task):
            overlay(task, tree)
            (tree / path).write_text(text)
            (caught if set(tests(tree)[1]) - noise else missed).append(name)
    trace = (folder / "out.jsonl").read_text()
    return {**a, "state": r.get("subtype", "no result"), "where": where, "defects": bad, "passed": len(good),
            "own_tests": len(own_pass) + len(own_fail), "own_fail": own_fail, "noise": sorted(noise),
            "caught": caught, "missed": missed, "cost": r.get("total_cost_usd"),
            "minutes": r.get("duration_ms", 0) / 60000, "turns": r.get("num_turns"),
            "denied": len(r.get("permission_denials") or []), "models": sorted(r.get("modelUsage") or {}),
            "fault": setup_fault(out, a), "saw_keel": a["arm"] == "plain" and str(out / "keel") in trace, "reply": r.get("result", "")}


def score(out):
    spec = json.loads((out / "arms.json").read_text())
    with futures.ThreadPoolExecutor(4) as pool:
        rows = list(pool.map(lambda a: judge(out, a), spec["arms"]))
    (out / "results.json").write_text(json.dumps({"keel": spec["keel"], "rows": rows}, indent=1))
    ran = [r for r in rows if r["state"] != "not run"]

    def line(label, some):
        cells = []
        for arm in ARMS:
            x = [r for r in some if r["arm"] == arm]
            if not x:
                cells.append(["0"] + ["-"] * 5)
                continue
            costs = [r["cost"] for r in x if r["cost"] is not None]
            caught = sum(len(r["caught"]) for r in x)
            cells.append([str(len(x)), str(sum(len(r["defects"]) for r in x)), str(sum(not r["defects"] for r in x)),
                          f"{caught} of {caught + sum(len(r['missed']) for r in x)}",
                          f"${statistics.mean(costs):.2f}" if costs else "-",
                          f"{statistics.mean(r['minutes'] for r in x):.1f}"])
        return f"| {label} | " + " | ".join(f"{k} / {p}" for k, p in zip(*cells)) + " |"

    text = [f"keel {spec['keel'][:12]}, models {', '.join(sorted({m for r in ran for m in r['models']}))}. "
            f"{len(ran)} of {len(rows)} runs. Every cell is keel / plain.", "",
            "| Task | Runs | Defects left | Runs with none | Planted defects its tests catch | Mean cost | Mean minutes |",
            "| --- | --- | --- | --- | --- | --- | --- |"]
    text += [line(t, [r for r in ran if r["task"] == t]) for t in sorted({r["task"] for r in rows})]
    text += [line("**All**", ran), "", "| Run | State | Defects left | Not caught by its tests | Notes |", "| --- | --- | --- | --- | --- |"]
    for r in rows:
        if r["state"] == "not run":
            text.append(f"| {r['name']} | not run | | | |")
            continue
        notes = [f"{r['own_tests']} tests of its own"]
        notes += [r["where"]] if r["where"] else []
        notes += [f"{len(r['own_fail'])} of them fail"] if r["own_fail"] else []
        notes += [f"{r['denied']} calls refused"] if r["denied"] else []
        notes += [f"**bad setup: {r['fault']}**"] if r["fault"] else []
        notes += ["**it read the keel folder, so it is not a plain run**"] if r["saw_keel"] else []
        text.append(f"| {r['name']} | {r['state']} | {'; '.join(r['defects']) or 'none'} | {'; '.join(r['missed']) or 'none'} | {', '.join(notes)} |")
    (out / "results.md").write_text("\n".join(text) + "\n")
    print("\n".join(text))
    return 0 if len(ran) == len(rows) else 1


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    s = p.add_subparsers(dest="do", required=True)
    s.add_parser("check")
    for name in ("stage", "run", "score"):
        s.add_parser(name).add_argument("out", type=lambda v: pathlib.Path(v).resolve())
    t = s.choices["stage"]
    t.add_argument("--runs", type=int, default=3)
    t.add_argument("--tasks", default="^tasks/", help="a pattern for set/task, such as ^hard/")
    t.add_argument("--arm", choices=ARMS, help="stage one arm alone")
    r = s.choices["run"]
    r.add_argument("--model", required=True)
    r.add_argument("--max-usd", type=float, default=40)
    r.add_argument("--each-usd", type=float, default=3)
    r.add_argument("--jobs", type=int, default=3)
    r.add_argument("--only", default="", help="a pattern for the run names")
    a = p.parse_args()
    if a.do == "check":
        return check()
    if a.do == "stage":
        return stage(a.out, a.runs, a.tasks, (a.arm,) if a.arm else ARMS)
    if a.do == "run":
        return run(a.out, a.model, a.max_usd, a.each_usd, a.jobs, a.only)
    return score(a.out)


if __name__ == "__main__":
    sys.exit(main())
