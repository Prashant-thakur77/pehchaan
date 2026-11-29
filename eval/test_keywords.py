from __future__ import annotations

from keywords import correct


def test_devanagari_and_roman_and_synonyms() -> None:
    assert correct("मुझे पानी चाहिए", "paani")
    assert correct("pani chahiye", "paani")
    assert correct("थोड़ा जल दो", "paani")
    assert correct("मुझे दरद हो रहा", "dard")


def test_wrong_or_empty_is_not_correct() -> None:
    assert not correct("मुझे भूख लगी है", "paani")
    assert not correct("", "dard")
    assert not correct(None, "dard")
    assert not correct("panic", "paani")  # Roman keywords match whole words only


def test_nukta_does_not_matter() -> None:
    assert correct("ठंढ लग रही", "thand")
