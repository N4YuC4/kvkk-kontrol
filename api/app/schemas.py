"""Pydantic request and response models for the KVKK X-Ray API."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from .labels import LABELS_BY_KEY, CategoryTier, RiskLevel, SensitivityProfile


class HealthResponse(BaseModel):
    status: str
    model_loaded: bool
    model_name: str
    quantization: str
    num_labels: int
    max_length: int


class BenchmarkMetrics(BaseModel):
    micro_f1: float
    macro_f1: float
    exact_match: float
    binary_accuracy: float


class ModelInfo(BaseModel):
    name: str
    quantization: str
    size_mib: float
    max_length: int
    benchmark: BenchmarkMetrics


class CategoryMeta(BaseModel):
    id: int
    key: str
    label_tr: str
    tier: CategoryTier
    article: str
    default_threshold: float
    description_tr: str


class MetadataResponse(BaseModel):
    model: ModelInfo
    profiles: list[SensitivityProfile]
    categories: list[CategoryMeta]


class CategoryScore(BaseModel):
    id: int
    key: str
    label_tr: str
    tier: CategoryTier
    probability: float
    threshold: float
    detected: bool


class _ThresholdMixin(BaseModel):
    profile: SensitivityProfile = "optimized"
    thresholds: dict[str, float] | None = None

    @field_validator("thresholds")
    @classmethod
    def validate_thresholds(
        cls, value: dict[str, float] | None
    ) -> dict[str, float] | None:
        if value is None:
            return None
        for key, threshold in value.items():
            if key not in LABELS_BY_KEY:
                raise ValueError(f"Unknown category key: {key}")
            if not 0.0 <= threshold <= 1.0:
                raise ValueError(f"Threshold for '{key}' must be between 0.0 and 1.0")
        return value


class PredictRequest(_ThresholdMixin):
    text: str = Field(..., min_length=1, max_length=20000)


class PredictResponse(BaseModel):
    text: str
    has_kvkk: bool
    has_special_category: bool
    risk_level: RiskLevel
    detected: list[str]
    scores: list[CategoryScore]
    latency_ms: float


class BatchPredictRequest(_ThresholdMixin):
    texts: list[str] = Field(..., min_length=1, max_length=64)

    @field_validator("texts")
    @classmethod
    def validate_texts(cls, items: list[str]) -> list[str]:
        for idx, item in enumerate(items):
            if not item or len(item) > 20000:
                raise ValueError(
                    f"texts[{idx}] must be between 1 and 20000 characters"
                )
        return items


class BatchPredictResponse(BaseModel):
    results: list[PredictResponse]
    total_latency_ms: float


class AnalyzeDocumentRequest(_ThresholdMixin):
    text: str = Field(..., min_length=1, max_length=50000)


class DetectedCategorySummary(BaseModel):
    key: str
    label_tr: str
    tier: CategoryTier
    count: int
    max_probability: float


class DocumentSummary(BaseModel):
    segment_count: int
    flagged_segment_count: int
    special_segment_count: int
    has_kvkk: bool
    has_special_category: bool
    risk_level: RiskLevel
    risk_score: int = Field(..., ge=0, le=100)
    detected_categories: list[DetectedCategorySummary]
    profile: SensitivityProfile
    latency_ms: float


class DocumentSegmentResult(BaseModel):
    index: int
    text: str
    start: int
    end: int
    has_kvkk: bool
    has_special_category: bool
    risk_level: RiskLevel
    detected: list[str]
    scores: list[CategoryScore]


class AnalyzeDocumentResponse(BaseModel):
    summary: DocumentSummary
    segments: list[DocumentSegmentResult]
