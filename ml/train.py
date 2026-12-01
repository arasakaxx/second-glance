"""Fit selection-free models; reserve calibration and test data before vectorization."""
import gzip
import json
import re
from functools import partial
from pathlib import Path
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.metrics import (brier_score_loss, confusion_matrix, f1_score, precision_score,
                             recall_score, roc_auc_score, log_loss)
from dataset import load_data, transactional, identity, historical_split
from features import features

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT.parent / "app" / "data"
def write(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False) + "\n")

def measure(y, p):
    pred = p >= .5
    # Equal-width bins include the upper endpoint in the final bin.
    ids = np.minimum((p * 10).astype(int), 9)
    bins = []
    for i in range(10):
        ix = ids == i
        if ix.any():
            bins.append(dict(bin=i, count=int(ix.sum()), predicted=float(p[ix].mean()), observed=float(y[ix].mean())))
    ece = sum(b["count"] * abs(b["predicted"] - b["observed"]) for b in bins) / len(y)
    return dict(precision=precision_score(y, pred), recall=recall_score(y, pred),
                f1=f1_score(y, pred), auc=roc_auc_score(y, p), brier=brier_score_loss(y, p),
                ece=ece, logloss=log_loss(y, p), matrix=confusion_matrix(y, pred).tolist(), bins=bins)

def attacks(text):
    def transform(word):
        if len(word[0]) < 4:
            return word[0]
        return " ".join(word[0]) + "  "
    return {
        "Clean": text,
        "Full-width letters": re.sub(r"[!-~]", lambda m: chr(ord(m[0])+0xfee0), text),
        "Zero-width spaces": re.sub(r"(?<=[A-Za-z])(?=[A-Za-z])", "\u200b", text),
        "Cyrillic lookalikes": text.translate(str.maketrans("aeco", "аесо")),
        "Leetspeak": re.sub(r"[A-Za-z]+", lambda m: m[0].lower().translate(str.maketrans("eosa","3054")) if len(m[0])>2 else m[0], text),
        "Spaced letters": re.sub(r"[A-Za-z]+", transform, text)
    }

def train():
    data, counts, excluded = load_data()
    texts, labels = zip(*data)
    x, y = np.array(texts, dtype=object), np.array(labels)
    fit, cal, test = historical_split(y)
    authored = transactional("fit")
    audit = transactional("holdout")
    historical_keys = {identity(t) for t in texts}
    fit_keys = {identity(t) for t in authored}
    audit_keys = {identity(t) for t in audit}
    assert len(fit_keys) == len(authored) and len(audit_keys) == len(audit)
    assert historical_keys.isdisjoint(fit_keys | audit_keys) and fit_keys.isdisjoint(audit_keys)
    augmented = np.concatenate([fit, np.arange(len(y), len(y) + len(authored))])
    x = np.concatenate([x, np.array(authored, dtype=object)])
    y = np.concatenate([y, np.zeros(len(authored), dtype=int)])
    transactional_results = {}
    scores = {}
    robust = {}
    for name, chars, normalized in [("Previous hybrid", True, True), ("Word NB", False, True), ("Word logistic", False, True),
                                    ("Raw hybrid", True, False), ("Calibrated hybrid", True, True)]:
        analyzer = partial(features, normalize_input=normalized, chars=chars)
        vec = TfidfVectorizer(analyzer=analyzer, min_df=2, max_features=22000, sublinear_tf=True)
        training = fit if name == "Previous hybrid" else augmented
        matrix = vec.fit_transform(x[training])
        clf = MultinomialNB(alpha=.2) if name == "Word NB" else LogisticRegression(C=8, max_iter=400, solver="liblinear",random_state=17)
        clf.fit(matrix, y[training])
        if name == "Word NB":
            p = clf.predict_proba(vec.transform(x[test]))[:,1]
        else:
            # One sigmoid fitted to held-out logits, never the test outcomes.
            sig = LogisticRegression(C=100, solver="lbfgs", tol=1e-10)
            sig.fit(clf.decision_function(vec.transform(x[cal])).reshape(-1,1), y[cal])
            def predict(messages):
                logits = clf.decision_function(vec.transform(messages))
                return sig.predict_proba(logits.reshape(-1,1))[:,1]
            p = predict(x[test])
        scores[name] = measure(y[test], p)
        if name in ("Previous hybrid", "Calibrated hybrid"):
            fp = int((predict(audit) >= .5).sum())
            transactional_results[name] = dict(n=len(audit), fp=fp, rate=fp / len(audit))
        if chars and name != "Previous hybrid":
            transformed = [attacks(t) for t in x[test][y[test] == 1]]
            robust[name] = {k: float(np.mean(predict([a[k] for a in transformed]) >= .5)) for k in transformed[0]}
        if name == "Calibrated hybrid":
            slope = float(sig.coef_[0,0])
            model = dict(bias=float(clf.intercept_[0]*slope + sig.intercept_[0]), features={
                k:[float(vec.idf_[i]), float(clf.coef_[0,i]*slope)] for k,i in sorted(vec.vocabulary_.items())})
            write(ASSETS/"model.json", model)
            # Original, non-corpus QA strings avoid redistributing personal SMS content.
            parts = ["Aunt Lio will meet us", "Claim a fr33 prize", "Your аccount is on hold", "Ｔｅｘｔ us", "f r e e pass", "Room 103 closes", "c1ick to confirm", "Tea 🫖 at five", "I paid £14", "Can we call?", "pa\u200bypal alert", "Visit quill.example"]
            fixture = [a + sep + b for sep in (" — ", "\n") for a in parts for b in parts]
            write(ROOT.parent/"tests"/"parity.json", [[s,float(v)] for s,v in zip(fixture,predict(fixture))])
    report = dict(authored_fit=len(authored), transactional=transactional_results, sources=counts,excluded_groups=excluded,splits={k:{"n":len(ix),"positive":int(y[ix].sum())} for k,ix in [("fit",fit),("calibration",cal),("test",test)]},models=scores,robustness=robust,model_bytes_gzip=len(gzip.compress((ASSETS/"model.json").read_bytes(),mtime=0)))
    from evaluate_headlines import evaluate
    report["headlines"] = evaluate([(x[i], int(y[i])) for i in test], audit)
    write(ASSETS/"metrics.json", report)
    from report import render
    (ROOT/"REPORT.md").write_text(render(report))
    print(report["splits"], scores["Calibrated hybrid"], report["model_bytes_gzip"])

if __name__ == "__main__":
    train()
