"""Measure the shipped three-signal checker, without fitting or exporting raw rows."""
import json
import subprocess
from dataset import ROOT, historical_split, load_data, transactional
from report import render



def evaluate(historical, notices):
    payload = {"historical": historical, "transactional": [(text, 0) for text in notices]}
    process = subprocess.run(
        ["node", ROOT.parent / "scripts" / "headline-counts.mjs"],
        input=json.dumps(payload), capture_output=True, text=True, check=True,
    )
    result = json.loads(process.stdout)
    result["method"] = (
        "The 70 drill scenarios and the review messages were used while writing the rules. "
        "The drill counts describe development performance. Neither held-out set was used "
        "to write or tune the rules. Historical positives include spam as well as smishing. "
        "All 100 held-out transactional notices are authored legitimate messages."
    )
    return result


if __name__ == "__main__":
    from train import ASSETS, write

    data, _, _ = load_data()
    _, _, test = historical_split([label for _, label in data])
    metrics = json.loads((ASSETS / "metrics.json").read_text())
    metrics["headlines"] = evaluate([data[i] for i in test], transactional("holdout"))
    write(ASSETS / "metrics.json", metrics)
    (ROOT / "REPORT.md").write_text(render(metrics))
