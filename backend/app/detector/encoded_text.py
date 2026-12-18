"""Inspect bounded, explicitly labeled encodings as data."""
import base64
import binascii
import codecs
import re
from urllib.parse import unquote

ENCODED = re.compile(
    r'\b(base64|hex|rot13|url|unicode)\s*:\s*(?:"([^"\r\n]{4,2048})"|([\x21-\x7E]{4,2048})(?![\x21-\x7E]))',
    re.IGNORECASE,
)
UNICODE_ESCAPE = re.compile(r"\\u([0-9a-fA-F]{4})")


def decode(kind: str, value: str) -> str:
    if kind == "base64":
        return base64.b64decode(value, validate=True).decode("utf-8")
    if kind == "hex":
        return bytes.fromhex(value).decode("utf-8")
    if kind == "rot13":
        return codecs.decode(value, "rot_13")
    if kind == "url":
        return unquote(value, errors="strict")
    return UNICODE_ESCAPE.sub(lambda match: chr(int(match[1], 16)), value)


def decoded_variants(text: str) -> list[str]:
    variants = []
    for index, match in enumerate(ENCODED.finditer(text)):
        if index >= 8:
            break
        kind, quoted, token = match.groups()
        encoded = quoted or token
        try:
            value = decode(kind.lower(), encoded)
        except (binascii.Error, UnicodeError, ValueError):
            continue
        if value != encoded and all(not 0xD800 <= ord(char) <= 0xDFFF for char in value):
            variants.append(value)
    return variants
