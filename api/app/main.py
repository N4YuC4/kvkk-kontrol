"""FastAPI entrypoint for the KVKK X-Ray ONNX INT8 inference service."""

from __future__ import annotations

from functools import lru_cache

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .inference import MAX_LENGTH, MODEL_NAME, QUANTIZATION, KVKKClassifier
from .labels import LABELS
from .schemas import (
    AnalyzeDocumentRequest,
    AnalyzeDocumentResponse,
    BatchPredictRequest,
    BatchPredictResponse,
    HealthResponse,
    MetadataResponse,
    PredictRequest,
    PredictResponse,
)

app = FastAPI(
    title="KVKK X-Ray Inference API",
    version="1.0.0",
    description="24-label Turkish KVKK personal data classifier powered by DistilBERT INT8 ONNX.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def get_classifier() -> KVKKClassifier:
    """Lazily initialize and cache the ONNX Runtime inference engine."""
    return KVKKClassifier()


# Warm up classifier at module import so cold starts load the model once.
_classifier = get_classifier()


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    clf = get_classifier()
    return HealthResponse(
        status="ok",
        model_loaded=clf.session is not None,
        model_name=MODEL_NAME,
        quantization=QUANTIZATION,
        num_labels=len(LABELS),
        max_length=MAX_LENGTH,
    )


@app.get("/metadata", response_model=MetadataResponse)
def metadata() -> MetadataResponse:
    return get_classifier().get_metadata()


@app.post("/predict", response_model=PredictResponse)
def predict(payload: PredictRequest) -> PredictResponse:
    return get_classifier().predict_one(
        text=payload.text,
        profile=payload.profile,
        custom_thresholds=payload.thresholds,
    )


@app.post("/predict/batch", response_model=BatchPredictResponse)
def predict_batch(payload: BatchPredictRequest) -> BatchPredictResponse:
    results, total_latency_ms = get_classifier().predict_batch(
        texts=payload.texts,
        profile=payload.profile,
        custom_thresholds=payload.thresholds,
    )
    return BatchPredictResponse(results=results, total_latency_ms=total_latency_ms)


@app.post("/analyze-document", response_model=AnalyzeDocumentResponse)
def analyze_document(payload: AnalyzeDocumentRequest) -> AnalyzeDocumentResponse:
    return get_classifier().analyze_document(
        text=payload.text,
        profile=payload.profile,
        custom_thresholds=payload.thresholds,
    )
