import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Pencil,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PRESET_DOCUMENTS } from '../data/presets';
import type { DocumentViewMode } from '../hooks/useKvkkWorkspace';
import type {
  AnalyzeDocumentResponse,
  DocumentSegmentResult,
  PresetDocument,
  RedactionMode,
  RedactionResult,
  TextSegment,
} from '../types/kvkk';
import { RISK_META_MAP } from './riskStyles';

interface DocumentPaneProps {
  documentTitle: string;
  documentText: string;
  analyzedText: string;
  activePresetId: string | null;
  liveSegments: TextSegment[];
  viewMode: DocumentViewMode;
  hasFreshAnalysis: boolean;
  redactionMode: RedactionMode;
  selectedSegmentIndex: number;
  isAnalyzing: boolean;
  analysis: AnalyzeDocumentResponse | null;
  analysisError: string | null;
  thresholdsDirty: boolean;
  redaction: RedactionResult | null;
  onChangeText: (text: string) => void;
  onSelectPreset: (preset: PresetDocument) => void;
  onUploadFile: (fileName: string, content: string) => void;
  onClearDocument: () => void;
  onChangeViewMode: (mode: DocumentViewMode) => void;
  onChangeRedactionMode: (mode: RedactionMode) => void;
  onSelectSegment: (index: number) => void;
  onRunScan: () => void;
  onCancelScan: () => void;
}

const VIEW_TABS: Array<{ id: DocumentViewMode; label: string; icon: typeof Pencil }> = [
  { id: 'edit', label: 'Metin', icon: Pencil },
  { id: 'xray', label: 'İşaretli Metin', icon: Eye },
  { id: 'redacted', label: 'Maskelenmiş', icon: ShieldAlert },
];

const FALLBACK_CATEGORY_LABELS: Record<string, string> = {
  arac: 'Araç Bilgisi',
  biyometrik: 'Biyometrik Veri',
  ceza_mahkumiyeti: 'Ceza Mahkûmiyeti',
  cinsel_hayat: 'Cinsel Hayat',
  dernek_vakif_sendika: 'Dernek/Vakıf/Sendika',
  din_felsefi_inanc: 'Din/Felsefi İnanç',
  finans: 'Finans Bilgisi',
  fiziksel_mekan_guvenligi: 'Fiziksel Mekân Güvenliği',
  genetik: 'Genetik Veri',
  gorsel_isitsel: 'Görsel/İşitsel Kayıt',
  hukuki_islem: 'Hukuki İşlem',
  iletisim: 'İletişim Bilgisi',
  irk_etnik: 'Irk/Etnik Köken',
  islem_guvenligi: 'İşlem Güvenliği',
  kilik_kiyafet: 'Kılık/Kıyafet',
  kimlik: 'Kimlik Bilgisi',
  lokasyon: 'Lokasyon Bilgisi',
  mesleki_deneyim: 'Mesleki Deneyim',
  musteri_islem: 'Müşteri İşlem',
  ozluk: 'Özlük Bilgisi',
  pazarlama: 'Pazarlama Bilgisi',
  risk_yonetimi: 'Risk Yönetimi',
  saglik: 'Sağlık Bilgisi',
  siyasi_dusunce: 'Siyasi Düşünce',
};

export function DocumentPane({
  documentTitle,
  documentText,
  analyzedText,
  activePresetId,
  liveSegments,
  viewMode,
  hasFreshAnalysis,
  redactionMode,
  selectedSegmentIndex,
  isAnalyzing,
  analysis,
  analysisError,
  thresholdsDirty,
  redaction,
  onChangeText,
  onSelectPreset,
  onUploadFile,
  onClearDocument,
  onChangeViewMode,
  onChangeRedactionMode,
  onSelectSegment,
  onRunScan,
  onCancelScan,
}: DocumentPaneProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const presetMenuRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);

  useEffect(() => {
    if (!presetMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (presetMenuRef.current && !presetMenuRef.current.contains(e.target as Node)) {
        setPresetMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresetMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [presetMenuOpen]);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, string>(Object.entries(FALLBACK_CATEGORY_LABELS));
    if (analysis) {
      for (const cat of analysis.summary.detected_categories) {
        map.set(cat.key, cat.label_tr);
      }
      for (const seg of analysis.segments) {
        for (const score of seg.scores) {
          map.set(score.key, score.label_tr);
        }
      }
    }
    return map;
  }, [analysis]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    const isTxt =
      file.type === 'text/plain' || file.name.toLocaleLowerCase('tr-TR').endsWith('.txt');
    if (!isTxt) {
      setUploadError('Lütfen yalnızca .txt uzantılı metin dosyası yükleyin.');
      return;
    }
    if (file.size > 500_000) {
      setUploadError('Dosya boyutu 500 KB sınırını aşıyor.');
      return;
    }
    const content = await file.text();
    onUploadFile(file.name, content);
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  const handleCopyRedacted = async () => {
    if (!redaction?.redactedText) return;
    try {
      await navigator.clipboard.writeText(redaction.redactedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setUploadError('Panoya kopyalama tarayıcı tarafından engellendi.');
    }
  };

  const handleDownloadRedacted = () => {
    if (!redaction?.redactedText) return;
    const blob = new Blob([redaction.redactedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kvkk-maskelenmis-metin.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const charCount = documentText.length;
  const isOverSingleRequestLimit = charCount > 50000;

  return (
    <section
      aria-label="Belge Girişi ve Tarama Görünümü"
      className="flex flex-col rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] shadow-[0_1px_2px_rgba(20,20,19,0.04)] dark:border-[#2E2D29] dark:bg-[#191917] dark:shadow-none"
    >
      {/* Pane Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E2DC] px-4 py-3 dark:border-[#2E2D29] sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <FileText
            className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#2DD4BF]"
            aria-hidden="true"
          />
          <span className="truncate text-sm font-semibold text-[#141413] dark:text-[#F3F1EC]">
            {documentTitle.trim() ? documentTitle : 'Metin'}
          </span>
        </div>

        {analysis ? (
          <div
            role="tablist"
            aria-label="Belge Görünüm Modu"
            className="inline-flex items-center rounded-lg border border-[#E5E2DC] bg-[#F4F2EC] p-0.5 dark:border-[#2E2D29] dark:bg-[#22221F]"
          >
            {VIEW_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              const isResultTab = tab.id === 'xray' || tab.id === 'redacted';
              const isDisabled = isResultTab && !hasFreshAnalysis;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={isDisabled}
                  title={isDisabled ? 'Güncel metni görmek için tekrar tarayın' : undefined}
                  onClick={() => onChangeViewMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isDisabled
                      ? 'cursor-not-allowed border border-transparent text-[#57534E] opacity-45 dark:text-[#78716C]'
                      : active
                        ? 'border border-[#E5E2DC] bg-[#FFFFFF] text-[#141413] shadow-xs dark:border-[#3E3D37] dark:bg-[#191917] dark:text-[#F3F1EC]'
                        : 'border border-transparent text-[#57534E] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:text-[#F3F1EC]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Stale text or threshold change banner */}
      {analysis && !hasFreshAnalysis ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs text-[#92400E] dark:border-[#92400E] dark:bg-[#451A03]/65 dark:text-[#FCD34D] sm:px-5">
          <span>Metin değişti. Güncel sonuçlar için tekrar tarayın.</span>
          <button
            type="button"
            onClick={onRunScan}
            disabled={isAnalyzing || charCount === 0}
            className="rounded-md bg-[#B45309] px-2.5 py-1 font-medium text-white transition-colors hover:bg-[#92400E] disabled:opacity-50"
          >
            Tekrar Tara
          </button>
        </div>
      ) : thresholdsDirty && analysis ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs text-[#92400E] dark:border-[#92400E] dark:bg-[#451A03]/65 dark:text-[#FCD34D] sm:px-5">
          <span>Tarama ayarları değişti.</span>
          <button
            type="button"
            onClick={onRunScan}
            disabled={isAnalyzing}
            className="rounded-md bg-[#B45309] px-2.5 py-1 font-medium text-white transition-colors hover:bg-[#92400E] disabled:opacity-50"
          >
            Yeniden Tara
          </button>
        </div>
      ) : null}

      {/* MODE 1: EDIT */}
      {viewMode === 'edit' ? (
        <div className="flex flex-1 flex-col gap-3.5 p-4 sm:p-5">
          {/* Compact Toolbar: Upload, Secondary Sample Dropdown, Clear */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,text/plain"
                onChange={handleFileInput}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DC] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:border-[#0F766E]/40 hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC] dark:hover:border-[#3E3D37] dark:hover:bg-[#2A2925]"
              >
                <FileUp
                  className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]"
                  aria-hidden="true"
                />
                <span>.txt Yükle</span>
              </button>

              <div ref={presetMenuRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={presetMenuOpen}
                  onClick={() => setPresetMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md border border-transparent px-2.5 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#F4F2EC] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:bg-[#22221F] dark:hover:text-[#F3F1EC]"
                >
                  <span>Örnek dene</span>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {presetMenuOpen ? (
                  <div
                    role="menu"
                    aria-label="Örnek metinler"
                    className="absolute left-0 top-full z-20 mt-1 w-72 rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] p-1.5 shadow-lg dark:border-[#2E2D29] dark:bg-[#191917]"
                  >
                    {PRESET_DOCUMENTS.map((preset) => {
                      const isSelected = activePresetId === preset.id;
                      const riskMeta = RISK_META_MAP[preset.expectedRisk];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onSelectPreset(preset);
                            setPresetMenuOpen(false);
                          }}
                          className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            isSelected
                              ? 'bg-[#0F766E]/8 text-[#0F766E] dark:bg-[#2DD4BF]/12 dark:text-[#2DD4BF]'
                              : 'text-[#141413] hover:bg-[#FAF9F6] dark:text-[#F3F1EC] dark:hover:bg-[#22221F]'
                          }`}
                        >
                          <span
                            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${riskMeta.dotClass}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold">{preset.title}</div>
                            <div className="truncate text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                              {preset.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </div>

            {documentText.length > 0 || documentTitle.length > 0 || analysis ? (
              <button
                type="button"
                onClick={onClearDocument}
                className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#F4F2EC] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:bg-[#22221F] dark:hover:text-[#F3F1EC]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Temizle</span>
              </button>
            ) : null}
          </div>

          {/* Dropzone + Textarea */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`relative flex flex-1 flex-col rounded-xl border transition-colors ${
              isDragging
                ? 'border-[#0F766E] bg-[#0F766E]/5 ring-2 ring-[#0F766E]/20 dark:border-[#2DD4BF] dark:bg-[#2DD4BF]/8'
                : 'border-[#E5E2DC] bg-[#FAF9F6]/60 focus-within:border-[#0F766E] focus-within:bg-[#FFFFFF] dark:border-[#2E2D29] dark:bg-[#111110]/70 dark:focus-within:border-[#2DD4BF] dark:focus-within:bg-[#191917]'
            }`}
          >
            <label htmlFor="kvkk-document-textarea" className="sr-only">
              Kontrol edilecek metin
            </label>
            <textarea
              id="kvkk-document-textarea"
              value={documentText}
              onChange={(e) => onChangeText(e.target.value)}
              rows={15}
              placeholder="Kontrol etmek istediğiniz metni yapıştırın veya .txt dosyası sürükleyin…"
              className="min-h-[340px] w-full flex-1 resize-y rounded-xl bg-transparent p-4 text-[15px] leading-[1.7] text-[#141413] placeholder:text-[#78716C] focus:outline-none dark:text-[#F3F1EC] dark:placeholder:text-[#78716C]"
            />
            {isDragging ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-[#FAF9F6]/90 dark:bg-[#111110]/90">
                <p className="text-sm font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  .txt dosyasını buraya bırakın
                </p>
              </div>
            ) : null}
          </div>

          {uploadError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C] dark:border-[#991B1B] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{uploadError}</span>
            </div>
          ) : null}

          {analysisError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs text-[#B91C1C] dark:border-[#991B1B] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{analysisError}</span>
            </div>
          ) : null}

          {/* Stats & Primary CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DC] pt-3 dark:border-[#2E2D29]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              <span className="tabular-nums font-mono">{liveSegments.length} cümle</span>
              <span className="tabular-nums font-mono">
                {charCount.toLocaleString('tr-TR')} karakter
              </span>
              {isOverSingleRequestLimit ? (
                <span className="rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[11px] font-medium text-[#B45309] dark:bg-[#451A03]/65 dark:text-[#FCD34D]">
                  Uzun metin · parça parça taranır
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              {isAnalyzing ? (
                <button
                  type="button"
                  onClick={onCancelScan}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#FFFFFF] px-3 py-2.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F4F2EC] hover:text-[#141413] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#A8A29E] dark:hover:bg-[#2A2925] dark:hover:text-[#F3F1EC]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>İptal</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={onRunScan}
                disabled={isAnalyzing || charCount === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#115E59] active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Taranıyor…</span>
                  </>
                ) : (
                  <>
                    <ScanSearch className="h-4 w-4" aria-hidden="true" />
                    <span>Metni Tara</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* MODE 2: HIGHLIGHTED VIEW */}
      {viewMode === 'xray' && analysis ? (
        <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
          {/* Legend + Edit shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 dark:border-[#2E2D29] dark:bg-[#22221F]">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#57534E] dark:text-[#A8A29E]">
                <span className="h-2.5 w-2.5 rounded-xs border border-[#BBF7D0] bg-[#ECFDF5] dark:border-[#166534] dark:bg-[#052E16]/70" />
                Temiz
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#92400E] dark:text-[#FCD34D]">
                <span className="h-2.5 w-2.5 rounded-xs border border-[#F59E0B] bg-[#FEF3C7] dark:border-[#D97706] dark:bg-[#451A03]/65" />
                Kişisel veri
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#B91C1C] dark:text-[#FCA5A5]">
                <span className="h-2.5 w-2.5 rounded-xs border border-[#DC2626] bg-[#FEE2E2] dark:border-[#EF4444] dark:bg-[#450A0A]/70" />
                Özel nitelikli
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden text-[11px] text-[#57534E] dark:text-[#A8A29E] sm:inline">
                Detay için cümleye tıklayın
              </span>
              <button
                type="button"
                onClick={() => onChangeViewMode('edit')}
                className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DC] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#141413] transition-colors hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#F3F1EC] dark:hover:bg-[#2A2925]"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>Düzenle</span>
              </button>
            </div>
          </div>

          {/* Highlighted Document Surface */}
          <div className="min-h-[380px] rounded-xl border border-[#E5E2DC] bg-[#FAF9F6]/50 p-5 text-[16px] leading-[1.85] text-[#141413] dark:border-[#2E2D29] dark:bg-[#111110]/70 dark:text-[#F3F1EC]">
            <HighlightedDocumentBody
              sourceText={analyzedText || documentText}
              segments={analysis.segments}
              selectedSegmentIndex={selectedSegmentIndex}
              onSelectSegment={onSelectSegment}
            />
          </div>

          {/* Quick sentence navigator strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DC] pt-3 text-xs text-[#57534E] dark:border-[#2E2D29] dark:text-[#A8A29E]">
            <span className="tabular-nums">
              Cümle{' '}
              <strong className="text-[#141413] dark:text-[#F3F1EC]">
                {selectedSegmentIndex + 1}
              </strong>{' '}
              / {analysis.segments.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={selectedSegmentIndex <= 0}
                onClick={() => onSelectSegment(Math.max(0, selectedSegmentIndex - 1))}
                className="rounded-md border border-[#E5E2DC] bg-[#FFFFFF] px-2.5 py-1 font-medium text-[#141413] hover:bg-[#F4F2EC] disabled:opacity-40 dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC] dark:hover:bg-[#2A2925]"
              >
                Önceki
              </button>
              <button
                type="button"
                disabled={selectedSegmentIndex >= analysis.segments.length - 1}
                onClick={() =>
                  onSelectSegment(
                    Math.min(analysis.segments.length - 1, selectedSegmentIndex + 1),
                  )
                }
                className="rounded-md border border-[#E5E2DC] bg-[#FFFFFF] px-2.5 py-1 font-medium text-[#141413] hover:bg-[#F4F2EC] disabled:opacity-40 dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC] dark:hover:bg-[#2A2925]"
              >
                Sonraki
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* MODE 3: REDACTED OUTPUT */}
      {viewMode === 'redacted' && analysis && redaction ? (
        <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2.5 dark:border-[#2E2D29] dark:bg-[#22221F]">
            <div
              role="radiogroup"
              aria-label="Maskeleme Modu"
              className="inline-flex items-center rounded-lg border border-[#E5E2DC] bg-[#FFFFFF] p-0.5 dark:border-[#2E2D29] dark:bg-[#191917]"
            >
              <button
                type="button"
                role="radio"
                aria-checked={redactionMode === 'smart'}
                onClick={() => onChangeRedactionMode('smart')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  redactionMode === 'smart'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#57534E] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:text-[#F3F1EC]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sadece verileri gizle</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={redactionMode === 'sentence'}
                onClick={() => onChangeRedactionMode('sentence')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  redactionMode === 'sentence'
                    ? 'bg-[#0F766E] text-white'
                    : 'text-[#57534E] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:text-[#F3F1EC]'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Riskli cümleleri gizle</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyRedacted}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#F3F1EC] dark:hover:bg-[#2A2925]"
              >
                {copied ? (
                  <>
                    <Check
                      className="h-3.5 w-3.5 text-[#15803D] dark:text-[#4ADE80]"
                      aria-hidden="true"
                    />
                    <span className="text-[#15803D] dark:text-[#4ADE80]">Kopyalandı</span>
                  </>
                ) : (
                  <>
                    <Copy
                      className="h-3.5 w-3.5 text-[#57534E] dark:text-[#A8A29E]"
                      aria-hidden="true"
                    />
                    <span>Kopyala</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadRedacted}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#F3F1EC] dark:hover:bg-[#2A2925]"
              >
                <Download
                  className="h-3.5 w-3.5 text-[#57534E] dark:text-[#A8A29E]"
                  aria-hidden="true"
                />
                <span>.txt İndir</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="tabular-nums rounded-md border border-[#E5E2DC] bg-[#F4F2EC] px-2.5 py-1 font-medium text-[#141413] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC]">
              <strong>{redaction.redactionCount}</strong> alan gizlendi
            </span>
            {Object.entries(redaction.maskedByCategory).map(([cat, count]) => (
              <span
                key={cat}
                className="tabular-nums rounded-md border border-[#E5E2DC] bg-[#FFFFFF] px-2 py-1 text-[11px] font-medium text-[#57534E] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#A8A29E]"
              >
                {categoryLabelMap.get(cat) ?? cat}: {count}
              </span>
            ))}
          </div>

          <pre className="min-h-[340px] whitespace-pre-wrap break-words rounded-xl border border-[#E5E2DC] bg-[#FAF9F6] p-5 font-mono text-[13.5px] leading-[1.75] text-[#141413] dark:border-[#2E2D29] dark:bg-[#111110] dark:text-[#F3F1EC]">
            {redaction.redactedText}
          </pre>
        </div>
      ) : null}
    </section>
  );
}

interface HighlightedDocumentBodyProps {
  sourceText: string;
  segments: DocumentSegmentResult[];
  selectedSegmentIndex: number;
  onSelectSegment: (index: number) => void;
}

function HighlightedDocumentBody({
  sourceText,
  segments,
  selectedSegmentIndex,
  onSelectSegment,
}: HighlightedDocumentBodyProps) {
  if (segments.length === 0) {
    return (
      <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">İncelenecek metin bulunamadı.</p>
    );
  }

  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const seg of sorted) {
    if (seg.start < cursor || seg.end > sourceText.length) {
      continue;
    }

    if (seg.start > cursor) {
      nodes.push(
        <span key={`gap-${cursor}`} className="whitespace-pre-wrap">
          {sourceText.slice(cursor, seg.start)}
        </span>,
      );
    }

    const slice = sourceText.slice(seg.start, seg.end);
    const isSelected = seg.index === selectedSegmentIndex;
    const isSpecial = seg.has_special_category;
    const isFlagged = seg.has_kvkk || seg.detected.length > 0;

    let toneClass =
      'rounded-sm px-0.5 py-0.5 transition-colors hover:bg-[#E5E2DC]/60 dark:hover:bg-[#22221F]';
    if (isSpecial) {
      toneClass =
        'rounded-sm bg-[#FEE2E2]/80 px-1 py-0.5 text-[#7F1D1D] border-b-2 border-[#DC2626] hover:bg-[#FECACA]/85 transition-colors dark:bg-[#450A0A]/60 dark:text-[#FECACA] dark:border-[#EF4444] dark:hover:bg-[#450A0A]/85';
    } else if (isFlagged) {
      toneClass =
        'rounded-sm bg-[#FEF3C7]/85 px-1 py-0.5 text-[#78350F] border-b-2 border-[#D97706] hover:bg-[#FDE68A]/85 transition-colors dark:bg-[#451A03]/55 dark:text-[#FDE68A] dark:border-[#D97706] dark:hover:bg-[#451A03]/80';
    }

    const selectedClass = isSelected
      ? ' ring-2 ring-[#0F766E] ring-offset-1 ring-offset-[#FAF9F6] dark:ring-[#2DD4BF] dark:ring-offset-[#111110]'
      : '';

    const labelSummary =
      seg.detected.length > 0
        ? seg.scores
            .filter((s) => s.detected)
            .slice(0, 2)
            .map((s) => s.label_tr)
            .join(', ')
        : null;

    nodes.push(
      <span
        key={`seg-${seg.index}`}
        role="button"
        tabIndex={0}
        aria-pressed={isSelected}
        onClick={() => onSelectSegment(seg.index)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectSegment(seg.index);
          }
        }}
        className={`cursor-pointer whitespace-pre-wrap ${toneClass}${selectedClass}`}
      >
        {slice}
        {isFlagged && labelSummary ? (
          <span
            className={`ml-1.5 inline-flex items-center rounded px-1.5 py-0.5 align-middle text-[11px] font-semibold leading-none ${
              isSpecial
                ? 'bg-[#B91C1C] text-white dark:bg-[#DC2626]'
                : 'bg-[#B45309] text-white dark:bg-[#D97706]'
            }`}
          >
            {labelSummary}
            {seg.detected.length > 2 ? ` +${seg.detected.length - 2}` : ''}
          </span>
        ) : null}
      </span>,
    );

    cursor = seg.end;
  }

  if (cursor < sourceText.length) {
    nodes.push(
      <span key={`tail-${cursor}`} className="whitespace-pre-wrap">
        {sourceText.slice(cursor)}
      </span>,
    );
  }

  return <div className="whitespace-pre-wrap">{nodes}</div>;
}
