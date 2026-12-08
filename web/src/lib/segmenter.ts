import type { TextSegment } from '../types/kvkk';

const VOWELS = new Set([
  'a', 'e', 'ı', 'i', 'o', 'ö', 'u', 'ü',
  'A', 'E', 'I', 'İ', 'O', 'Ö', 'U', 'Ü',
]);

const VALID_TURKISH_CODAS = new Set([
  'rk', 'rt', 'rp', 'rç', 'rs',
  'lk', 'lt', 'lp', 'lç',
  'nk', 'nt', 'nç',
  'st', 'şt',
]);

const TURKISH_LETTER_RE = /^[A-Za-zÇĞİÖŞÜçğıöşü]$/;
const TURKISH_ALPHA_RE = /^[A-Za-zÇĞİÖŞÜçğıöşü]+$/;
const TITLECASE_RE = /^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+$/;
const LOWERCASE_RE = /^[a-zçğıöşü]+$/;

const PROTECTED_SPAN_PATTERNS: RegExp[] = [
  // Emails
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  // URLs with protocol or www
  /https?:\/\/[^\s]+/gi,
  /\bwww\.[^\s]+/gi,
  // Domains (e.g. kvkk.gov.tr/a.html)
  /\b[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.(?:com|org|net|edu|gov|tr|io|ai|co)(?:\.[a-z]{2})?(?:\/[^\s]*)?/gi,
  // IPv4 addresses
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  // Multi-dot numeric spans (dates 08.12.2026, times 14.30, decimals/thousands 12.500,50 / 3.14)
  /\b\d+(?:\.\d+)+(?:,\d+)?\b/g,
  // Ellipsis (2 or more dots)
  /\.{2,}/g,
];

const MAX_SEGMENT_CHARS = 1800;
const SOFT_TARGET_CHARS = 1400;

interface Span {
  start: number;
  end: number;
}

function isWhitespace(ch: string): boolean {
  return /\s/.test(ch);
}

function isWordOrDotChar(ch: string): boolean {
  return /[A-Za-zÇĞİÖŞÜçğıöşü0-9.]/.test(ch);
}

function isSentenceStartChar(ch: string): boolean {
  return /^[A-ZÇĞİÖŞÜ0-9"'“‘«(\[]$/.test(ch);
}

function isUpperOrDigit(ch: string): boolean {
  return /^[A-ZÇĞİÖŞÜ0-9]$/.test(ch);
}

function isDigit(ch: string): boolean {
  return /^[0-9]$/.test(ch);
}

function collectProtectedSpans(slice: string, offset: number): Span[] {
  const spans: Span[] = [];
  for (const pattern of PROTECTED_SPAN_PATTERNS) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(slice)) !== null) {
      spans.push({
        start: offset + match.index,
        end: offset + match.index + match[0].length,
      });
    }
  }

  // Rule 1: Line-start numbered list (e.g. "1. ", "2. ", "1987. Yıl...")
  const listMatch = /^\d+\./.exec(slice);
  if (listMatch) {
    spans.push({
      start: offset,
      end: offset + listMatch[0].length,
    });
  }

  return spans;
}

function isIndexInSpans(index: number, spans: Span[]): boolean {
  for (const span of spans) {
    if (index >= span.start && index < span.end) {
      return true;
    }
  }
  return false;
}

function getNextContentChar(text: string, nextTokenStart: number, lineEnd: number): string {
  let idx = nextTokenStart;
  while (idx < lineEnd && /["'“‘«(\[]/.test(text[idx])) {
    idx++;
  }
  return idx < lineEnd ? text[idx] : text[nextTokenStart];
}

function isFollowedByYear(text: string, nextTokenStart: number, lineEnd: number): boolean {
  let idx = nextTokenStart;
  while (idx < lineEnd && /["'“‘«(\[]/.test(text[idx])) {
    idx++;
  }
  let end = idx;
  while (end < lineEnd && isDigit(text[end])) {
    end++;
  }
  if (end - idx !== 4) {
    return false;
  }
  // Ensure it's a standalone 4-digit year, not part of a dotted/comma number
  if (end < lineEnd && (text[end] === '.' || text[end] === ',')) {
    return false;
  }
  const year = Number(text.slice(idx, end));
  return year >= 1850 && year <= 2100;
}

function isProtectedDot(
  text: string,
  dotIndex: number,
  lineStart: number,
  lineEnd: number,
  nextTokenStart: number,
  protectedSpans: Span[],
): boolean {
  // Rule 1: Structural dotted spans
  if (isIndexInSpans(dotIndex, protectedSpans)) {
    return true;
  }

  // Extract rawToken immediately preceding the dot
  let tokenStart = dotIndex;
  while (tokenStart > lineStart && isWordOrDotChar(text[tokenStart - 1])) {
    tokenStart--;
  }
  const rawToken = text.slice(tokenStart, dotIndex);
  if (!rawToken) {
    return true;
  }

  // Rule 3: Multi-dot token (T.C, A.Ş, M.Ö, M.S, K.V.K.K, Ph.D) or single-letter token
  if (rawToken.includes('.')) {
    return true;
  }
  if (rawToken.length === 1 && TURKISH_LETTER_RE.test(rawToken)) {
    return true;
  }

  // Rule 6: General ordinal rule (protect digits except 4-digit years 1850..2100)
  if (/^\d+$/.test(rawToken)) {
    if (rawToken.length === 4) {
      const year = Number(rawToken);
      if (year >= 1850 && year <= 2100) {
        return false;
      }
    }
    return true;
  }

  const nextChar = getNextContentChar(text, nextTokenStart, lineEnd);

  // Rule 4: Turkish phonotactic rules
  if (TURKISH_ALPHA_RE.test(rawToken)) {
    // 4a: Vowelless alphabetic token (Dr, Yrd, Sn, vb, vs, Ltd, Şti, Cd, Sk, Blv, Bşk, Stj...)
    let hasVowel = false;
    for (const ch of rawToken) {
      if (VOWELS.has(ch)) {
        hasVowel = true;
        break;
      }
    }
    if (!hasVowel) {
      return true;
    }

    // 4b: Illegal Turkish final consonant cluster (2-5 letter token ending in 2+ consonants not in valid codas)
    if (rawToken.length >= 2 && rawToken.length <= 5) {
      const c1 = rawToken[rawToken.length - 2];
      const c2 = rawToken[rawToken.length - 1];
      if (!VOWELS.has(c1) && !VOWELS.has(c2)) {
        const coda = (c1 + c2).toLocaleLowerCase('tr-TR');
        if (!VALID_TURKISH_CODAS.has(coda)) {
          return true;
        }
      }

      // 4c: Initial consonant cluster in Titlecase token followed by uppercase Turkish letter or digit
      if (
        TITLECASE_RE.test(rawToken) &&
        !VOWELS.has(rawToken[0]) &&
        !VOWELS.has(rawToken[1]) &&
        isUpperOrDigit(nextChar)
      ) {
        return true;
      }
    }

    // Rule 5: Structural short title / label rule
    if (TITLECASE_RE.test(rawToken)) {
      if (rawToken.length >= 2 && rawToken.length <= 3 && isUpperOrDigit(nextChar)) {
        return true;
      }
      if (rawToken.length === 4 && isDigit(nextChar) && !isFollowedByYear(text, nextTokenStart, lineEnd)) {
        return true;
      }
    } else if (LOWERCASE_RE.test(rawToken) && rawToken.length <= 3 && isDigit(nextChar)) {
      return true;
    }
  }

  return false;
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

function softSplitSpan(text: string, start: number, end: number): Span[] {
  if (end - start <= MAX_SEGMENT_CHARS) {
    const trimmed = trimSpan(text, start, end);
    return trimmed ? [trimmed] : [];
  }

  const result: Span[] = [];
  let cursor = start;

  while (end - cursor > MAX_SEGMENT_CHARS) {
    const windowEnd = Math.min(end, cursor + SOFT_TARGET_CHARS);
    const minBreak = cursor + Math.floor(SOFT_TARGET_CHARS * 0.5);

    let splitAt = -1;
    for (const delimiter of [';', ',']) {
      const idx = text.lastIndexOf(delimiter, windowEnd);
      if (idx >= minBreak) {
        splitAt = idx + 1;
        break;
      }
    }

    if (splitAt === -1) {
      for (let i = windowEnd; i >= minBreak; i--) {
        if (isWhitespace(text[i])) {
          splitAt = i;
          break;
        }
      }
    }

    if (splitAt === -1) {
      splitAt = windowEnd;
    }

    const trimmed = trimSpan(text, cursor, splitAt);
    if (trimmed) {
      result.push(trimmed);
    }
    cursor = splitAt;
    while (cursor < end && isWhitespace(text[cursor])) {
      cursor++;
    }
  }

  const tail = trimSpan(text, cursor, end);
  if (tail) {
    result.push(tail);
  }

  return result;
}

function splitLineIntoSpans(text: string, lineStart: number, lineEnd: number): Span[] {
  const lineSlice = text.slice(lineStart, lineEnd);
  const protectedSpans = collectProtectedSpans(lineSlice, lineStart);
  const rawSpans: Span[] = [];

  let segStart = lineStart;
  let i = lineStart;

  while (i < lineEnd) {
    const ch = text[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      // Skip optional closing quotes or parentheses right after terminal punctuation
      let afterPunct = i + 1;
      while (afterPunct < lineEnd && /["'”’»)\]]/.test(text[afterPunct])) {
        afterPunct++;
      }

      // Rule 2: Right-context gate (must be followed by whitespace + sentence-start char)
      if (afterPunct < lineEnd && isWhitespace(text[afterPunct])) {
        let nextTokenStart = afterPunct;
        while (nextTokenStart < lineEnd && isWhitespace(text[nextTokenStart])) {
          nextTokenStart++;
        }

        if (nextTokenStart < lineEnd && isSentenceStartChar(text[nextTokenStart])) {
          if (
            ch === '.' &&
            isProtectedDot(text, i, lineStart, lineEnd, nextTokenStart, protectedSpans)
          ) {
            i++;
            continue;
          }

          const trimmed = trimSpan(text, segStart, afterPunct);
          if (trimmed) {
            rawSpans.push(trimmed);
          }
          segStart = nextTokenStart;
          i = nextTokenStart;
          continue;
        }
      }
    }
    i++;
  }

  const tail = trimSpan(text, segStart, lineEnd);
  if (tail) {
    rawSpans.push(tail);
  }

  const finalSpans: Span[] = [];
  for (const span of rawSpans) {
    finalSpans.push(...softSplitSpan(text, span.start, span.end));
  }
  return finalSpans;
}

/**
 * Segment Turkish text into sentences/clauses using general Turkish phonotactic
 * and structural boundary rules without a hardcoded abbreviation dictionary.
 * Preserves exact UTF-16 character offsets so `text.slice(seg.start, seg.end) === seg.text`.
 */
export function segmentTurkishText(text: string): TextSegment[] {
  if (!text || !text.trim()) {
    return [];
  }

  const spans: Span[] = [];
  let lineStart = 0;

  for (let i = 0; i <= text.length; i++) {
    if (i === text.length || text[i] === '\n') {
      const trimmedLine = trimSpan(text, lineStart, i);
      if (trimmedLine) {
        spans.push(...splitLineIntoSpans(text, trimmedLine.start, trimmedLine.end));
      }
      lineStart = i + 1;
    }
  }

  return spans.map((span, index) => ({
    index,
    text: text.slice(span.start, span.end),
    start: span.start,
    end: span.end,
  }));
}
