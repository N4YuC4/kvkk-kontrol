import { describe, expect, it } from 'vitest';
import { redactDocument } from '../redactor';
import type { AnalyzeDocumentResponse, CategoryScore, DocumentSegmentResult } from '../../types/kvkk';

function makeScore(
  key: string,
  label_tr: string,
  tier: 'genel' | 'ozel_nitelikli',
  detected = true,
  probability = 0.92,
): CategoryScore {
  return {
    id: 0,
    key,
    label_tr,
    tier,
    probability,
    threshold: 0.5,
    detected,
  };
}

function makeSegment(
  index: number,
  text: string,
  fullText: string,
  detected: string[],
  scores: CategoryScore[] = [],
): DocumentSegmentResult {
  const start = fullText.indexOf(text);
  const end = start + text.length;
  const has_special_category = scores.some((s) => s.detected && s.tier === 'ozel_nitelikli');
  return {
    index,
    text,
    start,
    end,
    has_kvkk: detected.length > 0,
    has_special_category,
    risk_level: has_special_category ? 'critical' : detected.length >= 3 ? 'high' : detected.length > 0 ? 'medium' : 'clean',
    detected,
    scores,
  };
}

function makeAnalysis(segments: DocumentSegmentResult[]): AnalyzeDocumentResponse {
  return {
    summary: {
      segment_count: segments.length,
      flagged_segment_count: segments.filter((s) => s.has_kvkk).length,
      special_segment_count: segments.filter((s) => s.has_special_category).length,
      has_kvkk: segments.some((s) => s.has_kvkk),
      has_special_category: segments.some((s) => s.has_special_category),
      risk_level: segments.some((s) => s.has_special_category) ? 'critical' : 'high',
      risk_score: 75,
      detected_categories: [],
      profile: 'optimized',
      latency_ms: 12,
    },
    segments,
  };
}

describe('redactDocument', () => {
  it('smart mode masks TCKN, IBAN, phone, email, IPv4, plate, and card numbers inside flagged segments only', () => {
    const seg1 =
      'TCKN 24819375610, tel 0532 418 72 95, mail ali.veli@ornek.com.tr ve IBAN TR33 0006 1005 1978 6457 8413 26 bildirildi.';
    const seg2 = 'IP 192.168.1.45 üzerinden 34 ABC 1234 plakalı araç ve 4543 1234 5678 9012 kartı doğrulandı.';
    const seg3 = 'Kurumsal aydınlatma metni gereği 6698 sayılı kanun uygulanır.';
    const fullText = `${seg1}\n${seg2}\n${seg3}`;

    const analysis = makeAnalysis([
      makeSegment(0, seg1, fullText, ['kimlik', 'iletisim', 'finans']),
      makeSegment(1, seg2, fullText, ['islem_guvenligi', 'arac', 'finans']),
      makeSegment(2, seg3, fullText, []),
    ]);

    const result = redactDocument(analysis, fullText, 'smart');

    expect(result.redactedText).not.toContain('24819375610');
    expect(result.redactedText).not.toContain('0532 418 72 95');
    expect(result.redactedText).not.toContain('ali.veli@ornek.com.tr');
    expect(result.redactedText).not.toContain('TR33 0006 1005 1978 6457 8413 26');
    expect(result.redactedText).not.toContain('192.168.1.45');
    expect(result.redactedText).not.toContain('34 ABC 1234');
    expect(result.redactedText).not.toContain('4543 1234 5678 9012');
    expect(result.redactedText).toContain(seg3);
    expect(result.redactionCount).toBe(7);
    expect(result.maskedByCategory.kimlik).toBe(1);
    expect(result.maskedByCategory.iletisim).toBe(2);
    expect(result.maskedByCategory.finans).toBe(2);
    expect(result.maskedByCategory.islem_guvenligi).toBe(1);
    expect(result.maskedByCategory.arac).toBe(1);
  });

  it('smart mode tags Madde 6 segments when no structured regex PII matched inside them', () => {
    const seg1 = 'Hastaya Tip 2 Diyabet tanısı konulmuş ve düzenli insülin tedavisi başlanmıştır.';
    const seg2 = 'Genel bilgilendirme metnidir.';
    const fullText = `${seg1}\n${seg2}`;

    const analysis = makeAnalysis([
      makeSegment(0, seg1, fullText, ['saglik'], [makeScore('saglik', 'Sağlık Bilgisi', 'ozel_nitelikli')]),
      makeSegment(1, seg2, fullText, []),
    ]);

    const result = redactDocument(analysis, fullText, 'smart');
    expect(result.redactedText).toContain('[KVKK:SAĞLIK]');
    expect(result.redactedText).not.toContain('Tip 2 Diyabet');
    expect(result.redactedText).toContain(seg2);
    expect(result.redactionCount).toBe(1);
    expect(result.maskedByCategory.saglik).toBe(1);
  });

  it('sentence mode replaces entire flagged segments with category labels and leaves clean segments untouched', () => {
    const seg1 = 'Ahmet Yılmaz 24819375610 TCKN ile başvurdu.';
    const seg2 = 'Kurum içi standart bilgi notudur.';
    const fullText = `${seg1}\n\n${seg2}`;

    const analysis = makeAnalysis([
      makeSegment(
        0,
        seg1,
        fullText,
        ['kimlik', 'musteri_islem'],
        [
          makeScore('kimlik', 'Kimlik Bilgisi', 'genel'),
          makeScore('musteri_islem', 'Müşteri İşlem Bilgisi', 'genel'),
        ],
      ),
      makeSegment(1, seg2, fullText, []),
    ]);

    const result = redactDocument(analysis, fullText, 'sentence');
    expect(result.redactedText).toBe(
      '[GİZLENDİ — Kimlik Bilgisi, Müşteri İşlem Bilgisi]\n\nKurum içi standart bilgi notudur.',
    );
    expect(result.redactionCount).toBe(1);
    expect(result.maskedByCategory.kimlik).toBe(1);
    expect(result.maskedByCategory.musteri_islem).toBe(1);
  });

  it('handles empty text and clean analysis with zero redactions', () => {
    const text = 'Tamamen temiz kurumsal metin.';
    const analysis = makeAnalysis([makeSegment(0, text, text, [])]);
    const result = redactDocument(analysis, text, 'smart');
    expect(result).toEqual({
      redactedText: text,
      redactionCount: 0,
      maskedByCategory: {},
    });
  });
});
