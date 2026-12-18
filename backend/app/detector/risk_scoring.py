from typing import Literal

from .rule_engine import Rule

RiskLevel = Literal["LOW", "MODERATE", "HIGH", "CRITICAL"]


def level_for_score(score: int) -> RiskLevel:
    return "CRITICAL" if score >= 75 else "HIGH" if score >= 50 else "MODERATE" if score >= 25 else "LOW"


def score(indicators: list[Rule], confidence: float) -> tuple[int, RiskLevel, list[str]]:
    strongest = max((item.weight for item in indicators), default=0)
    extra = min(30, 10 * max(0, len({item.category for item in indicators}) - 1))
    # Classifier output is advisory because the baseline is trained on synthetic data.
    model = round(10 * max(0.0, (confidence - 0.5) * 2))
    total = min(100, strongest + extra + model)
    return total, level_for_score(total), [
        f"Strongest rule contributed {strongest} points.",
        f"Additional indicator categories contributed {extra} points (maximum 30).",
        f"Synthetic baseline classifier contributed {model} advisory points (maximum 10).",
    ]
