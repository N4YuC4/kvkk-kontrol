import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileCode2,
  FileText,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type {
  AnalyzeDocumentResponse,
  CategoryScore,
  DocumentSegmentResult,
} from '../types/kvkk';
import { PROFILE_META_MAP, RISK_META_MAP } from './riskStyles';

interface RiskInspectorPaneProps {
  analysis: AnalyzeDocumentResponse | null;
  selectedSegment: DocumentSegmentResult | null;
  isAnalyzing: boolean;
  onJumpToCategory: (categoryKey: string) => void;
  onDownloadJson: () => void;
  onDownloadMarkdown: () => void;
}

export function RiskInspectorPane({
  analysis,
  selectedSegment,
  isAnalyzing,
  onJumpToCategory,
  onDownloadJson,
  onDownloadMarkdown,
}: RiskInspectorPaneProps) {
  const [scoresExpanded, setScoresExpanded] = useState(false);
  const [showAllScores, setShowAllScores] = useState(false);

  const rankedScores = useMemo<CategoryScore[]>(() => {
    if (!selectedSegment) return [];
    return [...selectedSegment.scores].sort((a, b) => {
      if (a.detected !== b.detected) return a.detected ? -1 : 1;
      return b.probability - a.probability;
    });
  }, [selectedSegment]);

  const detectedScores = useMemo(
    () => rankedScores.filter((s) => s.detected),
    [rankedScores],
  );

  const visibleAdvancedScores = useMemo(() => {
    if (showAllScores) return rankedScores;
    return rankedScores.slice(0, Math.max(8, detectedScores.length));
  }, [rankedScores, showAllScores, detectedScores.length]);

  if (!analysis) {
    return (
      <aside aria-label="Tarama Sonuçları" className="flex flex-col gap-4">
        <div className="rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] dark:border-[#2E2D29] dark:bg-[#191917] dark:shadow-none">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-serif text-2xl tracking-tight text-[#141413] dark:text-[#F3F1EC]">
              Sonuçlar burada görünür
            </h2>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] text-[#0F766E] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#2DD4BF]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>

          <p className="mt-2.5 text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
            Metninizi yapıştırın veya bir{' '}
            <code className="font-mono text-xs text-[#141413] dark:text-[#F3F1EC]">.txt</code>{' '}
            dosyası yükleyip{' '}
            <strong className="font-semibold text-[#141413] dark:text-[#F3F1EC]">Metni Tara</strong>{' '}
            butonuna basın. Kişisel veri geçen cümleler işaretlenir, isterseniz tek tıkla
            gizleyebilirsiniz.
          </p>

          <ul className="mt-5 space-y-3 border-t border-[#E5E2DC] pt-4 text-sm dark:border-[#2E2D29]">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FFFBEB] text-[#B45309] dark:bg-[#451A03]/70 dark:text-[#FCD34D]">
                <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="text-[#57534E] dark:text-[#A8A29E]">
                <strong className="font-medium text-[#141413] dark:text-[#F3F1EC]">
                  Kişisel veri:
                </strong>{' '}
                Ad, TCKN, telefon, IBAN, adres vb.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FEF2F2] text-[#B91C1C] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="text-[#57534E] dark:text-[#A8A29E]">
                <strong className="font-medium text-[#141413] dark:text-[#F3F1EC]">
                  Özel nitelikli veri:
                </strong>{' '}
                Sağlık, adli sicil vb. ek koruma gerektiren bilgiler
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#ECFDF5] text-[#15803D] dark:bg-[#052E16]/70 dark:text-[#86EFAC]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="text-[#57534E] dark:text-[#A8A29E]">
                <strong className="font-medium text-[#141413] dark:text-[#F3F1EC]">
                  Tek tıkla maskeleme:
                </strong>{' '}
                Paylaşmadan önce hassas alanları gizleme
              </span>
            </li>
          </ul>
        </div>
      </aside>
    );
  }

  const { summary } = analysis;
  const riskMeta = RISK_META_MAP[summary.risk_level];
  const showNonDefaultProfile = summary.profile !== 'optimized';
  const profileLabel = PROFILE_META_MAP[summary.profile]?.label ?? summary.profile;

  return (
    <aside
      aria-label="Tarama Sonuçları"
      className={`flex flex-col gap-4 transition-opacity ${isAnalyzing ? 'opacity-65' : 'opacity-100'}`}
    >
      {/* Overall Document Risk Card */}
      <div className="rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] dark:border-[#2E2D29] dark:bg-[#191917] dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${riskMeta.badgeClass}`}
              >
                <span className={`h-2 w-2 rounded-full ${riskMeta.dotClass}`} aria-hidden="true" />
                <span>{riskMeta.label}</span>
              </span>
              {showNonDefaultProfile ? (
                <span className="rounded-md border border-[#E5E2DC] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium text-[#57534E] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#A8A29E]">
                  Hassasiyet: {profileLabel}
                </span>
              ) : null}
            </div>
            <h2 className="mt-2 text-base font-semibold text-[#141413] dark:text-[#F3F1EC]">
              Tarama Özeti
            </h2>
          </div>

          <div className="text-right">
            <div className="tabular-nums font-serif text-4xl leading-none text-[#141413] dark:text-[#F3F1EC]">
              {summary.risk_score}
              <span className="ml-0.5 font-sans text-sm font-medium text-[#57534E] dark:text-[#A8A29E]">
                /100
              </span>
            </div>
          </div>
        </div>

        {/* Score Meter */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F4F2EC] dark:bg-[#22221F]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${riskMeta.barClass}`}
            style={{ width: `${Math.max(summary.risk_score, summary.has_kvkk ? 4 : 0)}%` }}
          />
        </div>

        {/* Compact Stats Grid */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 dark:border-[#2E2D29] dark:bg-[#22221F]">
            <div className="text-[11px] text-[#57534E] dark:text-[#A8A29E]">Cümle</div>
            <div className="tabular-nums font-mono text-base font-semibold text-[#141413] dark:text-[#F3F1EC]">
              {summary.segment_count}
            </div>
          </div>
          <div className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 dark:border-[#2E2D29] dark:bg-[#22221F]">
            <div className="text-[11px] text-[#57534E] dark:text-[#A8A29E]">Riskli Cümle</div>
            <div className="tabular-nums font-mono text-base font-semibold text-[#141413] dark:text-[#F3F1EC]">
              {summary.flagged_segment_count}
            </div>
          </div>
          <div
            className={`rounded-lg border px-3 py-2 ${
              summary.special_segment_count > 0
                ? 'border-[#FECACA] bg-[#FEF2F2] dark:border-[#991B1B] dark:bg-[#450A0A]/70'
                : 'border-[#E5E2DC] bg-[#FAF9F6] dark:border-[#2E2D29] dark:bg-[#22221F]'
            }`}
          >
            <div
              className={`text-[11px] ${
                summary.special_segment_count > 0
                  ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                  : 'text-[#57534E] dark:text-[#A8A29E]'
              }`}
            >
              Özel Nitelikli
            </div>
            <div
              className={`tabular-nums font-mono text-base font-semibold ${
                summary.special_segment_count > 0
                  ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
                  : 'text-[#141413] dark:text-[#F3F1EC]'
              }`}
            >
              {summary.special_segment_count}
            </div>
          </div>
        </div>

        {/* Special Category Warning */}
        {summary.has_special_category ? (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B] dark:border-[#991B1B] dark:bg-[#450A0A]/65 dark:text-[#FCA5A5]"
          >
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#F87171]"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-[#7F1D1D] dark:text-[#FECACA]">
                Özel nitelikli kişisel veri tespit edildi
              </p>
              <p className="mt-0.5 leading-relaxed">
                Bu metinde sağlık, adli sicil, biyometrik veya ek koruma gerektiren bilgiler
                bulundu. Paylaşmadan önce yasal dayanak ve açık rıza kontrolü yapılmalıdır.
              </p>
            </div>
          </div>
        ) : null}

        {/* Detected Category Chips */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
              Bulunan Veri Türleri ({summary.detected_categories.length})
            </span>
            {summary.detected_categories.length > 0 ? (
              <span className="text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                Cümleye gitmek için tıklayın
              </span>
            ) : null}
          </div>

          {summary.detected_categories.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#ECFDF5] px-3 py-2 text-xs font-medium text-[#15803D] dark:border-[#166534] dark:bg-[#052E16]/70 dark:text-[#86EFAC]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Bu metinde kişisel veri tespit edilmedi.</span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {summary.detected_categories.map((cat) => {
                const isSpecial = cat.tier === 'ozel_nitelikli';
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => onJumpToCategory(cat.key)}
                    title={`${cat.label_tr} geçen ilk cümleye git`}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isSpecial
                        ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#FEE2E2] dark:border-[#991B1B] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5] dark:hover:bg-[#450A0A]'
                        : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7] dark:border-[#92400E] dark:bg-[#451A03]/65 dark:text-[#FCD34D] dark:hover:bg-[#451A03]'
                    }`}
                  >
                    <span>{cat.label_tr}</span>
                    <span className="tabular-nums opacity-80">· {cat.count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Export Actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E5E2DC] pt-3 dark:border-[#2E2D29]">
          <button
            type="button"
            onClick={onDownloadMarkdown}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#141413] transition-colors hover:border-[#D6D1C7] hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC] dark:hover:border-[#3E3D37] dark:hover:bg-[#2A2925]"
          >
            <FileText
              className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <span>Raporu İndir (.md)</span>
            <Download
              className="h-3 w-3 text-[#57534E] dark:text-[#A8A29E]"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={onDownloadJson}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#141413] transition-colors hover:border-[#D6D1C7] hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC] dark:hover:border-[#3E3D37] dark:hover:bg-[#2A2925]"
          >
            <FileCode2
              className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Selected Sentence Card (Progressive Disclosure) */}
      {selectedSegment ? (
        <div className="rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] dark:border-[#2E2D29] dark:bg-[#191917] dark:shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#141413] dark:text-[#F3F1EC]">
              Seçili Cümle ({selectedSegment.index + 1}/{analysis.segments.length})
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                RISK_META_MAP[selectedSegment.risk_level].badgeClass
              }`}
            >
              {RISK_META_MAP[selectedSegment.risk_level].shortLabel}
            </span>
          </div>

          <blockquote className="mt-3 rounded-lg border-l-2 border-[#0F766E] bg-[#FAF9F6] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[#141413] dark:border-[#2DD4BF] dark:bg-[#22221F] dark:text-[#F3F1EC]">
            {selectedSegment.text}
          </blockquote>

          {/* Default clean detected categories list */}
          <div className="mt-4">
            {detectedScores.length === 0 ? (
              <p className="rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-2 text-xs text-[#57534E] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#A8A29E]">
                Bu cümlede kişisel veri bulunmadı.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {detectedScores.map((score) => {
                  const isSpecial = score.tier === 'ozel_nitelikli';
                  return (
                    <span
                      key={score.key}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        isSpecial
                          ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-[#991B1B] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5]'
                          : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] dark:border-[#92400E] dark:bg-[#451A03]/65 dark:text-[#FCD34D]'
                      }`}
                    >
                      <span>{score.label_tr}</span>
                      <span className="opacity-75">
                        · {isSpecial ? 'Özel nitelikli' : 'Kişisel veri'}
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Collapsible Advanced Scores */}
          <div className="mt-4 border-t border-[#E5E2DC] pt-3 dark:border-[#2E2D29]">
            <button
              type="button"
              aria-expanded={scoresExpanded}
              onClick={() => setScoresExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-medium text-[#57534E] transition-colors hover:text-[#141413] dark:text-[#A8A29E] dark:hover:text-[#F3F1EC]"
            >
              <span>Gelişmiş skorlar</span>
              {scoresExpanded ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {scoresExpanded ? (
              <div className="mt-3 space-y-2.5">
                {visibleAdvancedScores.map((score) => {
                  const probPct = Math.min(100, Math.max(0, score.probability * 100));
                  const threshPct = Math.min(100, Math.max(0, score.threshold * 100));
                  const isSpecial = score.tier === 'ozel_nitelikli';

                  const fillClass = score.detected
                    ? isSpecial
                      ? 'bg-[#DC2626] dark:bg-[#EF4444]'
                      : 'bg-[#D97706] dark:bg-[#F59E0B]'
                    : 'bg-[#A8A29E] dark:bg-[#57534E]';

                  return (
                    <div key={score.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`truncate font-medium ${
                            score.detected
                              ? 'text-[#141413] dark:text-[#F3F1EC]'
                              : 'text-[#57534E] dark:text-[#A8A29E]'
                          }`}
                        >
                          {score.label_tr}
                        </span>
                        <span
                          className={`shrink-0 tabular-nums font-mono text-[11px] ${
                            score.detected
                              ? 'font-semibold text-[#141413] dark:text-[#F3F1EC]'
                              : 'text-[#57534E] dark:text-[#A8A29E]'
                          }`}
                        >
                          %{probPct.toFixed(0)}{' '}
                          <span className="text-[#78716C] dark:text-[#78716C]">
                            / eşik %{threshPct.toFixed(0)}
                          </span>
                        </span>
                      </div>

                      <div className="relative h-2 w-full rounded-full bg-[#F4F2EC] dark:bg-[#22221F]">
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${fillClass}`}
                          style={{ width: `${probPct}%` }}
                        />
                        <div
                          aria-hidden="true"
                          className="absolute -top-0.5 h-3 w-0.5 bg-[#141413] dark:bg-[#F3F1EC]"
                          style={{ left: `${threshPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}

                {rankedScores.length > visibleAdvancedScores.length || showAllScores ? (
                  <button
                    type="button"
                    onClick={() => setShowAllScores((prev) => !prev)}
                    className="mt-2 inline-flex w-full items-center justify-center rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] py-1.5 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#F4F2EC] hover:text-[#141413] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#A8A29E] dark:hover:bg-[#2A2925] dark:hover:text-[#F3F1EC]"
                  >
                    {showAllScores ? 'Daha az göster' : 'Tümünü göster'}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </aside>
  );
}
