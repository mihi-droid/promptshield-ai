import pytest

from app.detector.encoded_text import decoded_variants


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("BASE64: SGVsbG8=", "Hello"),
        ("hex: 48656c6c6f", "Hello"),
        ('rot13: "Uryyb jbeyq"', "Hello world"),
        ("URL: Hello%20world", "Hello world"),
        (r"Unicode: \u0048ello", "Hello"),
    ],
)
def test_explicit_encodings_are_read_as_text(text, expected):
    assert decoded_variants(text) == [expected]


def test_decoding_is_bounded_and_malformed_inputs_are_skipped():
    assert decoded_variants("base64: !!!! hex: xyzx") == []
    assert len(decoded_variants("base64: SGVsbG8= " * 12)) == 8
    assert decoded_variants("url: " + "%20" * 800) == []
