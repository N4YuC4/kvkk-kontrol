export type SensitivityProfile = 'optimized' | 'strict' | 'lenient';

export type RiskLevel = 'clean' | 'medium' | 'high' | 'critical';

export type CategoryTier = 'ozel_nitelikli' | 'genel';

export interface CategoryScore {
  id: number;
  key: string;
  label_tr: string;
  tier: CategoryTier;
  probability: number;
  threshold: number;
  detected: boolean;
}

export interface CategoryMeta {
  id: number;
  key: string;
  label_tr: string;
  tier: CategoryTier;
  article: string;
  default_threshold: number;
  description_tr: string;
}

export interface ModelBenchmark {
  micro_f1: number;
  macro_f1: number;
  exact_match: number;
  binary_accuracy: number;
}

export interface ModelInfo {
  name: string;
  quantization: string;
  size_mib: number;
  max_length: number;
  benchmark: ModelBenchmark;
}

export interface MetadataResponse {
  model: ModelInfo;
  profiles: SensitivityProfile[];
  categories: CategoryMeta[];
}

export interface HealthResponse {
  status: string;
  model_loaded: boolean;
  model_name: string;
  quantization: string;
  num_labels: number;
  max_length: number;
}

export interface PredictResponse {
  text: string;
  has_kvkk: boolean;
  has_special_category: boolean;
  risk_level: RiskLevel;
  detected: string[];
  scores: CategoryScore[];
  latency_ms: number;
}

export interface DetectedCategorySummary {
  key: string;
  label_tr: string;
  tier: CategoryTier;
  count: number;
  max_probability: number;
}

export interface DocumentSummary {
  segment_count: number;
  flagged_segment_count: number;
  special_segment_count: number;
  has_kvkk: boolean;
  has_special_category: boolean;
  risk_level: RiskLevel;
  risk_score: number;
  detected_categories: DetectedCategorySummary[];
  profile: SensitivityProfile;
  latency_ms: number;
}

export interface DocumentSegmentResult {
  index: number;
  text: string;
  start: number;
  end: number;
  has_kvkk: boolean;
  has_special_category: boolean;
  risk_level: RiskLevel;
  detected: string[];
  scores: CategoryScore[];
}

export interface AnalyzeDocumentResponse {
  summary: DocumentSummary;
  segments: DocumentSegmentResult[];
}

export interface TextSegment {
  index: number;
  text: string;
  start: number;
  end: number;
}

export type RedactionMode = 'smart' | 'sentence';

export interface RedactionResult {
  redactedText: string;
  redactionCount: number;
  maskedByCategory: Record<string, number>;
}

export interface AuditRecord {
  id: string;
  createdAt: string;
  title: string;
  sourceText: string;
  textPreview: string;
  profile: SensitivityProfile;
  analysis: AnalyzeDocumentResponse;
}

export interface AppSettings {
  profile: SensitivityProfile;
  customThresholds: Record<string, number>;
}

export interface PresetDocument {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  expectedRisk: RiskLevel;
  text: string;
}
