"""Turkish-aware sentence and clause segmenter using phonotactic and structural rules."""

from __future__ import annotations

import re
from dataclasses import dataclass

# Structural dotted spans (language-agnostic)
_URL_PATTERN = re.compile(
    r"(?:https?://|www\.)[^\s<>\"'()]+(?<![.,;:!?])"
    r"|"
    r"\b[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:com|net|org|edu|gov|bel|pol|mil|k12|av|dr|gen|biz|info|io|ai|co|tr|app|dev|xyz|de|uk|fr|nl|me)(?:\.tr)?(?:/[^\s<>\"'()]+(?<![.,;:!?]))?",
    re.IGNORECASE,
)

_EMAIL_PATTERN = re.compile(
    r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
)

_IPV4_PATTERN = re.compile(r"\b\d{1,3}(?:\.\d{1,3}){3}\b")

# Dates (08.12.2026), times (14.30), decimals/thousands (12.500,50 / 3.14)
_NUMERIC_DOT_PATTERN = re.compile(r"\d+(?:\.\d+)+")

# Ellipsis (...)
_ELLIPSIS_PATTERN = re.compile(r"\.{2,}")

_PARAGRAPH_BREAK_RE = re.compile(r"\r?\n[ \t]*\r?\n+")
_LIST_LINE_RE = re.compile(r"^[ \t]*(?:[-•*]|\d+[.)])[ \t]+\S")
_LIST_NUMBER_DOT_RE = re.compile(r"^[ \t]*\d+\.")
_EMAIL_HEADER_RE = re.compile(
    r"^[ \t]*(?:Gönderen|Kimden|Alıcı|Kime|Bilgi|CC|BCC|Konu|Tarih|İmza|Ek|Ekler)[ \t]*:",
    re.IGNORECASE,
)

_TR_LOWER_TABLE = str.maketrans({"İ": "i", "I": "ı"})

_TR_VOWELS = frozenset("aeıioöuüAEIİOÖUÜ")
_TR_LETTERS = frozenset(
    "abcçdefgğhıijklmnoöprsştuüvyzqwxABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZQWX"
)
_TR_TOKEN_CHARS = frozenset(
    "abcçdefgğhıijklmnoöprsştuüvyzqwxABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZQWX0123456789."
)

# Valid Turkish syllable-final two-consonant codas (Turkish-lowercased).
_VALID_TURKISH_CODAS = frozenset(
    {"rk", "rt", "rp", "rç", "rs", "lk", "lt", "lp", "lç", "nk", "nt", "nç", "st", "şt"}
)

_TR_ALPHA_RE = re.compile(r"^[A-Za-zÇĞİÖŞÜçğıöşü]+$")
_TR_TITLECASE_RE = re.compile(r"^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+$")
_TR_LOWERCASE_RE = re.compile(r"^[a-zçğıöşü]+$")

_CLOSING_CHARS = frozenset("'\"”’»)]")
_SENTENCE_START_CHARS = frozenset(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZÇĞİÖŞÜ\"'“‘«([0123456789"
)
_UPPER_OR_DIGIT_CHARS = frozenset("ABCDEFGHIJKLMNOPQRSTUVWXYZÇĞİÖŞÜ0123456789")

MAX_SPAN_CHARS = 1800


@dataclass(frozen=True)
class TextSegment:
    """A segmented sentence or clause preserving exact source offsets."""

    index: int
    text: str
    start: int
    end: int


def tr_lower(value: str) -> str:
    """Lowercase text using Turkish I -> ı and İ -> i rules."""
    return value.translate(_TR_LOWER_TABLE).lower()


def _is_consonant(ch: str) -> bool:
    return ch in _TR_LETTERS and ch not in _TR_VOWELS


def _collect_structural_dots(text: str) -> set[int]:
    """Return dot indices inside language-agnostic structural spans."""
    protected: set[int] = set()

    for pattern in (
        _URL_PATTERN,
        _EMAIL_PATTERN,
        _IPV4_PATTERN,
        _NUMERIC_DOT_PATTERN,
        _ELLIPSIS_PATTERN,
    ):
        for match in pattern.finditer(text):
            start, end = match.span()
            for idx in range(start, end):
                if text[idx] == ".":
                    protected.add(idx)

    # Line-start numbered list markers like "1. Madde..."
    offset = 0
    for line in text.splitlines(keepends=True):
        m = _LIST_NUMBER_DOT_RE.match(line)
        if m:
            dot_idx = offset + m.end() - 1
            if dot_idx < len(text) and text[dot_idx] == ".":
                protected.add(dot_idx)
        offset += len(line)

    return protected


def _extract_raw_token(text: str, dot_idx: int) -> str:
    """Extract contiguous letters/digits/dots immediately preceding dot_idx."""
    start = dot_idx
    while start > 0 and text[start - 1] in _TR_TOKEN_CHARS:
        start -= 1
    return text[start:dot_idx]


def _is_protected_dot(
    text: str,
    dot_idx: int,
    next_non_ws_idx: int,
    has_closing_before_ws: bool,
    structural_dots: set[int],
) -> bool:
    """Apply general Turkish phonotactic + structural abbreviation/ordinal rules."""
    if dot_idx in structural_dots:
        return True

    raw_token = _extract_raw_token(text, dot_idx)
    if not raw_token:
        return False

    # 3. Multi-dot (T.C, A.Ş, K.V.K.K, Ph.D) or single-letter token (A, M, K, m, s)
    if "." in raw_token:
        return True
    if len(raw_token) == 1 and raw_token in _TR_LETTERS:
        return True

    # 6. General ordinal rule: all digits -> protect unless 4-digit year 1850..2100
    if raw_token.isdigit():
        if len(raw_token) == 4 and 1850 <= int(raw_token) <= 2100:
            return False
        return True

    if not _TR_ALPHA_RE.match(raw_token):
        return False

    n = len(text)
    next_char = text[next_non_ws_idx] if next_non_ws_idx < n else ""
    next_is_upper_or_digit = next_char in _UPPER_OR_DIGIT_CHARS
    next_is_digit = next_char.isdigit()

    # 4a. Vowelless alphabetic token (Dr, Yrd, Sn, vb, vs, Ltd, Şti, Bşk, Tğm, ...)
    if not any(ch in _TR_VOWELS for ch in raw_token):
        return True

    # 4b. Illegal Turkish final consonant cluster in 2-5 letter token
    token_len = len(raw_token)
    if (
        2 <= token_len <= 5
        and _is_consonant(raw_token[-1])
        and _is_consonant(raw_token[-2])
        and tr_lower(raw_token[-2:]) not in _VALID_TURKISH_CODAS
    ):
        return True

    is_title = bool(_TR_TITLECASE_RE.match(raw_token))

    # 4c. Initial consonant cluster in 2-5 letter Titlecase token before upper/digit
    if (
        not has_closing_before_ws
        and 2 <= token_len <= 5
        and is_title
        and _is_consonant(raw_token[0])
        and _is_consonant(raw_token[1])
        and next_is_upper_or_digit
    ):
        return True

    # 5. Short title / label rule (structural)
    if not has_closing_before_ws:
        if is_title and 2 <= token_len <= 3 and next_is_upper_or_digit:
            return True
        if next_is_digit and (
            (is_title and token_len <= 4)
            or (bool(_TR_LOWERCASE_RE.match(raw_token)) and token_len <= 3)
        ):
            return True

    return False


def _collect_split_points(text: str, structural_dots: set[int]) -> list[int]:
    """Find character indices where candidate segments split."""
    splits: set[int] = {0, len(text)}

    # 1. Paragraph breaks (\n\s*\n)
    for match in _PARAGRAPH_BREAK_RE.finditer(text):
        splits.add(match.start())
        splits.add(match.end())

    # 2. Line-start bullets/numbered lists and email headers
    offset = 0
    prev_was_header = False
    for line in text.splitlines(keepends=True):
        line_stripped = line.rstrip("\r\n")
        is_header = bool(_EMAIL_HEADER_RE.match(line_stripped))
        is_list = bool(_LIST_LINE_RE.match(line_stripped))

        if is_header or is_list or prev_was_header:
            splits.add(offset)
        if is_header:
            splits.add(offset + len(line_stripped))

        prev_was_header = is_header
        offset += len(line)

    # 3. Sentence-ending punctuation (. ! ?) with right-context gate
    n = len(text)
    i = 0
    while i < n:
        ch = text[i]
        if ch in (".", "!", "?"):
            j = i + 1
            while j < n and text[j] in _CLOSING_CHARS:
                j += 1
            has_closing = j > i + 1

            # Right-context gate: require whitespace + sentence-start char (or EOF)
            if j < n and text[j].isspace():
                k = j
                while k < n and text[k].isspace():
                    k += 1
                if k < n and text[k] in _SENTENCE_START_CHARS:
                    if ch != "." or not _is_protected_dot(
                        text,
                        dot_idx=i,
                        next_non_ws_idx=k,
                        has_closing_before_ws=has_closing,
                        structural_dots=structural_dots,
                    ):
                        splits.add(j)
                elif k == n:
                    splits.add(j)
            i = j
            continue
        i += 1

    return sorted(splits)


def _trim_span(text: str, start: int, end: int) -> tuple[int, int] | None:
    """Trim leading and trailing whitespace while preserving exact slice indices."""
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    if start >= end:
        return None
    return start, end


def _soft_split_long_span(
    text: str, start: int, end: int, max_chars: int = MAX_SPAN_CHARS
) -> list[tuple[int, int]]:
    """Split a long dotless span on ';', ',', or whitespace to stay <= max_chars."""
    if end - start <= max_chars:
        return [(start, end)]

    chunks: list[tuple[int, int]] = []
    cur = start
    min_advance = max(1, max_chars // 3)

    while cur < end:
        trimmed = _trim_span(text, cur, end)
        if trimmed is None:
            break
        cur, rem_end = trimmed
        if rem_end - cur <= max_chars:
            chunks.append((cur, rem_end))
            break

        window_end = min(rem_end, cur + max_chars)
        split_at = -1

        for delim in (";", ","):
            pos = text.rfind(delim, cur + min_advance, window_end)
            if pos != -1:
                split_at = pos + 1
                break

        if split_at == -1:
            for pos in range(window_end, cur + min_advance - 1, -1):
                if pos < rem_end and text[pos].isspace():
                    split_at = pos
                    break

        if split_at <= cur:
            split_at = window_end

        part = _trim_span(text, cur, split_at)
        if part is not None:
            chunks.append(part)
        cur = split_at

    return chunks


def segment_turkish_text(text: str, max_span_chars: int = MAX_SPAN_CHARS) -> list[TextSegment]:
    """Segment Turkish text into sentences/clauses with exact [start, end] offsets."""
    if not text or not text.strip():
        return []

    structural_dots = _collect_structural_dots(text)
    splits = _collect_split_points(text, structural_dots)

    raw_spans: list[tuple[int, int]] = []
    for a, b in zip(splits, splits[1:]):
        trimmed = _trim_span(text, a, b)
        if trimmed is None:
            continue
        for sub_start, sub_end in _soft_split_long_span(
            text, trimmed[0], trimmed[1], max_chars=max_span_chars
        ):
            raw_spans.append((sub_start, sub_end))

    return [
        TextSegment(index=idx, text=text[s:e], start=s, end=e)
        for idx, (s, e) in enumerate(raw_spans)
    ]
