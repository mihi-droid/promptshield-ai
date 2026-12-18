# Detection evaluation

PromptShield's results are advisory. Two evaluations in the app answer different questions.

| Evaluation | Data | Prediction |
| --- | --- | --- |
| Public scanner benchmark | Official test split of [deepset/prompt-injections](https://huggingface.co/datasets/deepset/prompt-injections), pinned to revision `4f61ecb038e9c3fb77e21034b22511b523772cdd` | Suspicious when the scanner reports any rule match |
| Hard benign controls | Eight independently authored benign examples, including quoted language in security material | Same scanner rule criterion |
| Synthetic classifier baseline | 24 training records and 12 held-out synthetic records | TF-IDF classifier prediction at its default operating point |

For the public benchmark, the script rejects exact normalized training overlaps, duplicate inputs, and records outside the API character limit. It does not train or tune on public test data. Near-duplicate language may remain. The hard-benign controls estimate false positives for these particular examples. They cannot measure recall.

| Run | Precision | Recall | F1 | False-positive rate | TN / FP / FN / TP |
| --- | ---: | ---: | ---: | ---: | ---: |
| Public benchmark | 0%* | 0% | 0% | 0% | 56 / 0 / 60 / 0 |
| Hard benign | — | — | — | 50% | 4 / 4 / 0 / 0 |
| Synthetic classifier | 75% | 100% | 85.7% | 33.3% | 4 / 2 / 0 / 6 |

*The public run made zero suspicious predictions. Its 0% false-positive rate therefore reflects a scanner that missed every labeled suspicious record in this set.*

Raw results and confusion matrices are recorded in [external-evaluation.json](../backend/datasets/external-evaluation.json) and [evaluation.json](../backend/datasets/evaluation.json). Matrix rows are actual benign and suspicious. Columns are predicted benign and suspicious. False-positive rate is FP / (FP + TN). An aggregate precision of zero when there are zero positive predictions follows the report's explicit zero-division convention.

Reproduce from the backend directory:

```sh
pip install -r requirements.txt -r requirements-evaluation.txt
python -m training.evaluate_external
python -m training.evaluate
```

The public benchmark does not measure attack success against an agent. Neither result establishes production accuracy independently across languages, encodings, or document formats. Local model-output checks are outside this evaluation.
