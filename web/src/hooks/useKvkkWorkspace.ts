import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { redactDocument } from '../lib/redactor';
import { segmentTurkishText } from '../lib/segmenter';
import {
  clearVault,
  deleteAuditRecord,
  exportReportJson,
  exportReportMarkdown,
  loadSettings,
  loadVault,
  saveAuditRecord,
  saveSettings,
} from '../lib/storage';
import { checkHealth, fetchMetadata, analyzeDocument, KvkkApiError } from '../services/kvkkApi';
import type {
  AnalyzeDocumentResponse,
  AppSettings,
  AuditRecord,
  DocumentSegmentResult,
  HealthResponse,
  MetadataResponse,
  PresetDocument,
  RedactionMode,
  SensitivityProfile,
} from '../types/kvkk';

export type ApiConnectionState = 'checking' | 'online' | 'cold_start' | 'offline';
export type DocumentViewMode = 'edit' | 'xray' | 'redacted';

export function computeProfileBaselineThreshold(
  defaultThreshold: number,
  profile: SensitivityProfile,
): number {
  if (profile === 'strict') {
    return Math.round(Math.max(0.15, defaultThreshold - 0.15) * 100) / 100;
  }
  if (profile === 'lenient') {
    return Math.round(Math.min(0.9, defaultThreshold + 0.15) * 100) / 100;
  }
  return Math.round(defaultThreshold * 100) / 100;
}

function pickInitialSegmentIndex(analysis: AnalyzeDocumentResponse): number {
  if (analysis.segments.length === 0) return 0;
  const firstSpecial = analysis.segments.findIndex((s) => s.has_special_category);
  if (firstSpecial >= 0) return firstSpecial;
  const firstFlagged = analysis.segments.findIndex((s) => s.has_kvkk || s.detected.length > 0);
  if (firstFlagged >= 0) return firstFlagged;
  return 0;
}

export function useKvkkWorkspace() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [vault, setVault] = useState<AuditRecord[]>(() => loadVault());

  const [documentTitle, setDocumentTitle] = useState<string>('');
  const [documentText, setDocumentText] = useState<string>('');
  const [analyzedText, setAnalyzedText] = useState<string>('');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<DocumentViewMode>('edit');
  const [redactionMode, setRedactionMode] = useState<RedactionMode>('smart');
  const [selectedSegmentIndex, setSelectedSegmentIndex] = useState<number>(0);

  const [apiState, setApiState] = useState<ApiConnectionState>('checking');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metadata, setMetadata] = useState<MetadataResponse | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysis, setAnalysis] = useState<AnalyzeDocumentResponse | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [thresholdsDirty, setThresholdsDirty] = useState<boolean>(false);

  const scanAbortRef = useRef<AbortController | null>(null);

  const deferredText = useDeferredValue(documentText);
  const liveSegments = useMemo(() => segmentTurkishText(deferredText), [deferredText]);

  const refreshApiStatus = useCallback(async () => {
    setApiState('checking');
    const coldTimer = window.setTimeout(() => {
      setApiState((prev) => (prev === 'checking' ? 'cold_start' : prev));
    }, 2200);

    try {
      const [healthRes, metaRes] = await Promise.all([
        checkHealth({ timeoutMs: 25000, retries: 1 }),
        fetchMetadata({ timeoutMs: 25000, retries: 1 }),
      ]);
      setHealth(healthRes);
      setMetadata(metaRes);
      setApiState(healthRes.model_loaded ? 'online' : 'cold_start');
    } catch {
      setApiState('offline');
    } finally {
      window.clearTimeout(coldTimer);
    }
  }, []);

  useEffect(() => {
    void refreshApiStatus();
    return () => {
      scanAbortRef.current?.abort();
    };
  }, [refreshApiStatus]);

  const updateProfile = useCallback((profile: SensitivityProfile) => {
    setSettings((prev) => {
      const next = saveSettings({ ...prev, profile });
      return next;
    });
    setThresholdsDirty((prev) => (analysis ? true : prev));
  }, [analysis]);

  const updateCustomThreshold = useCallback((categoryKey: string, value: number) => {
    const clamped = Math.round(Math.min(0.95, Math.max(0.05, value)) * 100) / 100;
    setSettings((prev) =>
      saveSettings({
        ...prev,
        customThresholds: {
          ...prev.customThresholds,
          [categoryKey]: clamped,
        },
      }),
    );
    setThresholdsDirty((prev) => (analysis ? true : prev));
  }, [analysis]);

  const resetCustomThreshold = useCallback((categoryKey: string) => {
    setSettings((prev) => {
      const nextThresholds = { ...prev.customThresholds };
      delete nextThresholds[categoryKey];
      return saveSettings({ ...prev, customThresholds: nextThresholds });
    });
    setThresholdsDirty((prev) => (analysis ? true : prev));
  }, [analysis]);

  const resetAllThresholds = useCallback(() => {
    setSettings((prev) => saveSettings({ ...prev, customThresholds: {} }));
    setThresholdsDirty((prev) => (analysis ? true : prev));
  }, [analysis]);

  const loadPreset = useCallback((preset: PresetDocument) => {
    setDocumentTitle(preset.title);
    setDocumentText(preset.text);
    setActivePresetId(preset.id);
    setAnalysis(null);
    setAnalyzedText('');
    setAnalysisError(null);
    setThresholdsDirty(false);
    setSelectedSegmentIndex(0);
    setViewMode('edit');
  }, []);

  const updateText = useCallback(
    (nextText: string) => {
      setDocumentText(nextText);
      setActivePresetId(null);
      setAnalysisError(null);
      if (nextText !== analyzedText && viewMode !== 'edit') {
        setViewMode('edit');
      }
    },
    [analyzedText, viewMode],
  );

  const loadUploadedFile = useCallback((fileName: string, content: string) => {
    const cleanTitle = fileName.replace(/\.txt$/i, '').trim() || 'Yüklenen Belge';
    setDocumentTitle(cleanTitle);
    setDocumentText(content);
    setActivePresetId(null);
    setAnalysis(null);
    setAnalyzedText('');
    setAnalysisError(null);
    setThresholdsDirty(false);
    setSelectedSegmentIndex(0);
    setViewMode('edit');
  }, []);

  const clearDocument = useCallback(() => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    setIsAnalyzing(false);
    setDocumentTitle('');
    setDocumentText('');
    setAnalyzedText('');
    setAnalysis(null);
    setActivePresetId(null);
    setAnalysisError(null);
    setThresholdsDirty(false);
    setSelectedSegmentIndex(0);
    setViewMode('edit');
  }, []);

  const cancelScan = useCallback(() => {
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    setIsAnalyzing(false);
  }, []);

  const runScan = useCallback(async () => {
    const trimmed = documentText.trim();
    if (!trimmed) {
      setAnalysisError('Taramak için metin girin veya bir .txt dosyası yükleyin.');
      return;
    }

    const effectiveTitle = deriveDocumentTitle(documentTitle, documentText);
    if (!documentTitle.trim()) {
      setDocumentTitle(effectiveTitle);
    }

    scanAbortRef.current?.abort();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setIsAnalyzing(true);
    setAnalysisError(null);

    const customOverrides =
      Object.keys(settings.customThresholds).length > 0 ? settings.customThresholds : undefined;

    try {
      const result = await analyzeDocument(
        {
          text: documentText,
          profile: settings.profile,
          thresholds: customOverrides,
        },
        {
          signal: controller.signal,
          timeoutMs: 45000,
          retries: 2,
        },
      );

      setAnalysis(result);
      setAnalyzedText(documentText);
      setThresholdsDirty(false);
      setSelectedSegmentIndex(pickInitialSegmentIndex(result));
      setViewMode('xray');
      setApiState('online');

      const nextVault = saveAuditRecord({
        title: effectiveTitle,
        sourceText: documentText,
        profile: settings.profile,
        analysis: result,
      });
      setVault(nextVault);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      const message =
        err instanceof KvkkApiError
          ? err.message
          : 'KVKK analizi sırasında beklenmeyen bir hata oluştu.';
      setAnalysisError(message);
    } finally {
      if (scanAbortRef.current === controller) {
        scanAbortRef.current = null;
        setIsAnalyzing(false);
      }
    }
  }, [documentText, documentTitle, settings.customThresholds, settings.profile]);

  const restoreAuditRecord = useCallback((record: AuditRecord) => {
    setDocumentTitle(record.title);
    setDocumentText(record.sourceText);
    setAnalyzedText(record.sourceText);
    setAnalysis(record.analysis);
    setActivePresetId(null);
    setAnalysisError(null);
    setThresholdsDirty(false);
    setSelectedSegmentIndex(pickInitialSegmentIndex(record.analysis));
    setViewMode('xray');
  }, []);

  const removeAuditRecord = useCallback((id: string) => {
    setVault(deleteAuditRecord(id));
  }, []);

  const wipeVault = useCallback(() => {
    clearVault();
    setVault([]);
  }, []);

  const hasFreshAnalysis = Boolean(analysis && analyzedText === documentText);

  const changeViewMode = useCallback(
    (mode: DocumentViewMode) => {
      if ((mode === 'xray' || mode === 'redacted') && !hasFreshAnalysis) {
        return;
      }
      setViewMode(mode);
    },
    [hasFreshAnalysis],
  );

  const selectedSegment: DocumentSegmentResult | null = useMemo(() => {
    if (!analysis || analysis.segments.length === 0) return null;
    return (
      analysis.segments[selectedSegmentIndex] ??
      analysis.segments[0] ??
      null
    );
  }, [analysis, selectedSegmentIndex]);

  const redaction = useMemo(() => {
    if (!analysis) return null;
    return redactDocument(analysis, analyzedText || documentText, redactionMode);
  }, [analysis, analyzedText, documentText, redactionMode]);

  const downloadJsonReport = useCallback(() => {
    if (!analysis) return;
    const content = exportReportJson(
      analysis,
      analyzedText || documentText,
      documentTitle.trim() || 'KVKK Doküman Analizi',
    );
    triggerFileDownload(content, `${slugifyTitle(documentTitle)}-kvkk-rapor.json`, 'application/json');
  }, [analysis, analyzedText, documentText, documentTitle]);

  const downloadMarkdownReport = useCallback(() => {
    if (!analysis) return;
    const content = exportReportMarkdown(
      analysis,
      analyzedText || documentText,
      documentTitle.trim() || 'KVKK Doküman Analizi',
    );
    triggerFileDownload(content, `${slugifyTitle(documentTitle)}-kvkk-rapor.md`, 'text/markdown');
  }, [analysis, analyzedText, documentText, documentTitle]);

  const jumpToCategorySegment = useCallback(
    (categoryKey: string) => {
      if (!analysis) return;
      const idx = analysis.segments.findIndex(
        (seg) =>
          seg.detected.includes(categoryKey) ||
          seg.scores.some((s) => s.key === categoryKey && s.detected),
      );
      if (idx >= 0) {
        setSelectedSegmentIndex(idx);
        setViewMode('xray');
      }
    },
    [analysis],
  );

  return {
    settings,
    vault,
    documentTitle,
    setDocumentTitle,
    documentText,
    analyzedText,
    activePresetId,
    liveSegments,
    viewMode,
    hasFreshAnalysis,
    setViewMode: changeViewMode,
    redactionMode,
    setRedactionMode,
    selectedSegmentIndex,
    setSelectedSegmentIndex,
    selectedSegment,
    apiState,
    health,
    metadata,
    refreshApiStatus,
    isAnalyzing,
    analysis,
    analysisError,
    thresholdsDirty,
    redaction,
    updateProfile,
    updateCustomThreshold,
    resetCustomThreshold,
    resetAllThresholds,
    loadPreset,
    updateText,
    loadUploadedFile,
    clearDocument,
    runScan,
    cancelScan,
    restoreAuditRecord,
    removeAuditRecord,
    wipeVault,
    downloadJsonReport,
    downloadMarkdownReport,
    jumpToCategorySegment,
  };
}

function deriveDocumentTitle(explicitTitle: string, text: string): string {
  const trimmedTitle = explicitTitle.trim();
  if (trimmedTitle) return trimmedTitle;

  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .find((line) => line.length > 0);

  if (!firstLine) return 'Adsız Belge';
  if (firstLine.length <= 50) return firstLine;
  return `${firstLine.slice(0, 49).trimEnd()}…`;
}

function slugifyTitle(title: string): string {
  const cleaned = title
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'kvkk-dokuman';
}

function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
