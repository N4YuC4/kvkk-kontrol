"""Tests for the Turkish-aware phonotactic & structural sentence segmenter."""

from app.segmenter import segment_turkish_text, tr_lower


def _assert_exact_slices(text: str, segments) -> None:
    for idx, seg in enumerate(segments):
        assert seg.index == idx
        assert seg.text == text[seg.start : seg.end]
        assert seg.text.strip() == seg.text
        assert len(seg.text) > 0
        if idx > 0:
            assert seg.start >= segments[idx - 1].end


def test_tr_lower() -> None:
    assert tr_lower("İNG") == "ing"
    assert tr_lower("IŞIK") == "ışık"
    assert tr_lower("TUĞG") == "tuğg"
    assert tr_lower("ŞTİ") == "şti"


def test_empty_and_whitespace() -> None:
    assert segment_turkish_text("") == []
    assert segment_turkish_text("   \n\t  ") == []


def test_turkish_abbreviations_not_split() -> None:
    text = (
        "T.C. Sağlık Bakanlığı tarafından görevlendirilen Prof. Dr. Ahmet Yılmaz, "
        "Yrd. Doç. Uzm. Op. Dt. Ecz. Av. Arb. Sn. Mehmet Kaya ile görüştü. "
        "Ayrıca M.Ö. 500 ve M.S. 200 dönemleri vb. vs. vd. yy. incelendi."
    )
    segs = segment_turkish_text(text)
    assert len(segs) == 2
    assert "T.C. Sağlık" in segs[0].text
    assert "Prof. Dr. Ahmet" in segs[0].text
    assert segs[1].text.startswith("Ayrıca M.Ö.")
    _assert_exact_slices(text, segs)


def test_address_and_company_abbreviations_not_split() -> None:
    text = (
        "Örnek Teknoloji Ltd. Şti. ve Anadolu Holding A.Ş. için "
        "Atatürk Mah. Cumhuriyet Cad. No. 12 Cd. Sk. Sok. Blv. Apt. Kat. 3 Tel. 0212 "
        "Md. 10 m. bkz. sf. 4 st. 2 örn. 5 krş. s. 8 olarak kayıtlıdır."
    )
    segs = segment_turkish_text(text)
    assert len(segs) == 1
    _assert_exact_slices(text, segs)


def test_unseen_abbreviations_via_phonotactics_and_structure() -> None:
    text = (
        "Müh. Kerem, Alb. Hakan ve Tuğg. Selim ile Bşk. Mehmet dün görüştü. "
        "Huk. Fak. ile Ünv. Hastanesi arasındaki İng. Metin ve K.V.K.K. Kararı "
        "12. İş Mahkemesi dosyasına eklendi."
    )
    segs = segment_turkish_text(text)
    assert len(segs) == 2
    assert segs[0].text == "Müh. Kerem, Alb. Hakan ve Tuğg. Selim ile Bşk. Mehmet dün görüştü."
    assert (
        segs[1].text
        == "Huk. Fak. ile Ünv. Hastanesi arasındaki İng. Metin ve K.V.K.K. Kararı 12. İş Mahkemesi dosyasına eklendi."
    )
    _assert_exact_slices(text, segs)


def test_real_sentence_endings_still_split() -> None:
    cases = [
        ("Evet. Yarın gelirim.", ["Evet.", "Yarın gelirim."]),
        ("Hayır. Bu karar kesin.", ["Hayır.", "Bu karar kesin."]),
        ("Doğum yılı 1987. Yeni kayıt açıldı.", ["Doğum yılı 1987.", "Yeni kayıt açıldı."]),
        ("Burası yurt. İkinci cümle başlar.", ["Burası yurt.", "İkinci cümle başlar."]),
        ("Her şey tamam oldu. 2026 yılında tamamlandı.", ["Her şey tamam oldu.", "2026 yılında tamamlandı."]),
    ]
    for text, expected in cases:
        segs = segment_turkish_text(text)
        assert [s.text for s in segs] == expected
        _assert_exact_slices(text, segs)


def test_initials_and_ordinals_not_split() -> None:
    text = (
        "A. Yılmaz ve M. K. Atatürk hakkında 6698 sayılı Kanunun 6. madde ve 1. fıkra "
        "hükmü ile 6698. Sayılı düzenleme incelendi. İkinci cümle burada başlar."
    )
    segs = segment_turkish_text(text)
    assert len(segs) == 2
    assert segs[0].text.startswith("A. Yılmaz")
    assert segs[1].text == "İkinci cümle burada başlar."
    _assert_exact_slices(text, segs)


def test_dates_times_decimals_emails_urls_ipv4_ellipsis() -> None:
    text = (
        "08.12.2026 tarihinde saat 14.30 civarında 12.500,50 TL ve 3.14 oranı ile "
        "ad.soyad@sirket.com.tr adresine https://kvkk.gov.tr/a.html bağlantısı ve "
        "192.168.1.1 IP adresi... üzerinden bildirim gönderildi! Sonuç onaylandı mı? Evet."
    )
    segs = segment_turkish_text(text)
    assert len(segs) == 3
    assert "192.168.1.1 IP adresi..." in segs[0].text
    assert segs[1].text == "Sonuç onaylandı mı?"
    assert segs[2].text == "Evet."
    _assert_exact_slices(text, segs)


def test_paragraphs_lists_and_email_headers() -> None:
    text = (
        "Gönderen: Ali Veli <ali@ornek.com>\n"
        "Konu: Sağlık Raporu\n"
        "Tarih: 08.12.2026\n"
        "Sayın yetkili, ekte belgeler yer almaktadır.\n\n"
        "- Birinci madde açıklaması\n"
        "• İkinci madde açıklaması\n"
        "1) Üçüncü madde açıklaması\n"
        "2. Dördüncü madde açıklaması"
    )
    segs = segment_turkish_text(text)
    texts = [s.text for s in segs]
    assert texts == [
        "Gönderen: Ali Veli <ali@ornek.com>",
        "Konu: Sağlık Raporu",
        "Tarih: 08.12.2026",
        "Sayın yetkili, ekte belgeler yer almaktadır.",
        "- Birinci madde açıklaması",
        "• İkinci madde açıklaması",
        "1) Üçüncü madde açıklaması",
        "2. Dördüncü madde açıklaması",
    ]
    _assert_exact_slices(text, segs)


def test_soft_split_long_dotless_span() -> None:
    clause = "Bu uzun bir hukuki metin parçasıdır, içinde nokta yoktur; "
    text = (clause * 45).strip()
    assert len(text) > 2200
    segs = segment_turkish_text(text)
    assert len(segs) >= 2
    for seg in segs:
        assert len(seg.text) <= 1800
    _assert_exact_slices(text, segs)
