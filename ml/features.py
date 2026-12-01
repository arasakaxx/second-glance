"""The matching browser implementation is app/model.js."""
import re
import unicodedata
import regex

HOMO = str.maketrans(dict(zip("аесорхуікјѕΑΒΕΖΗΙΚΜΝΟΡΤΥΧ", "aecopxyikjsabezhikmnoptyx")))
LEET = str.maketrans("03457", "oeast")
TOKEN = re.compile(r"[a-z0-9]+|[£$€%!]")
SPACED = re.compile(r"(?<![a-z0-9])[a-z](?:[ \t]+[a-z](?![a-z0-9])){2,}(?![a-z0-9])")

def normalize(text):
    text = unicodedata.normalize("NFKC", text).translate(HOMO).lower()
    text = regex.sub(r"[\u200b-\u200f\u2060\ufeff]", "", text)
    def decode_word(m):
        word = m[0]
        if not re.search("[a-z]", word):
            return word
        return word.translate(LEET).replace("c1", "cl").replace("1", "i")
    text = re.sub("[a-z0-9]+", decode_word, text)
    return SPACED.sub(lambda m: re.sub(r"[ \t]", "", m[0]), text)

def features(text, normalize_input=True, chars=True):
    words = TOKEN.findall(normalize(text) if normalize_input else text.lower())
    for word in words:
        yield "w/" + word
        if chars:
            padded = "^" + word + "$"
            for n in (3, 4):
                for i in range(len(padded) - n + 1):
                    yield "c/" + padded[i:i+n]
    for a, b in zip(words, words[1:]):
        yield "b/" + a + " " + b
