"""Trains the intent model on intents_v1.jsonl (CPU, about a minute, free) and writes docs/model/intent.json for the browser.

Hashed words, word pairs and letter triples -> softmax regression, weights rounded to 8 bits. The browser half is
docs/assets/intel.js (Intel.features / Intel.intent); check_intel.mjs asserts that both give the same probabilities.
Needs scikit-learn and numpy.  python train_intents.py"""
import base64, hashlib, json, re, sys, time
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[2]; DIM, LABELS = 8192, ["edit", "figures", "general", "model"]
def fnv(s):
    h = 2166136261
    for ch in s.encode("utf-16-le")[::2]: h = ((h ^ ch) * 16777619) & 0xFFFFFFFF
    return h
def features(text):
    w = re.findall(r"[a-z0-9]+", text.lower().replace("’", "'").replace("'", "")); out = set()
    for i, x in enumerate(w):
        out.add(fnv("w:" + x) % DIM); p = "^" + x + "$"
        if i + 1 < len(w): out.add(fnv("b:" + x + " " + w[i + 1]) % DIM)
        for k in range(len(p) - 2): out.add(fnv("c:" + p[k:k + 3]) % DIM)
    if w: out.add(fnv("s:" + w[0]) % DIM)
    return sorted(out)
def matrix(T):
    I, J, V = [], [], []
    for i, t in enumerate(T):
        f = features(t); I += [i] * len(f); J += f; V += [1 / max(1, len(f)) ** .5] * len(f)
    return csr_matrix((V, (I, J)), shape=(len(T), DIM))
def external():
    """questions written for other tests of the studio, never used for training"""
    bank = [json.loads(f.read_text()) for f in sorted((ROOT / "tools/data-ai-studio/eval/bank/questions").glob("*.json"))]; bank = [q for q in bank if not str(q.get("file", q.get("id", ""))).startswith(("pdf", "photo"))]
    src = (ROOT / "tools/data-ai-studio/browser/test_router.py").read_text(); gen = src[src.index("GENERAL = ["):src.index("rng = np")]
    router = [q for q, route in re.findall(r'\(\"((?:[^\"\\]|\\.)*)\", \"(local|cloud)\"', gen) if len(re.findall(r"[a-z]{2,}", q.lower())) >= 3 and not re.search(r"\d", q)]
    ex = json.loads((HERE.parent / "everyday_exam.json").read_text()); ex = ex if isinstance(ex, list) else next(v for v in ex.values() if isinstance(v, list))
    return {"question bank, real tables": ([q.get("question") or q.get("q") for q in bank], "table"), "routing benchmark, general questions": (router, "general"), "everyday exam": ([q.get("question") or q.get("q") for q in ex], "general")}
def main():
    t0 = time.time(); rows = [json.loads(l) for l in open(HERE / "intents_v1.jsonl")]; by = {s: [r for r in rows if r["split"] == s] for s in ("train", "val", "test")}
    X = {s: matrix([r["text"] for r in v]) for s, v in by.items()}; Y = {s: np.array([LABELS.index(r["label"]) for r in v]) for s, v in by.items()}; trials, best = [], None
    for C in (.3, 1, 3, 10, 30):
        m = LogisticRegression(C=C, max_iter=600).fit(X["train"], Y["train"]); p = m.predict_proba(X["val"]); loss = float(-np.log(p[np.arange(len(p)), Y["val"]]).mean()); trials.append(dict(C=C, val_loss=round(loss, 4), val_accuracy=round(float((p.argmax(1) == Y["val"]).mean()), 4), train_loss=round(float(-np.log(m.predict_proba(X["train"])[np.arange(len(Y["train"])), Y["train"]]).mean()), 4)))
        if best is None or loss < best[0]: best = (loss, C, m)
    m = best[2]; scale = float(np.abs(m.coef_).max()) / 127; W = np.round(m.coef_ / scale).astype(np.int8)
    def prob(T): z = matrix(T) @ (W.T * scale) + m.intercept_; e = np.exp(z - z.max(1, keepdims=True)); return e / e.sum(1, keepdims=True)
    P = prob([r["text"] for r in by["test"]]); pred, G = P.argmax(1), LABELS.index("general")
    conf = [[int(((Y["test"] == a) & (pred == b)).sum()) for b in range(4)] for a in range(4)]
    ext = {}
    for name, (Q, want) in external().items():
        p = prob(Q)[:, G]; ext[name] = dict(n=len(Q), right=round(float(((p >= .5) == (want == "general")).mean()), 4), **({"sent_to_general_at_0.9": round(float((p >= .9).mean()), 4)}))
    rep = dict(model="Sahil Lab intent model", version="v1", corpus_sha256=json.loads((HERE / "manifest.json").read_text())["sha256"], trained="2026-12-24", where="CPU, no GPU, cost 0", seconds=None, train_rows=len(by["train"]), trials=trials, chosen_C=best[1],
               test=dict(rows=len(P), accuracy=round(float((pred == Y["test"]).mean()), 4), general_vs_table=round(float(((pred == G) == (Y["test"] == G)).mean()), 4), labels=LABELS, confusion_rows_true=conf), external=ext)
    rep["seconds"] = round(time.time() - t0, 1); (HERE / "report.json").write_text(json.dumps(rep, indent=1) + "\n")
    sample = [r["text"] for r in by["test"]][::33] + ["What’s Bayes’ rule?", ""]; out = dict(version="v1", dim=DIM, labels=LABELS, scale=scale, bias=[float(b) for b in m.intercept_], weights=base64.b64encode(W.tobytes()).decode())
    (ROOT / "docs/model/intent.json").write_text(json.dumps(out)); (HERE / "parity.json").write_text(json.dumps([dict(text=t, p=[round(float(x), 6) for x in p]) for t, p in zip(sample, prob(sample))], indent=0, ensure_ascii=False) + "\n")
    print(json.dumps(rep, indent=1)); print("size", (ROOT / "docs/model/intent.json").stat().st_size)
if __name__ == "__main__": main()
