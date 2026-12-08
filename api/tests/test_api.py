"""Integration tests for the FastAPI + ONNX INT8 KVKK inference API."""

from fastapi.testclient import TestClient

from app.labels import LABELS, SPECIAL_CATEGORY_KEYS
from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["model_loaded"] is True
    assert data["quantization"] == "int8"
    assert data["num_labels"] == 24
    assert data["max_length"] == 512


def test_metadata_endpoint() -> None:
    res = client.get("/metadata")
    assert res.status_code == 200
    data = res.json()
    assert data["model"]["quantization"] == "int8"
    assert 60.0 < data["model"]["size_mib"] < 70.0
    assert data["model"]["max_length"] == 512
    assert data["model"]["benchmark"]["micro_f1"] == 0.8162
    assert data["model"]["benchmark"]["macro_f1"] == 0.7918
    assert data["model"]["benchmark"]["exact_match"] == 0.6211
    assert data["model"]["benchmark"]["binary_accuracy"] == 0.9281
    assert data["profiles"] == ["optimized", "strict", "lenient"]

    categories = data["categories"]
    assert len(categories) == 24
    assert [c["id"] for c in categories] == list(range(24))
    assert [c["key"] for c in categories] == [lbl.key for lbl in LABELS]

    special = [c for c in categories if c["tier"] == "ozel_nitelikli"]
    genel = [c for c in categories if c["tier"] == "genel"]
    assert len(special) == 10
    assert len(genel) == 14
    assert {c["key"] for c in special} == set(SPECIAL_CATEGORY_KEYS)
    assert all(c["article"] == "Madde 6" for c in special)
    assert all(c["article"] == "Madde 5" for c in genel)


def test_cors_allowed_and_disallowed_origins(monkeypatch) -> None:
    monkeypatch.setenv("API_INTERNAL_KEY", "unit-test-key")
    allowed = client.options(
        "/predict",
        headers={
            "Origin": "https://kvkk-kontrol.vercel.app",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "https://kvkk-kontrol.vercel.app"

    disallowed = client.options(
        "/predict",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert disallowed.headers.get("access-control-allow-origin") is None


def test_internal_key_unset_allows_dev_requests(monkeypatch) -> None:
    monkeypatch.delenv("API_INTERNAL_KEY", raising=False)
    res = client.get("/health")
    assert res.status_code == 200


def test_internal_key_enforced_when_configured(monkeypatch) -> None:
    monkeypatch.setenv("API_INTERNAL_KEY", "unit-test-key")

    for method, path, body in (
        ("GET", "/health", None),
        ("GET", "/metadata", None),
        ("POST", "/predict", {"text": "Merhaba"}),
        ("POST", "/predict/batch", {"texts": ["Merhaba"]}),
        ("POST", "/analyze-document", {"text": "Merhaba"}),
    ):
        missing = client.request(method, path, json=body)
        assert missing.status_code == 401
        assert missing.json() == {"detail": "Unauthorized"}

        wrong = client.request(
            method, path, json=body, headers={"X-Internal-Key": "wrong-key"}
        )
        assert wrong.status_code == 401
        assert wrong.json() == {"detail": "Unauthorized"}

        valid = client.request(
            method, path, json=body, headers={"X-Internal-Key": "unit-test-key"}
        )
        assert valid.status_code == 200


def test_predict_special_category_health_text() -> None:
    text = (
        "Hastamız Ahmet Yılmaz'ın 12345678901 T.C. kimlik numarası ile "
        "kan grubu A Rh+ ve diyabet tanısı epikriz raporuna işlenmiştir."
    )
    res = client.post("/predict", json={"text": text, "profile": "optimized"})
    assert res.status_code == 200
    data = res.json()
    assert data["has_kvkk"] is True
    assert data["has_special_category"] is True
    assert data["risk_level"] == "critical"
    assert "saglik" in data["detected"]
    assert len(data["scores"]) == 24
    assert data["latency_ms"] >= 0


def test_predict_clean_legal_text() -> None:
    text = (
        "6698 sayılı Kişisel Verilerin Korunması Kanunu uyarınca veri sorumlusu "
        "aydınlatma yükümlülüğünü yerine getirmekle yükümlüdür."
    )
    res = client.post("/predict", json={"text": text, "profile": "optimized"})
    assert res.status_code == 200
    data = res.json()
    assert data["has_kvkk"] is False
    assert data["has_special_category"] is False
    assert data["risk_level"] == "clean"
    assert data["detected"] == []


def test_profiles_and_custom_thresholds() -> None:
    text = "Müşterinin IBAN numarası TR120006200000000012345678 ve telefonu 05321112233."
    strict_res = client.post("/predict", json={"text": text, "profile": "strict"}).json()
    lenient_res = client.post("/predict", json={"text": text, "profile": "lenient"}).json()

    strict_thr = {s["key"]: s["threshold"] for s in strict_res["scores"]}
    lenient_thr = {s["key"]: s["threshold"] for s in lenient_res["scores"]}
    assert strict_thr["saglik"] < lenient_thr["saglik"]

    custom_res = client.post(
        "/predict",
        json={
            "text": text,
            "profile": "optimized",
            "thresholds": {"arac": 0.0},
        },
    )
    assert custom_res.status_code == 200
    custom_data = custom_res.json()
    assert "arac" in custom_data["detected"]


def test_invalid_custom_threshold_rejected() -> None:
    res = client.post(
        "/predict",
        json={"text": "Merhaba", "thresholds": {"nonexistent_key": 0.5}},
    )
    assert res.status_code == 422


def test_predict_batch_endpoint() -> None:
    texts = [
        "Hastanın ameliyat raporu ve tansiyon ölçümü kaydedildi.",
        "6698 sayılı Kanun kapsamında aydınlatma metni yayınlanmıştır.",
    ]
    res = client.post("/predict/batch", json={"texts": texts})
    assert res.status_code == 200
    data = res.json()
    assert len(data["results"]) == 2
    assert data["results"][0]["has_special_category"] is True
    assert data["results"][1]["has_kvkk"] is False
    assert data["total_latency_ms"] >= 0


def test_analyze_document_endpoint() -> None:
    doc = (
        "Gönderen: Av. M. K. Yılmaz <av.yilmaz@hukuk.com.tr>\n"
        "Tarih: 08.12.2026\n\n"
        "T.C. Sağlık Bakanlığı hastanesinde 14.30 muayenesinde hastaya diyabet tanısı konuldu. "
        "Ödeme tutarı 12.500,50 TL olup TR120006200000000012345678 hesabına aktarılmıştır. "
        "6698 sayılı Kanunun 6. madde hükümleri saklıdır."
    )
    res = client.post("/analyze-document", json={"text": doc, "profile": "optimized"})
    assert res.status_code == 200
    data = res.json()

    summary = data["summary"]
    segments = data["segments"]
    assert summary["segment_count"] == len(segments)
    assert summary["segment_count"] >= 4
    assert summary["has_kvkk"] is True
    assert summary["has_special_category"] is True
    assert summary["risk_level"] == "critical"
    assert 75 <= summary["risk_score"] <= 100
    assert summary["profile"] == "optimized"
    assert any(c["key"] == "saglik" for c in summary["detected_categories"])

    for seg in segments:
        assert doc[seg["start"] : seg["end"]] == seg["text"]
        assert len(seg["scores"]) == 24
