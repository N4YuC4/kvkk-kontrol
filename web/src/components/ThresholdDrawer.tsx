import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { computeProfileBaselineThreshold } from '../hooks/useKvkkWorkspace';
import type { CategoryMeta, SensitivityProfile } from '../types/kvkk';
import { PROFILE_META_MAP } from './riskStyles';

interface ThresholdDrawerProps {
  open: boolean;
  categories: CategoryMeta[];
  profile: SensitivityProfile;
  customThresholds: Record<string, number>;
  onClose: () => void;
  onSelectProfile: (profile: SensitivityProfile) => void;
  onChangeThreshold: (categoryKey: string, value: number) => void;
  onResetCategory: (categoryKey: string) => void;
  onResetAll: () => void;
  onRetryMetadata: () => void;
}

const PROFILES: SensitivityProfile[] = ['optimized', 'strict', 'lenient'];

export function ThresholdDrawer({
  open,
  categories,
  profile,
  customThresholds,
  onClose,
  onSelectProfile,
  onChangeThreshold,
  onResetCategory,
  onResetAll,
  onRetryMetadata,
}: ThresholdDrawerProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const { specialCategories, generalCategories } = useMemo(() => {
    const special = categories.filter((c) => c.tier === 'ozel_nitelikli');
    const general = categories.filter((c) => c.tier === 'genel');
    return { specialCategories: special, generalCategories: general };
  }, [categories]);

  if (!open) return null;

  const overrideCount = Object.keys(customThresholds).length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141413]/35 backdrop-blur-[1px] dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[#E5E2DC] bg-[#FAF9F6] shadow-xl dark:border-[#2E2D29] dark:bg-[#111110]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E2DC] bg-[#FFFFFF] px-5 py-4 dark:border-[#2E2D29] dark:bg-[#191917]">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal
              className="h-5 w-5 text-[#0F766E] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <div>
              <h2
                id="settings-drawer-title"
                className="text-base font-semibold text-[#141413] dark:text-[#F3F1EC]"
              >
                Tarama Ayarları
              </h2>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                Hassasiyet düzeyini ve kategori bazlı kuralları yönetin
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tarama Ayarlarını Kapat"
            className="rounded-lg border border-transparent p-1.5 text-[#57534E] transition-colors hover:border-[#E5E2DC] hover:bg-[#FAF9F6] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:border-[#3E3D37] dark:hover:bg-[#22221F] dark:hover:text-[#F3F1EC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Primary Sensitivity Profile Control */}
          <section className="rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] p-4 dark:border-[#2E2D29] dark:bg-[#191917]">
            <h3 className="text-sm font-semibold text-[#141413] dark:text-[#F3F1EC]">
              Tarama Hassasiyeti
            </h3>
            <p className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
              Belgedeki ifadelerin ne kadar temkinli işaretleneceğini belirler.
            </p>

            <div
              role="radiogroup"
              aria-label="Tarama Hassasiyeti"
              className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              {PROFILES.map((item) => {
                const active = profile === item;
                const meta = PROFILE_META_MAP[item];
                return (
                  <button
                    key={item}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectProfile(item)}
                    className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#0F766E] bg-[#0F766E]/6 text-[#141413] ring-1 ring-[#0F766E] dark:border-[#2DD4BF] dark:bg-[#2DD4BF]/10 dark:text-[#F3F1EC] dark:ring-[#2DD4BF]'
                        : 'border-[#E5E2DC] bg-[#FAF9F6] text-[#141413] hover:border-[#D6D1C7] hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC] dark:hover:border-[#3E3D37] dark:hover:bg-[#2A2925]'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        active
                          ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                          : 'text-[#141413] dark:text-[#F3F1EC]'
                      }`}
                    >
                      {meta.label}
                    </span>
                    <span className="mt-1 text-[11px] leading-snug text-[#57534E] dark:text-[#A8A29E]">
                      {meta.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Collapsible Advanced Per-Category Thresholds */}
          <section className="rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] dark:border-[#2E2D29] dark:bg-[#191917]">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#141413] dark:text-[#F3F1EC]">
                    Gelişmiş: Kategori Bazlı Hassasiyet
                  </span>
                  {overrideCount > 0 ? (
                    <span className="tabular-nums rounded-full bg-[#0F766E]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]">
                      {overrideCount} özel
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#A8A29E]">
                  Her veri türü için yakalama eşiğini ayrı ayrı ayarlayın
                </p>
              </div>
              {advancedOpen ? (
                <ChevronUp
                  className="h-4 w-4 shrink-0 text-[#57534E] dark:text-[#A8A29E]"
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-[#57534E] dark:text-[#A8A29E]"
                  aria-hidden="true"
                />
              )}
            </button>

            {advancedOpen ? (
              <div className="space-y-5 border-t border-[#E5E2DC] bg-[#FAF9F6]/60 p-4 dark:border-[#2E2D29] dark:bg-[#111110]/60">
                {categories.length === 0 ? (
                  <div className="rounded-lg border border-[#E5E2DC] bg-[#FFFFFF] p-5 text-center dark:border-[#2E2D29] dark:bg-[#191917]">
                    <p className="text-sm font-medium text-[#141413] dark:text-[#F3F1EC]">
                      Kategoriler henüz yüklenmedi.
                    </p>
                    <button
                      type="button"
                      onClick={onRetryMetadata}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#115E59]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kategorileri yeniden yükle</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <ThresholdSection
                      title="Özel Nitelikli Veriler"
                      subtitle={`${specialCategories.length} kategori`}
                      tone="critical"
                      categories={specialCategories}
                      profile={profile}
                      customThresholds={customThresholds}
                      onChangeThreshold={onChangeThreshold}
                      onResetCategory={onResetCategory}
                    />

                    <ThresholdSection
                      title="Kişisel Veriler"
                      subtitle={`${generalCategories.length} kategori`}
                      tone="general"
                      categories={generalCategories}
                      profile={profile}
                      customThresholds={customThresholds}
                      onChangeThreshold={onChangeThreshold}
                      onResetCategory={onResetCategory}
                    />
                  </>
                )}
              </div>
            ) : null}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#E5E2DC] bg-[#FFFFFF] px-5 py-3.5 dark:border-[#2E2D29] dark:bg-[#191917]">
          <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
            Düşük yüzde = daha fazla yakalama
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={overrideCount === 0}
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:bg-[#F4F2EC] disabled:opacity-45 dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC] dark:hover:bg-[#2A2925]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Varsayılanlara Sıfırla</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#0F766E] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#115E59]"
            >
              Tamam
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ThresholdSectionProps {
  title: string;
  subtitle: string;
  tone: 'critical' | 'general';
  categories: CategoryMeta[];
  profile: SensitivityProfile;
  customThresholds: Record<string, number>;
  onChangeThreshold: (categoryKey: string, value: number) => void;
  onResetCategory: (categoryKey: string) => void;
}

function ThresholdSection({
  title,
  subtitle,
  tone,
  categories,
  profile,
  customThresholds,
  onChangeThreshold,
  onResetCategory,
}: ThresholdSectionProps) {
  return (
    <div className="space-y-2">
      <div>
        <h4
          className={`text-xs font-semibold ${
            tone === 'critical'
              ? 'text-[#B91C1C] dark:text-[#FCA5A5]'
              : 'text-[#141413] dark:text-[#F3F1EC]'
          }`}
        >
          {title}
        </h4>
        <p className="text-[11px] text-[#57534E] dark:text-[#A8A29E]">{subtitle}</p>
      </div>

      <div className="divide-y divide-[#E5E2DC] rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] dark:divide-[#2E2D29] dark:border-[#2E2D29] dark:bg-[#191917]">
        {categories.map((cat) => {
          const baseline = computeProfileBaselineThreshold(cat.default_threshold, profile);
          const customValue = customThresholds[cat.key];
          const isOverridden = customValue !== undefined;
          const activeValue = customValue ?? baseline;
          const activePct = Math.round(activeValue * 100);

          return (
            <div key={cat.key} className="space-y-1.5 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <label
                      htmlFor={`thresh-${cat.key}`}
                      className="text-xs font-semibold text-[#141413] dark:text-[#F3F1EC]"
                    >
                      {cat.label_tr}
                    </label>
                    {isOverridden ? (
                      <span className="rounded bg-[#0F766E]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]">
                        Özel
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                    {cat.description_tr}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums font-mono text-xs font-semibold text-[#141413] dark:text-[#F3F1EC]">
                    %{activePct}
                  </span>
                  {isOverridden ? (
                    <button
                      type="button"
                      onClick={() => onResetCategory(cat.key)}
                      title="Varsayılana sıfırla"
                      className="rounded p-1 text-[#57534E] hover:bg-[#F4F2EC] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:bg-[#22221F] dark:hover:text-[#F3F1EC]"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>

              <input
                id={`thresh-${cat.key}`}
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                value={activeValue}
                onChange={(e) => onChangeThreshold(cat.key, Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#E5E2DC] accent-[#0F766E] dark:bg-[#2E2D29] dark:accent-[#2DD4BF]"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
