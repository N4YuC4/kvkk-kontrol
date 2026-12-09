"""24-label Turkish KVKK taxonomy, tiers, profiles, and metadata."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

CategoryTier = Literal["ozel_nitelikli", "genel"]
SensitivityProfile = Literal["optimized", "strict", "lenient"]
RiskLevel = Literal["clean", "medium", "high", "critical"]

PROFILES: tuple[SensitivityProfile, ...] = ("optimized", "strict", "lenient")

MODEL_BENCHMARK = {
    "micro_f1": 0.8162,
    "macro_f1": 0.7918,
    "exact_match": 0.6211,
    "binary_accuracy": 0.9230,
}


@dataclass(frozen=True)
class LabelDefinition:
    """Metadata for a single KVKK classification category."""

    id: int
    key: str
    label_tr: str
    tier: CategoryTier
    article: str
    description_tr: str


# Exact logit index order 0..23 matching kvkk_distilbert_int8.onnx output tensor.
LABELS: tuple[LabelDefinition, ...] = (
    LabelDefinition(
        id=0,
        key="arac",
        label_tr="Araç Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="Plaka, şasi/ruhsat numarası, araç marka-model ve sahiplik bilgileri.",
    ),
    LabelDefinition(
        id=1,
        key="biyometrik",
        label_tr="Biyometrik Veri",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Parmak izi, yüz tanıma, retina/iris taraması, ses ve avuç içi izi verileri.",
    ),
    LabelDefinition(
        id=2,
        key="ceza_mahkumiyeti",
        label_tr="Ceza Mahkûmiyeti ve Güvenlik Tedbirleri",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Adli sicil kaydı, sabıka durumu, ceza mahkûmiyeti ve güvenlik tedbiri bilgileri.",
    ),
    LabelDefinition(
        id=3,
        key="cinsel_hayat",
        label_tr="Cinsel Hayat",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Kişinin cinsel yaşamına ve cinsel yönelimine ilişkin özel nitelikli bilgiler.",
    ),
    LabelDefinition(
        id=4,
        key="dernek_vakif_sendika",
        label_tr="Dernek, Vakıf veya Sendika Üyeliği",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Dernek, vakıf veya sendika üyeliği, görev ve aidat kayıtları.",
    ),
    LabelDefinition(
        id=5,
        key="din_felsefi_inanc",
        label_tr="Din, Mezhep ve Felsefi İnanç",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Dini inanç, mezhep, felsefi görüş ve ibadet tercihine ilişkin veriler.",
    ),
    LabelDefinition(
        id=6,
        key="finans",
        label_tr="Finans Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="IBAN, banka hesap numarası, kredi kartı, maaş, borç ve varlık bilgileri.",
    ),
    LabelDefinition(
        id=7,
        key="fiziksel_mekan_guvenligi",
        label_tr="Fiziksel Mekân Güvenliği",
        tier="genel",
        article="Madde 5",
        description_tr="CCTV kamera kayıtları, giriş-çıkış turnike logları ve ziyaretçi kayıtları.",
    ),
    LabelDefinition(
        id=8,
        key="genetik",
        label_tr="Genetik Veri",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="DNA dizilimi, genetik test sonuçları ve kalıtsal biyolojik veriler.",
    ),
    LabelDefinition(
        id=9,
        key="gorsel_isitsel",
        label_tr="Görsel ve İşitsel Kayıtlar",
        tier="genel",
        article="Madde 5",
        description_tr="Fotoğraf, video kaydı, çağrı merkezi ses kaydı ve görüntü verileri.",
    ),
    LabelDefinition(
        id=10,
        key="hukuki_islem",
        label_tr="Hukuki İşlem",
        tier="genel",
        article="Madde 5",
        description_tr="Dava dosya numarası, icra takibi, vekâletname ve adli yazışma bilgileri.",
    ),
    LabelDefinition(
        id=11,
        key="iletisim",
        label_tr="İletişim Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="Telefon numarası, e-posta adresi, açık ikametgâh ve KEP adresi.",
    ),
    LabelDefinition(
        id=12,
        key="irk_etnik",
        label_tr="Irk ve Etnik Köken",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Kişinin ırkı veya etnik kökenine ilişkin özel nitelikli bilgiler.",
    ),
    LabelDefinition(
        id=13,
        key="islem_guvenligi",
        label_tr="İşlem Güvenliği",
        tier="genel",
        article="Madde 5",
        description_tr="IP adresi, oturum/çerez logları, parola ve cihaz kimlik bilgileri.",
    ),
    LabelDefinition(
        id=14,
        key="kilik_kiyafet",
        label_tr="Kılık ve Kıyafet",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Kişinin inancı veya kimliğiyle ilişkili kılık-kıyafet ve görünüm bilgileri.",
    ),
    LabelDefinition(
        id=15,
        key="kimlik",
        label_tr="Kimlik Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="Ad-soyad, T.C. kimlik numarası, pasaport, ehliyet, doğum tarihi ve anne-baba adı.",
    ),
    LabelDefinition(
        id=16,
        key="lokasyon",
        label_tr="Lokasyon Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="GPS koordinatları, seyahat güzergâhı ve konum takip kayıtları.",
    ),
    LabelDefinition(
        id=17,
        key="mesleki_deneyim",
        label_tr="Mesleki Deneyim",
        tier="genel",
        article="Madde 5",
        description_tr="Özgeçmiş, diploma, sertifika, meslek unvanı ve iş geçmişi bilgileri.",
    ),
    LabelDefinition(
        id=18,
        key="musteri_islem",
        label_tr="Müşteri İşlem Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="Sipariş, fatura, destek talebi, abonelik numarası ve çağrı kayıtları.",
    ),
    LabelDefinition(
        id=19,
        key="ozluk",
        label_tr="Özlük Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="Sicil numarası, izin/devamsızlık, performans değerlendirmesi ve SGK kayıtları.",
    ),
    LabelDefinition(
        id=20,
        key="pazarlama",
        label_tr="Pazarlama Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="Alışveriş alışkanlıkları, çerez profilleme, kampanya tercihleri ve segmentasyon.",
    ),
    LabelDefinition(
        id=21,
        key="risk_yonetimi",
        label_tr="Risk Yönetimi Bilgisi",
        tier="genel",
        article="Madde 5",
        description_tr="Kredi skoru, ticari/finansal risk notu ve dolandırıcılık analiz kayıtları.",
    ),
    LabelDefinition(
        id=22,
        key="saglik",
        label_tr="Sağlık Bilgisi",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Tanı, epikriz, reçete, kan grubu, engellilik oranı ve tıbbi raporlar.",
    ),
    LabelDefinition(
        id=23,
        key="siyasi_dusunce",
        label_tr="Siyasi Düşünce",
        tier="ozel_nitelikli",
        article="Madde 6",
        description_tr="Siyasi parti üyeliği, siyasi görüş ve oy tercihine ilişkin veriler.",
    ),
)

LABELS_BY_KEY: dict[str, LabelDefinition] = {lbl.key: lbl for lbl in LABELS}
SPECIAL_CATEGORY_KEYS: frozenset[str] = frozenset(
    lbl.key for lbl in LABELS if lbl.tier == "ozel_nitelikli"
)


def compute_profile_thresholds(
    base_thresholds: dict[str, float],
    profile: SensitivityProfile = "optimized",
    custom_thresholds: dict[str, float] | None = None,
) -> dict[str, float]:
    """Resolve per-category thresholds for a profile and optional custom overrides."""
    resolved: dict[str, float] = {}
    for lbl in LABELS:
        default = float(base_thresholds[lbl.key])
        if profile == "strict":
            val = max(0.15, default - 0.15)
        elif profile == "lenient":
            val = min(0.90, default + 0.15)
        else:
            val = default
        resolved[lbl.key] = round(val, 4)

    if custom_thresholds:
        for key, val in custom_thresholds.items():
            if key in LABELS_BY_KEY:
                resolved[key] = round(float(val), 4)

    return resolved


def compute_risk_level(detected_keys: list[str] | set[str]) -> RiskLevel:
    """Determine KVKK risk level from detected category keys."""
    unique = set(detected_keys)
    if not unique:
        return "clean"
    if any(key in SPECIAL_CATEGORY_KEYS for key in unique):
        return "critical"
    if len(unique) >= 3:
        return "high"
    return "medium"
