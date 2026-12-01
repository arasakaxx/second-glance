"""Fetch immutable public archives, verify digests, reconcile overlapping sources."""
import csv
import hashlib
import io
import re
import subprocess
import zipfile
from collections import Counter, defaultdict
from pathlib import Path
import numpy as np
from sklearn.model_selection import train_test_split
from features import normalize

ROOT = Path(__file__).resolve().parent
SOURCES = {
    "uci": ("https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip",
            "1587ea43e58e82b14ff1f5425c88e17f8496bfcdb67a583dbff9eefaf9963ce3"),
    "phishing": ("https://data.mendeley.com/public-files/datasets/f45bkkt8pr/files/edb361de-918d-469f-9106-e84823830665/file_downloaded",
                 "9bbf3188fdad81495d8e82825648b9b63b53fc86841a3d26c02629990b233cc3")
}

def archive(name):
    url, expected = SOURCES[name]
    path = ROOT / ".data" / (name + ".zip")
    path.parent.mkdir(exist_ok=True)
    if not path.exists():
        subprocess.run(["curl", "-fLsS", "--retry", "2", url, "-o", str(path)], check=True)
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f"Invalid {name} checksum at {path}")
    return zipfile.ZipFile(io.BytesIO(data))

def identity(text):
    text = normalize(text)
    text = re.sub(r"(?:https?://|www\.)\S+", "url", text)
    return " ".join(re.findall("[a-z]+|#|[\u0080-\uffff]", re.sub(r"[0-9]+", "#", text)))

def load_data():
    with archive("uci") as z:
        uci = [line.split("\t", 1) for line in z.read("SMSSpamCollection").decode().split("\n") if line.strip()]
    with archive("phishing") as z:
        rows = csv.DictReader(io.StringIO(z.read("Dataset_5971.csv").decode("utf-8-sig")))
        other = [(r["LABEL"].lower(), r["TEXT"]) for r in rows]
    groups = defaultdict(list)
    stats = {}
    for name, records in [("UCI", uci), ("Mishra–Soni", other)]:
        stats[name] = dict(Counter(label for label, _ in records))
        for label, text in records:
            assert label in ("spam", "smishing", "ham")
            groups[identity(text)].append((text.strip(), int(label != "ham")))
    clean = [group[0] for key, group in groups.items() if key and len({y for _, y in group}) == 1]
    return clean, stats, len(groups) - len(clean)

def transactional(partition):
    if partition not in {"fit", "holdout"}:
        raise ValueError("Unknown transactional partition")
    source = ROOT / "transactional" / (partition + ".txt")
    return [s for s in source.read_text().splitlines() if s and not s.startswith("#")]

def historical_split(y):
    y = np.asarray(y)
    fitcal, test = train_test_split(np.arange(len(y)), test_size=.2, stratify=y, random_state=42)
    fit, cal = train_test_split(fitcal, test_size=.1875, stratify=y[fitcal], random_state=43)
    return fit, cal, test
