import gzip
import json
import math
from pathlib import Path
import pytest
from dataset import identity
from features import features, normalize
from report import render
from train import attacks
ROOT=Path(__file__).resolve().parents[1]
ASSETS=ROOT.parent/'app'/'data'

@pytest.mark.parametrize(("source","expected"),[
    ("ＦＲ３３ c1ick раypal","free click paypal"),("he\u200bllo f r e e","hello free"),
    ("£105.30","£105.30"),("Meet at 3","meet at 3"),("Ｆｒｅｅ","free"),
    ("aﬃx","affix"),("e\u0301","é")])
def test_normalization(source,expected):
    assert normalize(source)==expected

def test_features_and_template_key():
    f=list(features("Free tea"));assert {"w/free","b/free tea","c/^fr","c/ee$"}<=set(f)
    assert identity("Pay 154 at https://a.example/one") == identity("pay 940 at https://b.example/two")

def test_evasions():
    for k,v in attacks("Free prize!").items():
        if k != "Clean": assert v != "Free prize!"

def test_export_report_and_accounting():
    r=json.loads((ASSETS/'metrics.json').read_text())
    assert render(r)==(ROOT/'REPORT.md').read_text()
    assert (ASSETS/'model.json').stat().st_size>0
    assert len(gzip.compress((ASSETS/'model.json').read_bytes(),mtime=0))==r['model_bytes_gzip']<1_500_000
    m=r['models']['Calibrated hybrid']
    (tn,fp),(fn,tp)=m['matrix']
    assert tn+fp+fn+tp==r['splits']['test']['n']
    assert tp+fn==r['splits']['test']['positive']
    assert math.isclose(m['precision'],tp/(tp+fp))
    assert math.isclose(m['recall'],tp/(tp+fn))
    assert sum(b['count'] for b in m['bins'])==r['splits']['test']['n']

def test_transactional_partitions_and_counts():
    from dataset import transactional
    fit, held = ([identity(t) for t in transactional(k)] for k in ("fit", "holdout"))
    assert len(fit) == len(set(fit)) >= 300
    assert len(held) == len(set(held)) >= 100
    assert set(fit).isdisjoint(held)
    metrics = json.loads((ASSETS / "metrics.json").read_text())
    assert metrics["authored_fit"] == len(fit)
    for result in metrics["transactional"].values():
        assert result["n"] == len(held) and result["rate"] == result["fp"] / len(held)

def test_headline_table_accounts_for_every_message():
    metrics = json.loads((ASSETS / "metrics.json").read_text())
    report = metrics["headlines"]
    expected = {"Drill (development)": [35, 35], "Historical held-out": [185, 992],
                "Transactional held-out": [0, 100]}
    for group, totals in expected.items():
        rows = [row for row in report["rows"] if row["set"] == group]
        assert [row["label"] for row in rows] == ["Scam / positive", "Legitimate"]
        assert [sum(row["counts"]) for row in rows] == totals
        assert all(len(row["counts"]) == len(report["outcomes"]) for row in rows)
    assert report["drillMisses"] == sum(report["rows"][0]["counts"][2:])
