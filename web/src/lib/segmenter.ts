import type { TextSegment } from '../types/kvkk';

const URL_PATTERN =
  /(?:https?:\/\/|www\.)[^\s<>"'()]+(?<![.,;:!?])|\b[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:com|net|org|edu|gov|bel|pol|mil|k12|av|dr|gen|biz|info|io|ai|co|tr|app|dev|xyz|de|uk|fr|nl|me)(?:\.tr)?(?:\/[^\s<>"'()]+(?<![.,;:!?]))?/gi;

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IPV4_PATTERN = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
const NUMERIC_DOT_PATTERN = /\d+(?:\.\d+)+/g;
const ELLIPSIS_PATTERN = /\.{2,}/g;

const STRUCTURAL_PATTERNS: readonly RegExp[] = [
  URL_PATTERN,
  EMAIL_PATTERN,
  IPV4_PATTERN,
  NUMERIC_DOT_PATTERN,
  ELLIPSIS_PATTERN,
];

const PARAGRAPH_BREAK_RE = /\r?\n[ \t]*\r?\n+/g;
const LIST_LINE_RE = /^[ \t]*(?:[-•*]|\d+[.)])[ \t]+\S/;
const LIST_NUMBER_DOT_RE = /^[ \t]*\d+\./;
const EMAIL_HEADER_RE =
  /^[ \t]*(?:gönderen|k[iı]mden|al[iı]c[iı]|k[iı]me|b[iı]lg[iı]|cc|bcc|konu|tar[iı]h|[iı]mza|ek|ekler)[ \t]*:/;

const TR_VOWELS = new Set('aeıioöuüAEIİOÖUÜ');
const TR_LETTERS = new Set(
  'abcçdefgğhıijklmnoöprsştuüvyzqwxABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZQWX',
);
const TR_TOKEN_CHARS = new Set(
  'abcçdefgğhıijklmnoöprsştuüvyzqwxABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZQWX0123456789.',
);
const VALID_TURKISH_CODAS = new Set([
  'rk', 'rt', 'rp', 'rç', 'rs',
  'lk', 'lt', 'lp', 'lç',
  'nk', 'nt', 'nç',
  'st', 'şt',
]);

const TR_ALPHA_RE = /^[A-Za-zÇĞİÖŞÜçğıöşü]+$/;
const TR_TITLECASE_RE = /^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+$/;
const TR_LOWERCASE_RE = /^[a-zçğıöşü]+$/;

const CLOSING_CHARS = new Set(["'", '"', '”', '’', '»', ')', ']']);
const SENTENCE_START_CHARS = new Set(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZÇĞİÖŞÜ"\'“‘«([0123456789',
);
const UPPER_OR_DIGIT_CHARS = new Set(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZÇĞİÖŞÜ0123456789',
);

export const MAX_SPAN_CHARS = 1800;

interface Span {
  start: number;
  end: number;
}

interface LineSpan {
  start: number;
  contentEnd: number;
  end: number;
}

/** Lowercase text using Turkish I -> ı and İ -> i rules. */
export function trLower(value: string): string {
  return value.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
}

function isWhitespace(ch: string): boolean {
  return /\s/.test(ch);
}

function isAsciiDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isConsonant(ch: string): boolean {
  return TR_LETTERS.has(ch) && !TR_VOWELS.has(ch);
}

function splitLinesWithOffsets(text: string): LineSpan[] {
  const lines: LineSpan[] = [];
  let offset = 0;

  while (offset < text.length) {
    let contentEnd = offset;
    while (
      contentEnd < text.length &&
      text[contentEnd] !== '\n' &&
      text[contentEnd] !== '\r'
    ) {
      contentEnd++;
    }

    let end = contentEnd;
    if (end < text.length) {
      end += text[end] === '\r' && text[end + 1] === '\n' ? 2 : 1;
    }

    lines.push({ start: offset, contentEnd, end });
    offset = end;
  }

  return lines;
}

function collectStructuralDots(text: string, lines: LineSpan[]): Set<number> {
  const protectedDots = new Set<number>();

  for (const pattern of STRUCTURAL_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
      const spanEnd = match.index + match[0].length;
      for (let idx = match.index; idx < spanEnd; idx++) {
        if (text[idx] === '.') {
          protectedDots.add(idx);
        }
      }
    }
  }

  // Line-start numbered list markers like "1. Madde..."
  for (const line of lines) {
    const lineContent = text.slice(line.start, line.contentEnd);
    const match = LIST_NUMBER_DOT_RE.exec(lineContent);
    if (match) {
      const dotIdx = line.start + match[0].length - 1;
      if (dotIdx < text.length && text[dotIdx] === '.') {
        protectedDots.add(dotIdx);
      }
    }
  }

  return protectedDots;
}

function extractRawToken(text: string, dotIdx: number): string {
  let start = dotIdx;
  while (start > 0 && TR_TOKEN_CHARS.has(text[start - 1])) {
    start--;
  }
  return text.slice(start, dotIdx);
}

function isProtectedDot(
  text: string,
  dotIdx: number,
  nextNonWsIdx: number,
  hasClosingBeforeWs: boolean,
  structuralDots: Set<number>,
): boolean {
  if (structuralDots.has(dotIdx)) {
    return true;
  }

  const rawToken = extractRawToken(text, dotIdx);
  if (!rawToken) {
    return false;
  }

  // 3. Multi-dot (T.C, A.Ş, K.V.K.K, Ph.D) or single-letter token (A, M, K, m, s)
  if (rawToken.includes('.')) {
    return true;
  }
  if (rawToken.length === 1 && TR_LETTERS.has(rawToken)) {
    return true;
  }

  // 6. General ordinal rule: all digits -> protect unless 4-digit year 1850..2100
  if (/^\d+$/.test(rawToken)) {
    if (rawToken.length === 4) {
      const year = Number(rawToken);
      if (year >= 1850 && year <= 2100) {
        return false;
      }
    }
    return true;
  }

  if (!TR_ALPHA_RE.test(rawToken)) {
    return false;
  }

  const nextChar = nextNonWsIdx < text.length ? text[nextNonWsIdx] : '';
  const nextIsUpperOrDigit = UPPER_OR_DIGIT_CHARS.has(nextChar);
  const nextIsDigit = isAsciiDigit(nextChar);

  // 4a. Vowelless alphabetic token (Dr, Yrd, Sn, vb, vs, Ltd, Şti, Bşk, Tğm, ...)
  let hasVowel = false;
  for (const ch of rawToken) {
    if (TR_VOWELS.has(ch)) {
      hasVowel = true;
      break;
    }
  }
  if (!hasVowel) {
    return true;
  }

  // 4b. Illegal Turkish final consonant cluster in 2-5 letter token
  const tokenLen = rawToken.length;
  if (
    tokenLen >= 2 &&
    tokenLen <= 5 &&
    isConsonant(rawToken[tokenLen - 1]) &&
    isConsonant(rawToken[tokenLen - 2]) &&
    !VALID_TURKISH_CODAS.has(trLower(rawToken.slice(-2)))
  ) {
    return true;
  }

  const isTitle = TR_TITLECASE_RE.test(rawToken);

  // 4c. Initial consonant cluster in 2-5 letter Titlecase token before upper/digit
  if (
    !hasClosingBeforeWs &&
    tokenLen >= 2 &&
    tokenLen <= 5 &&
    isTitle &&
    isConsonant(rawToken[0]) &&
    isConsonant(rawToken[1]) &&
    nextIsUpperOrDigit
  ) {
    return true;
  }

  // 5. Short title / label rule (structural)
  if (!hasClosingBeforeWs) {
    if (isTitle && tokenLen >= 2 && tokenLen <= 3 && nextIsUpperOrDigit) {
      return true;
    }
    if (
      nextIsDigit &&
      ((isTitle && tokenLen <= 4) ||
        (TR_LOWERCASE_RE.test(rawToken) && tokenLen <= 3))
    ) {
      return true;
    }
  }

  return false;
}

function collectSplitPoints(
  text: string,
  lines: LineSpan[],
  structuralDots: Set<number>,
): number[] {
  const splits = new Set<number>([0, text.length]);

  // 1. Paragraph breaks (\r?\n[ \t]*\r?\n+)
  PARAGRAPH_BREAK_RE.lastIndex = 0;
  let paragraphMatch: RegExpExecArray | null;
  while ((paragraphMatch = PARAGRAPH_BREAK_RE.exec(text)) !== null) {
    splits.add(paragraphMatch.index);
    splits.add(paragraphMatch.index + paragraphMatch[0].length);
  }

  // 2. Line-start bullets/numbered lists and email headers
  let prevWasHeader = false;
  for (const line of lines) {
    const lineStripped = text.slice(line.start, line.contentEnd);
    const isHeader = EMAIL_HEADER_RE.test(trLower(lineStripped));
    const isList = LIST_LINE_RE.test(lineStripped);

    if (isHeader || isList || prevWasHeader) {
      splits.add(line.start);
    }
    if (isHeader) {
      splits.add(line.contentEnd);
    }

    prevWasHeader = isHeader;
  }

  // 3. Sentence-ending punctuation (. ! ?) with right-context gate
  const n = text.length;
  let i = 0;
  while (i < n) {
    const ch = text[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      let j = i + 1;
      while (j < n && CLOSING_CHARS.has(text[j])) {
        j++;
      }
      const hasClosing = j > i + 1;

      if (j < n && isWhitespace(text[j])) {
        let k = j;
        while (k < n && isWhitespace(text[k])) {
          k++;
        }
        if (k < n && SENTENCE_START_CHARS.has(text[k])) {
          if (
            ch !== '.' ||
            !isProtectedDot(text, i, k, hasClosing, structuralDots)
          ) {
            splits.add(j);
          }
        } else if (k === n) {
          splits.add(j);
        }
      }
      i = j;
      continue;
    }
    i++;
  }

  return Array.from(splits).sort((a, b) => a - b);
}

function trimSpan(text: string, start: number, end: number): Span | null {
  let s = start;
  let e = end;
  while (s < e && isWhitespace(text[s])) {
    s++;
  }
  while (e > s && isWhitespace(text[e - 1])) {
    e--;
  }
  return s < e ? { start: s, end: e } : null;
}

function softSplitLongSpan(
  text: string,
  start: number,
  end: number,
  maxChars: number = MAX_SPAN_CHARS,
): Span[] {
  if (end - start <= maxChars) {
    return [{ start, end }];
  }

  const chunks: Span[] = [];
  let cur = start;
  const minAdvance = Math.max(1, Math.floor(maxChars / 3));

  while (cur < end) {
    const trimmed = trimSpan(text, cur, end);
    if (!trimmed) {
      break;
    }
    cur = trimmed.start;
    const remEnd = trimmed.end;

    if (remEnd - cur <= maxChars) {
      chunks.push({ start: cur, end: remEnd });
      break;
    }

    const windowEnd = Math.min(remEnd, cur + maxChars);
    let splitAt = -1;

    for (const delim of [';', ',']) {
      const pos = text.lastIndexOf(delim, windowEnd - 1);
      if (pos >= cur + minAdvance) {
        splitAt = pos + 1;
        break;
      }
    }

    if (splitAt === -1) {
      for (let pos = windowEnd; pos >= cur + minAdvance; pos--) {
        if (pos < remEnd && isWhitespace(text[pos])) {
          splitAt = pos;
          break;
        }
      }
    }

    if (splitAt <= cur) {
      splitAt = windowEnd;
    }

    if (
      splitAt > cur + 1 &&
      splitAt < remEnd &&
      text.charCodeAt(splitAt - 1) >= 0xd800 &&
      text.charCodeAt(splitAt - 1) <= 0xdbff &&
      text.charCodeAt(splitAt) >= 0xdc00 &&
      text.charCodeAt(splitAt) <= 0xdfff
    ) {
      splitAt--;
    }

    const part = trimSpan(text, cur, splitAt);
    if (part) {
      chunks.push(part);
    }
    cur = splitAt;
  }

  return chunks;
}

/**
 * Segment Turkish text into sentences/clauses using general Turkish phonotactic
 * and structural boundary rules without a hardcoded abbreviation dictionary.
 * Preserves exact UTF-16 character offsets so `text.slice(seg.start, seg.end) === seg.text`.
 */
export function segmentTurkishText(
  text: string,
  maxSpanChars: number = MAX_SPAN_CHARS,
): TextSegment[] {
  if (!Number.isFinite(maxSpanChars) || maxSpanChars <= 0) {
    throw new RangeError('maxSpanChars must be a positive number');
  }
  if (!text || !text.trim()) {
    return [];
  }

  const lines = splitLinesWithOffsets(text);
  const structuralDots = collectStructuralDots(text, lines);
  const splits = collectSplitPoints(text, lines, structuralDots);

  const rawSpans: Span[] = [];
  for (let idx = 0; idx < splits.length - 1; idx++) {
    const trimmed = trimSpan(text, splits[idx], splits[idx + 1]);
    if (!trimmed) {
      continue;
    }
    rawSpans.push(...softSplitLongSpan(text, trimmed.start, trimmed.end, maxSpanChars));
  }

  return rawSpans.map((span, index) => ({
    index,
    text: text.slice(span.start, span.end),
    start: span.start,
    end: span.end,
  }));
}
