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
      'Her şey tamam oldu. 2026 yılında tamamlandı.',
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
      'Her şey tamam oldu.',
      '2026 yılında tamamlandı.',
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

  it('does not split on dates, times, decimals, thousands, emails, URLs (including extended TLDs), or IPv4', () => {
    const text =
      '08.12.2026 saat 14.30 itibarıyla 12.500,50 TL ve 3.14 katsayısı ad.soyad@sirket.com.tr ile https://kvkk.gov.tr/a.html ve kvkk.bel.tr/duyuru.html üzerinden 192.168.1.1 sunucusuna iletildi. Detaylar https://kvkk.bel.tr/duyuru. İkinci cümle.';
    const segments = segmentTurkishText(text);
    expect(segments.map((s) => s.text)).toEqual([
      '08.12.2026 saat 14.30 itibarıyla 12.500,50 TL ve 3.14 katsayısı ad.soyad@sirket.com.tr ile https://kvkk.gov.tr/a.html ve kvkk.bel.tr/duyuru.html üzerinden 192.168.1.1 sunucusuna iletildi.',
      'Detaylar https://kvkk.bel.tr/duyuru.',
      'İkinci cümle.',
    ]);
    assertExactSlices(text, segments);
  });

  it('does not split on closing-quote/paren gated rules only when unquoted; splits after closing quotes', () => {
    const text = 'Belgede "Av." Yazısı geçti. Ayrıca (Prof.) Unvanı tartışıldı. Kural uygulandı.';
    const segments = segmentTurkishText(text);
    expect(segments.map((s) => s.text)).toEqual([
      'Belgede "Av."',
      'Yazısı geçti.',
      'Ayrıca (Prof.)',
      'Unvanı tartışıldı.',
      'Kural uygulandı.',
    ]);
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

  it('keeps single newlines in prose intact while splitting paragraph breaks, email headers, and list markers', () => {
    const text = [
      'Gönderen: Ali Veli <ali@ornek.com>',
      'Konu: Sağlık Raporu',
      'Tarih: 08.12.2026',
      'Sayın yetkili,',
      'ekte belgeler yer almaktadır.',
      '',
      '- Birinci madde açıklaması',
      '• İkinci madde açıklaması',
      '1) Üçüncü madde açıklaması',
      '2. Dördüncü madde açıklaması',
    ].join('\n');

    const segments = segmentTurkishText(text);
    expect(segments.map((s) => s.text)).toEqual([
      'Gönderen: Ali Veli <ali@ornek.com>',
      'Konu: Sağlık Raporu',
      'Tarih: 08.12.2026',
      'Sayın yetkili,\nekte belgeler yer almaktadır.',
      '- Birinci madde açıklaması',
      '• İkinci madde açıklaması',
      '1) Üçüncü madde açıklaması',
      '2. Dördüncü madde açıklaması',
    ]);
    assertExactSlices(text, segments);
  });

  it('soft-splits very long dotless text (~2000+ chars) into chunks <= 1800 chars with exact slices', () => {
    const chunk = 'Bu uzun metin parçası herhangi bir noktalama işareti olmadan devam etmektedir, ';
    const text = chunk.repeat(35).trim();
    expect(text.length).toBeGreaterThan(2000);

    const segments = segmentTurkishText(text);
    expect(segments.length).toBeGreaterThan(1);
    segments.forEach((seg) => {
      expect(seg.text.length).toBeLessThanOrEqual(1800);
    });
    assertExactSlices(text, segments);
  });

  it('matches backend segment counts and boundaries for PRESET_DOCUMENTS', () => {
    const hastanePreset = PRESET_DOCUMENTS.find((p) => p.id === 'hastane-epikriz');
    expect(hastanePreset).toBeDefined();
    const hastaneSegments = segmentTurkishText(hastanePreset!.text);
    expect(hastaneSegments).toHaveLength(4);
    expect(hastaneSegments[0].text).toContain('ÖZEL ANADOLU TIP MERKEZİ');
    expect(hastaneSegments[0].text).toContain('Doğum Tarihi: 14.05.1987');
    assertExactSlices(hastanePreset!.text, hastaneSegments);

    const musteriPreset = PRESET_DOCUMENTS.find((p) => p.id === 'musteri-destek');
    expect(musteriPreset).toBeDefined();
    const musteriSegments = segmentTurkishText(musteriPreset!.text);
    expect(musteriSegments).toHaveLength(6);
    expect(musteriSegments[3].text).toContain('Merhaba Müşteri Hizmetleri Ekibi,\nT.C. kimlik numaram');
    assertExactSlices(musteriPreset!.text, musteriSegments);

    const stressPreset = PRESET_DOCUMENTS.find((p) => p.id === 'sozlesme-stres-testi');
    expect(stressPreset).toBeDefined();
    const stressSegments = segmentTurkishText(stressPreset!.text);
    expect(stressSegments).toHaveLength(5);
    assertExactSlices(stressPreset!.text, stressSegments);

    const ikPreset = PRESET_DOCUMENTS.find((p) => p.id === 'ik-basvuru-adli-sicil');
    expect(ikPreset).toBeDefined();
    const ikSegments = segmentTurkishText(ikPreset!.text);
    expect(ikSegments).toHaveLength(4);
    assertExactSlices(ikPreset!.text, ikSegments);

    const temizPreset = PRESET_DOCUMENTS.find((p) => p.id === 'temiz-aydinlatma');
    expect(temizPreset).toBeDefined();
    const temizSegments = segmentTurkishText(temizPreset!.text);
    expect(temizSegments).toHaveLength(4);
    assertExactSlices(temizPreset!.text, temizSegments);
  });

  it('splits Turkish uppercase and lowercase email headers identically to Python', () => {
    const text = [
      'KİMDEN: Ali',
      'ALICI: Veli',
      'KİME: Ayşe',
      'BİLGİ: Can',
      'TARİH: 01.01.2026',
      'İMZA: Ece',
      'imza: Ece',
      'IMZA: Ece',
      'Merhaba.',
    ].join('\n');

    const segments = segmentTurkishText(text);
    expect(segments.map((s) => s.text)).toEqual([
      'KİMDEN: Ali',
      'ALICI: Veli',
      'KİME: Ayşe',
      'BİLGİ: Can',
      'TARİH: 01.01.2026',
      'İMZA: Ece',
      'imza: Ece',
      'IMZA: Ece',
      'Merhaba.',
    ]);
    assertExactSlices(text, segments);
  });

  it('guards non-positive maxSpanChars and avoids splitting UTF-16 surrogate pairs', () => {
    expect(() => segmentTurkishText('Deneme.', 0)).toThrow(RangeError);
    expect(() => segmentTurkishText('Deneme.', -5)).toThrow(RangeError);

    const emojis = '😀'.repeat(5);
    const segments = segmentTurkishText(emojis, 5);
    expect(segments.map((s) => s.text).join('')).toBe(emojis);
    segments.forEach((seg) => {
      for (const ch of seg.text) {
        const code = ch.codePointAt(0)!;
        expect(code).toBe(0x1f600);
      }
    });
    assertExactSlices(emojis, segments);
  });
});
