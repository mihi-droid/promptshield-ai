import json
from pathlib import Path

import joblib
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split

from app.detector.ml_classifier import MODEL_PATH, MODEL_VERSION, load_dataset, train


def main() -> None:
    texts, labels = load_dataset()
    train_x, test_x, train_y, test_y = train_test_split(
        texts, labels, test_size=1 / 3, stratify=labels, random_state=42,
    )
    predictions = train(train_x, train_y).predict(test_x)
    precision, recall, f1, _ = precision_recall_fscore_support(
        test_y, predictions, average="binary", zero_division=0,
    )
    report = {
        "model_version": MODEL_VERSION,
        "dataset": "Synthetic descriptions. This evaluation does not measure real-world accuracy.",
        "train_records": len(train_y),
        "test_records": len(test_y),
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "confusion_matrix_labels": [0, 1],
        "confusion_matrix": confusion_matrix(test_y, predictions, labels=[0, 1]).tolist(),
    }
    report_path = Path(__file__).resolve().parents[1] / "datasets" / "evaluation.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    MODEL_PATH.parent.mkdir(exist_ok=True)
    joblib.dump(train(texts, labels), MODEL_PATH)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
