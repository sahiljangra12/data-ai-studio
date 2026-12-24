"""Release, reject or roll back a trained model. The studio uses what docs/model/scorecard.json says; only this file (and, with
approval switched off in config.json, collect.py) changes it.

    python release.py list
    python release.py approve  0.5b v202612251200      # a candidate becomes the version the studio uses
    python release.py reject   0.5b v202612251200
    python release.py rollback 0.5b v202612201348      # back to a version that was released before

A candidate is refused when it is worse than the released version: a skill it would lose, or a lower score on the same exam.
Run by .github/workflows/sahil-lab-model-release.yml, by hand only.
"""
from __future__ import annotations

import json
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
CARD, RESULTS = HERE.parent.parent / "docs" / "model" / "scorecard.json", HERE / "results"


def needs_approval(cfg):
    return cfg.get("release", {}).get("needs_approval", True) is not False      # anything but an explicit false means: ask


def load(p, empty):
    return json.loads(p.read_text()) if p.exists() else empty


def save(p, d):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(d, indent=1, ensure_ascii=False) + "\n")


def keep_candidate(results, entry):
    f = Path(results) / "candidates.json"
    d = [e for e in load(f, []) if e["version"] != entry["version"]]
    save(f, d + [entry])


def current(card, key):
    return next((m for m in load(card, {}).get("models", []) if m.get("key") == key and m.get("published")), None)


def worse(new, old):
    """why a candidate must not replace the released version, or an empty list"""
    if not old:
        return []
    why = [f"it loses the skill {s}" for s in old.get("graduated", []) if s not in new.get("graduated", [])]
    a, b = new.get("exam") or {}, old.get("exam") or {}
    if a.get("accuracy") is not None and b.get("accuracy") is not None and a.get("tests") == b.get("tests") and a["accuracy"] < b["accuracy"]:
        why.append(f"it scores {a['accuracy']:.1%} on the exam, the released version {b['accuracy']:.1%}")
    return why


def put(card, key, entry, results, action):
    d = load(card, None)
    if d is None:
        raise SystemExit("There is no scorecard to change.")
    old = current(card, key)
    log = load(Path(results) / "releases.json", [])
    if old and not any(x["entry"]["version"] == old["version"] and x["model"] == key for x in log):
        log.append({"model": key, "action": "released before this log", "at": d.get("updated"), "entry": old})
    d["models"] = [entry if m.get("key") == key else m for m in d["models"]] if any(m.get("key") == key for m in d["models"]) else d["models"] + [entry]
    now = time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime())
    d["updated"] = now
    log.append({"model": key, "action": action, "at": now, "entry": entry})
    save(card, d)
    save(Path(results) / "releases.json", log)


def act(action, key, version, card=CARD, results=RESULTS):
    f = Path(results) / "candidates.json"
    cand = load(f, [])
    hit = next((e for e in cand if e["key"] == key and e["version"] == version), None)
    if action == "rollback":
        back = next((x["entry"] for x in reversed(load(Path(results) / "releases.json", [])) if x["model"] == key and x["entry"]["version"] == version), None)
        if not back:
            raise SystemExit(f"{key} {version} was never released, so there is nothing to go back to.")
        put(card, key, back, results, "rollback")
        return f"{key} is back to {version}."
    if not hit:
        raise SystemExit(f"There is no candidate {key} {version}. Waiting: {', '.join(e['key'] + ' ' + e['version'] for e in cand) or 'none'}.")
    if action == "approve":
        why = worse(hit, current(card, key))
        if why:
            raise SystemExit(f"{key} {version} was not released: " + "; ".join(why) + ".")
        put(card, key, hit, results, "approve")
    save(f, [e for e in cand if e is not hit])
    return f"{key} {version}: {'released' if action == 'approve' else 'rejected'}."


def main(a):
    if a[:1] == ["list"] or not a:
        for e in load(RESULTS / "candidates.json", []):
            old = current(CARD, e["key"])
            print(f"waiting: {e['key']} {e['version']}, exam {e['exam']['accuracy']:.1%}, skills: {', '.join(e['graduated'])}; released now: {old['version'] if old else 'none'}", "| would be refused: " + "; ".join(worse(e, old)) if worse(e, old) else "")
        for m in load(CARD, {}).get("models", []):
            print(f"in use: {m['key']} {m.get('version')}" if m.get("published") else f"not in use: {m['key']}")
        return
    if len(a) != 3 or a[0] not in ("approve", "reject", "rollback"):
        raise SystemExit(__doc__)
    print(act(*a))


if __name__ == "__main__":
    main(sys.argv[1:])
