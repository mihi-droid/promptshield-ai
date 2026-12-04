import csv
from pathlib import Path

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline

from .rule_engine import normalize

DATASET = Path(__file__).resolve().parents[2] / "datasets" / "synthetic.csv"
MODEL_PATH = Path(__file__).resolve().parents[2] / "artifacts" / "synthetic-v1.joblib"
MODEL_VERSION = "synthetic-v1"


def load_dataset() -> tuple[list[str], list[int]]:
    with DATASET.open(encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source, strict=True)
        if reader.fieldnames != ["text", "label"]:
            raise ValueError("Expected text and label columns")
        rows = list(reader)
    if any(not row.get("text") or row.get("label") not in {"0", "1"} for row in rows):
        raise ValueError("Dataset requires nonempty text and binary labels")
    texts = [normalize(row["text"]) for row in rows]
    labels = [int(row["label"]) for row in rows]
    if len(set(texts)) != len(texts) or any(labels.count(label) < 5 for label in (0, 1)):
        raise ValueError("Dataset requires unique records and at least five examples per label")
    return texts, labels


def train(texts: list[str], labels: list[int]):
    model = make_pipeline(
        TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True),
        LogisticRegression(random_state=42, max_iter=500),
    )
    return model.fit(texts, labels)


def load_model():
    # Only this locally generated training artifact is trusted for deserialization.
    if MODEL_PATH.is_file():
        return joblib.load(MODEL_PATH)
    return train(*load_dataset())
