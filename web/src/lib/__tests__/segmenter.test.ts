import { describe, expect, it } from 'vitest';
import { segmentTurkishText } from '../segmenter';
import { PRESET_DOCUMENTS } from '../../data/presets';

function assertExactSlices(source: string, segments: ReturnType<typeof segmentTurkishText>) {
  segments.forEach((seg, idx) => {
    expect(seg.index).toBe(idx);
    expect(source.slice(seg.start, seg.end)).toBe(seg.text);
    expect(seg.text.length).toBeGreaterThan(0);
    if (idx > 0) {
      expect(seg.start).toBeGreaterThanOrEqual(segments[idx - 1].end);
    }
  });
}

describe('segmentTurkishText', () => {
  it('returns empty array for empty or whitespace-only text', () => {
    expect(segmentTurkishText('')).toEqual([]);
    expect(segmentTurkishText('   \n\t\n  ')).toEqual([]);
  });

  it('splits standard Turkish sentences and preserves exact slices', () => {
    const text = 'İlk cümle burada biter. İkinci cümle başlar! Üçüncü cümle soru mu? Evet öyle.';
    const segments = segmentTurkishText(text);
    expect(segments.map((s) => s.text)).toEqual([
      'İlk cümle burada biter.',
      'İkinci cümle başlar!',
      'Üçüncü cümle soru mu?',
      'Evet öyle.',
    ]);
    assertExactSlices(text, segments);
  });

  it('does not split on Turkish titles, legal, or address abbreviations', () => {
    const text =
      'T.C. İstanbul Üniversitesi Prof. Dr. Ahmet Kaya ile Av. Arb. Sn. Ayşe Demir, Barbaros Mah. Atatürk Cad. No. 12 Kat. 3 Apt. 5 adresindeki Kuzey Ltd. Şti. ofisinde buluştu.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    expect(segments[0].text).toBe(text);
    assertExactSlices(text, segments);
  });

  it('protects abbreviations like Doç., Yrd., Uzm., Op., Dt., Ecz., M.Ö., vb., vs., vd., yy., A.Ş., bkz., örn., krş., s., sf., st.', () => {
    const text =
      'Doç. Dr. Ali, Yrd. Doç. Veli, Uzm. Op. Dt. Ecz. Can ile M.Ö. 5. yy. ve M.S. 2. yy. kayıtlarını (bkz. s. 12, sf. 14, st. 3, örn. 50 krş. vb. vs. vd.) A.Ş. arşivine ekledi.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    assertExactSlices(text, segments);
  });

  it('protects address and measurement abbreviations Cd., Sok., Sk., Blv., Tel., Md., m.', () => {
    const text =
      'Gül Sok. No. 4, Papatya Sk. ve Çınar Cd. üzerindeki Blv. kenarında 120 m. alan için Tel. Md. onay verdi.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    assertExactSlices(text, segments);
  });

  it('protects unseen abbreviations via general Turkish phonotactic and structural rules', () => {
    const text =
      'Müh. Kerem, Alb. Hakan, Tuğg. Selim ve Bşk. Mehmet; Huk. Fak. ile Ünv. Hastanesi arasındaki İng. Metin ve K.V.K.K. Kararı dosyasını 12. İş Mahkemesi kalemine sundu.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    expect(segments[0].text).toBe(text);
    assertExactSlices(text, segments);
  });

  it('protects digit-followed short labels and lowercase units (No. 12, Kat. 3, Tel. 0212, Mad. 6, Say. 4, örn. 5, sf. 4)', () => {
    const text =
      'Dosya No. 12, Kat. 3, Tel. 0212, Mad. 6, Say. 4 (bkz. örn. 5 ve sf. 4) incelendi.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    assertExactSlices(text, segments);
  });

  it('splits real Turkish sentence endings including 4-char words, valid codas, and 4-digit years', () => {
    const text = [
      'Evet. Yarın gelirim.',
      'Hayır. Bu mümkün değil.',
      'Doğum yılı 1987. Yeni kayıt açıldı.',
      'Burası yurt. İkinci cümle başlar.',
      'Oldu. 2026 yılında tamamlanacak.',
      'İşlem oldu. 2026 yılında biter.',
    ].join(' ');
    const segments = segmentTurkishText(text);
    expect(segments.map((s) => s.text)).toEqual([
      'Evet.',
      'Yarın gelirim.',
      'Hayır.',
      'Bu mümkün değil.',
      'Doğum yılı 1987.',
      'Yeni kayıt açıldı.',
      'Burası yurt.',
      'İkinci cümle başlar.',
      'Oldu.',
      '2026 yılında tamamlanacak.',
      'İşlem oldu.',
      '2026 yılında biter.',
    ]);
    assertExactSlices(text, segments);
  });

  it('does not split on single-letter initials', () => {
    const text = 'Kurucu lider M. K. Atatürk ve yazar A. Yılmaz aynı oturumda anıldı.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    assertExactSlices(text, segments);
  });

  it('does not split on ordinal numbers followed by words or uppercase nouns', () => {
    const text = '6. madde ve 1. fıkra kapsamında 14. Noterliği önünde işlem yapıldı.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    assertExactSlices(text, segments);
  });

  it('does not split on dates, times, decimals, thousands, emails, URLs, or IPv4', () => {
    const text =
      '08.12.2026 saat 14.30 itibarıyla 12.500,50 TL ve 3.14 katsayısı ad.soyad@sirket.com.tr ile https://kvkk.gov.tr/a.html üzerinden 192.168.1.1 sunucusuna iletildi.';
    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(1);
    assertExactSlices(text, segments);
  });

  it('does not split on mid-sentence ellipsis or ellipsis followed by lowercase/punctuation', () => {
    const text = 'Belgede belirtilen adımlar... sonraki aşamada uygulanacaktır. Yeni cümle burada.';
    const segments = segmentTurkishText(text);
    expect(segments.map((s) => s.text)).toEqual([
      'Belgede belirtilen adımlar... sonraki aşamada uygulanacaktır.',
      'Yeni cümle burada.',
    ]);
    assertExactSlices(text, segments);
  });

  it('splits on newlines, paragraph breaks, email headers, and list markers', () => {
    const text = [
      'Gönderen: Ali Veli',
      'Konu: Başvuru',
      'Tarih: 08.12.2026',
      '',
      '- İlk madde burada yer alır.',
      '• İkinci madde burada yer alır.',
      '1) Üçüncü madde.',
      '2. Dördüncü madde.',
      '1987. Yıl başlangıcı.',
    ].join('\n');

    const segments = segmentTurkishText(text);
    expect(segments).toHaveLength(8);
    expect(segments[0].text).toBe('Gönderen: Ali Veli');
    expect(segments[3].text).toBe('- İlk madde burada yer alır.');
    expect(segments[6].text).toBe('2. Dördüncü madde.');
    expect(segments[7].text).toBe('1987. Yıl başlangıcı.');
    assertExactSlices(text, segments);
  });

  it('soft-splits very long dotless text (~2000+ chars) into manageable chunks with exact slices', () => {
    const chunk = 'Bu uzun metin parçası herhangi bir noktalama işareti olmadan devam etmektedir, ';
    const text = chunk.repeat(35).trim();
    expect(text.length).toBeGreaterThan(2000);

    const segments = segmentTurkishText(text);
    expect(segments.length).toBeGreaterThan(1);
    segments.forEach((seg) => {
      expect(seg.text.length).toBeLessThanOrEqual(1900);
    });
    assertExactSlices(text, segments);
  });

  it('handles the contracted/abbreviated preset document without false splits', () => {
    const stressPreset = PRESET_DOCUMENTS.find((p) => p.id === 'sozlesme-stres-testi');
    expect(stressPreset).toBeDefined();
    const segments = segmentTurkishText(stressPreset!.text);
    expect(segments).toHaveLength(5);
    assertExactSlices(stressPreset!.text, segments);
  });
});
