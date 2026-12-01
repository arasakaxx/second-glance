def render(r):
    rows = ["# Model evaluation", "", "Positive means spam or smishing. The classifier results use a fixed wording probability threshold of 0.50. The final table measures the combined headline. The app combines wording with two local rules for its headline. The hybrid architecture and thresholds were fixed before testing.", "",
            "## Split and method", "",
            "Both archives were combined before splitting. We retained one representative per normalized template (digits and HTTP URLs folded, punctuation simplified), dropping conflicting-label groups and empty keys. Similar campaign variants may still cross splits. This estimates within-corpus performance, not future fraud prevalence.", ""]
    for name, split in r["splits"].items():
        rows.append(f"- {name.title()} — {split['n']} unique messages, {split['positive']} positive.")
    rows += ["", "The historical stratified split uses seeds 42 and 43. All revised models add 300 authored synthetic transactional messages to fitting only. Calibration and historical test membership are unchanged. The previous hybrid is reconstructed with the original training recipe. An independently written set of 100 ordinary messages from different fictional senders measures transactional false positives. Both test sets were reserved from fitting, calibration and model selection. Vocabulary, document frequency and classifier weights see the fit split only. Logistic models use held-out sigmoid calibration. NB uses its native posterior. All models receive the same split. The hybrid uses unigrams, word pairs and within-word character trigrams and four-grams, sublinear term counts and L2 normalization.", "",
             "## Held-out results", "", "Values below are truncated to six decimal places. Full precision is in app/data/metrics.json.", "",
             "| Model | Precision | Recall | F1 | ROC-AUC | Brier | ECE | Log loss |", "|---|---:|---:|---:|---:|---:|---:|---:|"]
    from decimal import Decimal, ROUND_DOWN
    def fmt(v): return str(Decimal(str(v)).quantize(Decimal(".000001"),rounding=ROUND_DOWN))
    for k,m in r["models"].items():
        rows.append("| "+k+" | "+" | ".join(fmt(m[h]) for h in ("precision","recall","f1","auc","brier","ece","logloss"))+" |")
    m=r["models"]["Calibrated hybrid"]
    rows += ["", f"Shipped model confusion matrix (rows actual ordinary/positive, columns predicted ordinary/positive): {m['matrix']}.", "", "Calibration uses ten equal-width bins. ECE weights each nonempty bin's probability–frequency gap by its share of the test set. Lower Brier and ECE are better.", "",
             "| Probability interval | Messages | Mean probability | Positive fraction |","|---|---:|---:|---:|"]
    for b in m["bins"]:
        rows.append(f"| {b['bin']/10:.1f}–{(b['bin']+1)/10:.1f} | {b['count']} | {fmt(b['predicted'])} | {fmt(b['observed'])} |")
    rows += ["", "## Robustness", "", "Recall on the same held-out positives, with one deterministic transformation at a time. Drop = clean recall minus perturbed recall for that model. The raw hybrid was trained and calibrated without normalization. Letter spacing can merge neighboring words.", "",
             "| Evasion | Raw recall | Raw drop | Normalized recall | Normalized drop |","|---|---:|---:|---:|---:|"]
    raw, norm=r["robustness"].values()
    for k in raw:
        rows.append("| "+k+" | "+" | ".join(fmt(v) for v in [raw[k],raw["Clean"]-raw[k],norm[k],norm["Clean"]-norm[k]])+" |")
    rows += ["", "## Transactional false positives", "",
             "Each item is an authored synthetic example of legitimate service traffic. A false positive is a wording probability of at least 0.50. These counts do not measure real-world prevalence.", "",
             "| Model | Flagged ordinary | Total | False-positive rate |", "|---|---:|---:|---:|"]
    for name, audit in r["transactional"].items():
        rows.append(f"| {name} | {audit['fp']} | {audit['n']} | {fmt(audit['rate'])} |")
    previous = r["models"]["Previous hybrid"]
    worse = [label for key, label in [("precision","precision"),("recall","recall"),("f1","F1"),("auc","ROC-AUC"),
                                      ("brier","Brier score"),("ece","ECE"),("logloss","log loss")]
             if (m[key] > previous[key] if key in ("brier","ece","logloss") else m[key] < previous[key])]
    rows += ["", "Historical metrics that worsened after retraining: " + (", ".join(worse) or "none") + ".",
             f"Previous confusion matrix: {previous['matrix']}.", "", "## Limits", "", "English SMS only. UCI was published in 2011 and Mishra–Soni in 2022. Promotions count as positives. A legitimate bank alert may score high, and a quiet request from a supposed relative may score low. Sender identity, current campaigns, chat and email accuracy have not been validated. Calibration reflects this historical split. Links and drill annotations are separate from classifier weights.", "",
             f"Export size: {r['model_bytes_gzip']} bytes gzipped.", ""]
    headline = r["headlines"]
    rows += ["## Three-signal headlines", "", headline["method"], "",
             "| Set | Actual label | " + " | ".join(headline["outcomes"]) + " |",
             "|---|---|---:|---:|---:|---:|"]
    for row in headline["rows"]:
        rows.append("| " + " | ".join([row["set"], row["label"], *map(str, row["counts"])]) + " |")
    rows += ["", f'Drill scams missed by all three checks: {headline["drillMisses"]}. '
             "Those reveals explain the miss and show the annotated clues.", ""]
    return "\n".join(rows)
