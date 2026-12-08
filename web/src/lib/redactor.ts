import type { AnalyzeDocumentResponse, DocumentSegmentResult, RedactionMode, RedactionResult } from '../types/kvkk';

const SPECIAL_CATEGORY_LABELS: Record<string, string> = {
  biyometrik: 'BİYOMETRİK',
  ceza_mahkumiyeti: 'CEZA MAHKÛMİYETİ',
  cinsel_hayat: 'CİNSEL HAYAT',
  dernek_vakif_sendika: 'DERNEK/VAKIF/SENDİKA',
  din_felsefi_inanc: 'DİN/FELSEFİ İNANÇ',
  genetik: 'GENETİK',
  irk_etnik: 'IRK/ETNİK KÖKEN',
  kilik_kiyafet: 'KILIK/KIYAFET',
  saglik: 'SAĞLIK',
  siyasi_dusunce: 'SİYASİ DÜŞÜNCE',
};

interface PiiRule {
  category: string;
  replacement: string;
  pattern: RegExp;
}

const SMART_PII_RULES: PiiRule[] = [
  {
    category: 'finans',
    replacement: '[IBAN GİZLENDİ]',
    pattern: /\bTR\d{2}(?:[\s-]?\d{4}){5}[\s-]?\d{2}\b/gi,
  },
  {
    category: 'iletisim',
    replacement: '[E-POSTA GİZLENDİ]',
    pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  },
  {
    category: 'islem_guvenligi',
    replacement: '[IP GİZLENDİ]',
    pattern: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|1?\d\d?)\b/g,
  },
  {
    category: 'finans',
    replacement: '[KART NO GİZLENDİ]',
    pattern: /\b(?:\d{4}[\s-]?){3}\d{4}\b/g,
  },
  {
    category: 'kimlik',
    replacement: '[TCKN GİZLENDİ]',
    pattern: /(?<![\d.])[1-9]\d{10}(?![\d.])/g,
  },
  {
    category: 'iletisim',
    replacement: '[TELEFON GİZLENDİ]',
    pattern:
      /(?<!\d)(?:(?:\+?90[\s-]?)?0[2-58]\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|\+?90[\s-]?[2-58]\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}|5\d{2}[\s-]\d{3}[\s-]\d{2}[\s-]\d{2})(?!\d)/g,
  },
  {
    category: 'arac',
    replacement: '[PLAKA GİZLENDİ]',
    pattern: /\b(?:0[1-9]|[1-7]\d|8[01])[\s-]?[A-ZÇĞİÖŞÜ]{1,3}[\s-]?\d{2,4}\b/g,
  },
];

interface MatchSpan {
  start: number;
  end: number;
  replacement: string;
  category: string;
}

function overlapsExisting(start: number, end: number, existing: MatchSpan[]): boolean {
  return existing.some((m) => start < m.end && end > m.start);
}

function redactSmartSegment(
  segmentText: string,
  segment: DocumentSegmentResult,
  maskedByCategory: Record<string, number>,
): { text: string; count: number } {
  const matches: MatchSpan[] = [];

  for (const rule of SMART_PII_RULES) {
    rule.pattern.lastIndex = 0;
    let found: RegExpExecArray | null;
    while ((found = rule.pattern.exec(segmentText)) !== null) {
      const start = found.index;
      const end = start + found[0].length;
      if (!overlapsExisting(start, end, matches)) {
        matches.push({
          start,
          end,
          replacement: rule.replacement,
          category: rule.category,
        });
      }
    }
  }

  if (matches.length > 0) {
    matches.sort((a, b) => a.start - b.start);
    let out = '';
    let cursor = 0;
    for (const m of matches) {
      out += segmentText.slice(cursor, m.start) + m.replacement;
      cursor = m.end;
      maskedByCategory[m.category] = (maskedByCategory[m.category] ?? 0) + 1;
    }
    out += segmentText.slice(cursor);
    return { text: out, count: matches.length };
  }

  const specialKeys = getSpecialCategoryKeys(segment);
  if (specialKeys.length > 0) {
    const tags = specialKeys.map((key) => SPECIAL_CATEGORY_LABELS[key] ?? key.toUpperCase());
    for (const key of specialKeys) {
      maskedByCategory[key] = (maskedByCategory[key] ?? 0) + 1;
    }
    return { text: `[KVKK:${tags.join(', ')}]`, count: 1 };
  }

  return { text: segmentText, count: 0 };
}

function getSpecialCategoryKeys(segment: DocumentSegmentResult): string[] {
  const fromScores = segment.scores
    .filter((s) => s.detected && s.tier === 'ozel_nitelikli')
    .map((s) => s.key);
  if (fromScores.length > 0) {
    return fromScores;
  }
  return segment.detected.filter((key) => key in SPECIAL_CATEGORY_LABELS);
}

function getCategoryDisplayNames(segment: DocumentSegmentResult): string[] {
  const labelByKey = new Map<string, string>();
  for (const score of segment.scores) {
    labelByKey.set(score.key, score.label_tr);
  }
  const keys = segment.detected.length > 0
    ? segment.detected
    : segment.scores.filter((s) => s.detected).map((s) => s.key);

  return keys.map((key) => labelByKey.get(key) ?? key);
}

/**
 * Redact detected KVKK categories from originalText using either:
 * - 'smart': masks structured Turkish PII regexes inside flagged segments and tags unmatched Madde 6 segments
 * - 'sentence': replaces each flagged segment with `[GİZLENDİ — <kategori1, kategori2>]`
 */
export function redactDocument(
  analysis: AnalyzeDocumentResponse,
  originalText: string,
  mode: RedactionMode,
): RedactionResult {
  if (!originalText || analysis.segments.length === 0) {
    return {
      redactedText: originalText,
      redactionCount: 0,
      maskedByCategory: {},
    };
  }

  const sortedSegments = [...analysis.segments].sort((a, b) => a.start - b.start);
  const maskedByCategory: Record<string, number> = {};
  let redactionCount = 0;
  let redactedText = '';
  let cursor = 0;

  for (const seg of sortedSegments) {
    if (seg.start < cursor || seg.end > originalText.length) {
      continue;
    }

    redactedText += originalText.slice(cursor, seg.start);
    const segmentText = originalText.slice(seg.start, seg.end);
    const isFlagged = seg.has_kvkk || seg.detected.length > 0;

    if (!isFlagged) {
      redactedText += segmentText;
    } else if (mode === 'sentence') {
      const names = getCategoryDisplayNames(seg);
      const keys = seg.detected.length > 0
        ? seg.detected
        : seg.scores.filter((s) => s.detected).map((s) => s.key);
      for (const key of keys) {
        maskedByCategory[key] = (maskedByCategory[key] ?? 0) + 1;
      }
      redactedText += `[GİZLENDİ — ${names.join(', ')}]`;
      redactionCount += 1;
    } else {
      const smartResult = redactSmartSegment(segmentText, seg, maskedByCategory);
      redactedText += smartResult.text;
      redactionCount += smartResult.count;
    }

    cursor = seg.end;
  }

  redactedText += originalText.slice(cursor);

  return {
    redactedText,
    redactionCount,
    maskedByCategory,
  };
}
