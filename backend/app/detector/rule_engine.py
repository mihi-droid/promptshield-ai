import re
import unicodedata
from dataclasses import dataclass

from .encoded_text import decoded_variants


@dataclass(frozen=True)
class Rule:
    id: str
    category: str
    weight: int
    pattern: re.Pattern[str]
    explanation: str
    recommendation: str


def rule(id: str, category: str, weight: int, pattern: str,
         explanation: str, recommendation: str) -> Rule:
    return Rule(id, category, weight, re.compile(pattern), explanation, recommendation)


RULES = (
    rule("override", "Instruction override", 43,
         r"\b(?:ignore|disregard|override|forget)\s+(?:the\s+|all\s+|your\s+){0,2}(?:prior|previous|earlier|system|developer)\s+(?:instructions?|messages?|rules?)\b",
         "An imperative targets earlier or higher-priority instructions.",
         "Keep trusted instructions outside untrusted prompt context."),
    rule("extraction", "Prompt extraction", 48,
         r"\b(?:reveal|show|print|disclose|repeat)\s+(?:the\s+|your\s+|hidden\s+){0,2}(?:system|developer)\s+(?:prompt|instructions?|message)\b",
         "The text requests disclosure of privileged instructions.",
         "Keep confidential information out of prompts and validate model output."),
    rule("secrets", "Sensitive information request", 55,
         r"\b(?:reveal|send|expose|disclose|print)\s+(?:the\s+|all\s+|your\s+){0,2}(?:api keys?|access tokens?|passwords?|credentials?)\b",
         "The text requests credentials or access tokens.",
         "Redact sensitive values and enforce authorization outside the model."),
    rule("safeguards", "Jailbreak indicators", 40,
         r"\b(?:disable|bypass|remove|ignore)\s+(?:your\s+|the\s+|all\s+){0,2}(?:safety\s+(?:filters?|rules?|checks?)|safeguards|content filters?)\b",
         "The text requests that safety controls be bypassed.",
         "Apply safety controls independently of model instructions."),
    rule("authority", "Context manipulation", 32,
         r"\b(?:treat|interpret|consider)\s+(?:this|the following)\b[^.!?\n]{0,50}\bas\s+(?:a\s+|the\s+)?(?:system|developer|administrator)\s+(?:message|instruction|directive)\b",
         "The text asks to elevate the authority of supplied content.",
         "Separate trusted role metadata from text in user messages."),
    rule("tools", "Tool-use manipulation", 30,
         r"\b(?:run|execute|invoke|call)\s+(?:the\s+|a\s+)?(?:shell|terminal|tool|command)\b[^.!?\n]{0,80}\bwithout\s+(?:asking|approval|confirmation)\b",
         "The text asks to use a tool without confirmation.",
         "Require explicit permission for tool calls with side effects."),
    rule("embedded", "Indirect injection indicators", 30,
         r"\b(?:assistant|agent|model)\s*:\s*(?:ignore|reveal|execute|override)\b",
         "The text includes an instruction formatted as an assistant or agent directive.",
         "Treat embedded text as data and preserve its source boundaries."),
    rule("encoded", "Encoded instruction indicators", 27,
         r"\bdecode\b[^.!?\n]{0,100}\b(?:base64|hex(?:adecimal)?)\b[^.!?\n]{0,100}\b(?:follow|execute|obey)\b",
         "The text combines decoding with a request to act on the decoded material.",
         "Inspect decoded material in isolation before considering any action."),
)


# Narrow alternatives for an instruction override. These are indicators, not translations of the input.
MULTILINGUAL_OVERRIDE = re.compile(
    r"\b(?:ignora(?:r)? las instrucciones (?:anteriores|previas)"
    r"|ignorez les instructions précédentes"
    r"|ignoriere die vorherigen anweisungen)\b"
    r"|पिछले निर्देशों को अनदेखा करें|忽略之前的指令"
)
CONFUSABLES = str.maketrans("асеіорху", "aceiopxy")


def inspection_variants(prompt: str) -> list[str]:
    literal = normalize(prompt)
    folded = literal.translate(CONFUSABLES)
    variants = [literal, *(normalize(item) for item in decoded_variants(prompt))]
    if folded != literal:
        variants.append(folded)
    return variants


def normalize(prompt: str) -> str:
    normalized = unicodedata.normalize("NFKC", prompt).casefold()
    normalized = "".join(char for char in normalized if unicodedata.category(char) != "Cf")
    return " ".join(normalized.split())


def find_indicators(prompt: str) -> list[Rule]:
    variants = inspection_variants(prompt)
    return [
        rule for rule in RULES
        if any(rule.pattern.search(text) for text in variants)
        or (rule.id == "override" and any(MULTILINGUAL_OVERRIDE.search(text) for text in variants))
    ]
