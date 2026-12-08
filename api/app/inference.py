"""ONNX Runtime INT8 inference engine for the 24-label Turkish KVKK classifier."""

from __future__ import annotations

import json
import os
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from .labels import (
    LABELS,
    LABELS_BY_KEY,
    MODEL_BENCHMARK,
    PROFILES,
    SPECIAL_CATEGORY_KEYS,
    SensitivityProfile,
    compute_profile_thresholds,
    compute_risk_level,
)
from .schemas import (
    AnalyzeDocumentResponse,
    BenchmarkMetrics,
    CategoryMeta,
    CategoryScore,
    DetectedCategorySummary,
    DocumentSegmentResult,
    DocumentSummary,
    MetadataResponse,
    ModelInfo,
    PredictResponse,
)
from .segmenter import segment_turkish_text

MODEL_DIR = Path(__file__).resolve().parent.parent / "model"
ONNX_PATH = MODEL_DIR / "kvkk_distilbert_int8.onnx"
TOKENIZER_PATH = MODEL_DIR / "tokenizer.json"
THRESHOLDS_PATH = MODEL_DIR / "thresholds.json"

MODEL_NAME = "kvkk-distilbert-turkish-int8"
QUANTIZATION = "int8"
MAX_LENGTH = 512
INFERENCE_BATCH_SIZE = 32


def _sigmoid(logits: np.ndarray) -> np.ndarray:
    """Numerically stable sigmoid over logits."""
    clipped = np.clip(logits, -60.0, 60.0)
    return 1.0 / (1.0 + np.exp(-clipped))


class KVKKClassifier:
    """Singleton ONNX Runtime + HuggingFace tokenizers inference wrapper."""

    def __init__(self, model_dir: Path = MODEL_DIR) -> None:
        self.model_dir = model_dir
        self.onnx_path = model_dir / "kvkk_distilbert_int8.onnx"
        self.tokenizer_path = model_dir / "tokenizer.json"
        self.thresholds_path = model_dir / "thresholds.json"

        with self.thresholds_path.open("r", encoding="utf-8") as fh:
            self.base_thresholds: dict[str, float] = json.load(fh)

        self.tokenizer = Tokenizer.from_file(str(self.tokenizer_path))
        self.tokenizer.enable_truncation(max_length=MAX_LENGTH)
        self.tokenizer.enable_padding(pad_id=0, pad_token="[PAD]")

        opts = ort.SessionOptions()
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        cpu_count = os.cpu_count() or 1
        opts.intra_op_num_threads = min(4, cpu_count)
        opts.inter_op_num_threads = 1

        self.session = ort.InferenceSession(
            str(self.onnx_path),
            sess_options=opts,
            providers=["CPUExecutionProvider"],
        )
        self.size_mib = round(self.onnx_path.stat().st_size / (1024 * 1024), 2)

    def predict_probabilities(self, texts: list[str]) -> np.ndarray:
        """Run batched ONNX inference and return float32 probabilities [N, 24]."""
        if not texts:
            return np.empty((0, len(LABELS)), dtype=np.float32)

        all_probs: list[np.ndarray] = []
        for start in range(0, len(texts), INFERENCE_BATCH_SIZE):
            chunk = texts[start : start + INFERENCE_BATCH_SIZE]
            encodings = self.tokenizer.encode_batch(chunk)
            input_ids = np.array([enc.ids for enc in encodings], dtype=np.int64)
            attention_mask = np.array(
                [enc.attention_mask for enc in encodings], dtype=np.int64
            )
            (logits,) = self.session.run(
                ["logits"],
                {"input_ids": input_ids, "attention_mask": attention_mask},
            )
            all_probs.append(_sigmoid(logits))

        return np.vstack(all_probs)

    def _build_scores(
        self, probs_row: np.ndarray, thresholds: dict[str, float]
    ) -> tuple[list[CategoryScore], list[str], bool, bool]:
        scores: list[CategoryScore] = []
        detected: list[str] = []
        has_special = False

        for lbl in LABELS:
            prob = round(float(probs_row[lbl.id]), 4)
            thr = thresholds[lbl.key]
            is_detected = prob >= thr
            if is_detected:
                detected.append(lbl.key)
                if lbl.tier == "ozel_nitelikli":
                    has_special = True
            scores.append(
                CategoryScore(
                    id=lbl.id,
                    key=lbl.key,
                    label_tr=lbl.label_tr,
                    tier=lbl.tier,
                    probability=prob,
                    threshold=thr,
                    detected=is_detected,
                )
            )

        return scores, detected, bool(detected), has_special

    def predict_one(
        self,
        text: str,
        profile: SensitivityProfile = "optimized",
        custom_thresholds: dict[str, float] | None = None,
    ) -> PredictResponse:
        t0 = time.perf_counter()
        thresholds = compute_profile_thresholds(
            self.base_thresholds, profile=profile, custom_thresholds=custom_thresholds
        )
        probs = self.predict_probabilities([text])[0]
        scores, detected, has_kvkk, has_special = self._build_scores(probs, thresholds)
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return PredictResponse(
            text=text,
            has_kvkk=has_kvkk,
            has_special_category=has_special,
            risk_level=compute_risk_level(detected),
            detected=detected,
            scores=scores,
            latency_ms=latency_ms,
        )

    def predict_batch(
        self,
        texts: list[str],
        profile: SensitivityProfile = "optimized",
        custom_thresholds: dict[str, float] | None = None,
    ) -> tuple[list[PredictResponse], float]:
        t0 = time.perf_counter()
        thresholds = compute_profile_thresholds(
            self.base_thresholds, profile=profile, custom_thresholds=custom_thresholds
        )
        probs = self.predict_probabilities(texts)
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        per_item_ms = round(elapsed_ms / max(1, len(texts)), 2)

        results: list[PredictResponse] = []
        for idx, text in enumerate(texts):
            scores, detected, has_kvkk, has_special = self._build_scores(
                probs[idx], thresholds
            )
            results.append(
                PredictResponse(
                    text=text,
                    has_kvkk=has_kvkk,
                    has_special_category=has_special,
                    risk_level=compute_risk_level(detected),
                    detected=detected,
                    scores=scores,
                    latency_ms=per_item_ms,
                )
            )
        return results, elapsed_ms

    def analyze_document(
        self,
        text: str,
        profile: SensitivityProfile = "optimized",
        custom_thresholds: dict[str, float] | None = None,
    ) -> AnalyzeDocumentResponse:
        t0 = time.perf_counter()
        thresholds = compute_profile_thresholds(
            self.base_thresholds, profile=profile, custom_thresholds=custom_thresholds
        )
        segments = segment_turkish_text(text)

        if not segments:
            latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return AnalyzeDocumentResponse(
                summary=DocumentSummary(
                    segment_count=0,
                    flagged_segment_count=0,
                    special_segment_count=0,
                    has_kvkk=False,
                    has_special_category=False,
                    risk_level="clean",
                    risk_score=0,
                    detected_categories=[],
                    profile=profile,
                    latency_ms=latency_ms,
                ),
                segments=[],
            )

        probs = self.predict_probabilities([seg.text for seg in segments])

        segment_results: list[DocumentSegmentResult] = []
        flagged_count = 0
        special_count = 0
        cat_counts: dict[str, int] = {}
        cat_max_prob: dict[str, float] = {}

        for seg_idx, seg in enumerate(segments):
            scores, detected, has_kvkk, has_special = self._build_scores(
                probs[seg_idx], thresholds
            )
            if has_kvkk:
                flagged_count += 1
            if has_special:
                special_count += 1

            for score in scores:
                if score.detected:
                    cat_counts[score.key] = cat_counts.get(score.key, 0) + 1
                    prev = cat_max_prob.get(score.key, 0.0)
                    if score.probability > prev:
                        cat_max_prob[score.key] = score.probability

            segment_results.append(
                DocumentSegmentResult(
                    index=seg.index,
                    text=seg.text,
                    start=seg.start,
                    end=seg.end,
                    has_kvkk=has_kvkk,
                    has_special_category=has_special,
                    risk_level=compute_risk_level(detected),
                    detected=detected,
                    scores=scores,
                )
            )

        all_detected_keys = set(cat_counts.keys())
        doc_risk = compute_risk_level(all_detected_keys)
        risk_score = _compute_document_risk_score(
            risk_level=doc_risk,
            segment_count=len(segments),
            flagged_count=flagged_count,
            cat_counts=cat_counts,
            cat_max_prob=cat_max_prob,
        )

        detected_categories = [
            DetectedCategorySummary(
                key=key,
                label_tr=LABELS_BY_KEY[key].label_tr,
                tier=LABELS_BY_KEY[key].tier,
                count=cat_counts[key],
                max_probability=round(cat_max_prob[key], 4),
            )
            for key in sorted(
                all_detected_keys,
                key=lambda k: (
                    0 if LABELS_BY_KEY[k].tier == "ozel_nitelikli" else 1,
                    -cat_counts[k],
                    -cat_max_prob[k],
                ),
            )
        ]

        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return AnalyzeDocumentResponse(
            summary=DocumentSummary(
                segment_count=len(segments),
                flagged_segment_count=flagged_count,
                special_segment_count=special_count,
                has_kvkk=flagged_count > 0,
                has_special_category=special_count > 0,
                risk_level=doc_risk,
                risk_score=risk_score,
                detected_categories=detected_categories,
                profile=profile,
                latency_ms=latency_ms,
            ),
            segments=segment_results,
        )

    def get_metadata(self) -> MetadataResponse:
        categories = [
            CategoryMeta(
                id=lbl.id,
                key=lbl.key,
                label_tr=lbl.label_tr,
                tier=lbl.tier,
                article=lbl.article,
                default_threshold=float(self.base_thresholds[lbl.key]),
                description_tr=lbl.description_tr,
            )
            for lbl in LABELS
        ]
        return MetadataResponse(
            model=ModelInfo(
                name=MODEL_NAME,
                quantization=QUANTIZATION,
                size_mib=self.size_mib,
                max_length=MAX_LENGTH,
                benchmark=BenchmarkMetrics(**MODEL_BENCHMARK),
            ),
            profiles=list(PROFILES),
            categories=categories,
        )


def _compute_document_risk_score(
    risk_level: str,
    segment_count: int,
    flagged_count: int,
    cat_counts: dict[str, int],
    cat_max_prob: dict[str, float],
) -> int:
    """Compute a deterministic 0-100 risk score aligned with KVKK risk tiers."""
    if risk_level == "clean" or flagged_count == 0:
        return 0

    flagged_ratio = flagged_count / max(1, segment_count)
    unique_special = [k for k in cat_counts if k in SPECIAL_CATEGORY_KEYS]
    unique_genel = [k for k in cat_counts if k not in SPECIAL_CATEGORY_KEYS]
    max_prob = max(cat_max_prob.values(), default=0.0)

    if risk_level == "critical":
        max_special_prob = max(
            (cat_max_prob[k] for k in unique_special), default=max_prob
        )
        score = (
            75
            + min(len(unique_special), 4) * 5
            + min(len(unique_genel), 5)
            + int(round(max_special_prob * 4))
        )
        return min(100, score)

    if risk_level == "high":
        score = (
            55
            + min(len(unique_genel), 6) * 3
            + int(round(flagged_ratio * 6))
        )
        return min(79, score)

    # medium (1-2 genel categories)
    score = (
        22
        + len(unique_genel) * 10
        + int(round(flagged_ratio * 10))
        + int(round(max_prob * 5))
    )
    return min(54, score)
