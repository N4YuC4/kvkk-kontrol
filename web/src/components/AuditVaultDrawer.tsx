import { useEffect, useMemo, useState } from 'react';
import { History, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { filterVault } from '../lib/storage';
import type { AuditRecord, RiskLevel } from '../types/kvkk';
import { formatTurkishDate, PROFILE_META_MAP, RISK_META_MAP } from './riskStyles';

interface AuditVaultDrawerProps {
  open: boolean;
  records: AuditRecord[];
  onClose: () => void;
  onRestore: (record: AuditRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

const FILTER_OPTIONS: Array<{ value: RiskLevel | 'all'; label: string }> = [
  { value: 'all', label: 'Tümü' },
  { value: 'critical', label: 'Özel Nitelikli' },
  { value: 'high', label: 'Yüksek Risk' },
  { value: 'medium', label: 'Orta Risk' },
  { value: 'clean', label: 'Temiz' },
];

export function AuditVaultDrawer({
  open,
  records,
  onClose,
  onRestore,
  onDelete,
  onClearAll,
}: AuditVaultDrawerProps) {
  const [query, setQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskLevel | 'all'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(
    () => filterVault(records, { query, riskLevel: riskFilter }),
    [records, query, riskFilter],
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#141413]/35 backdrop-blur-[1px] dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vault-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#E5E2DC] bg-[#FAF9F6] shadow-xl dark:border-[#2E2D29] dark:bg-[#111110]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E2DC] bg-[#FFFFFF] px-5 py-4 dark:border-[#2E2D29] dark:bg-[#191917]">
          <div className="flex items-center gap-2.5">
            <History
              className="h-5 w-5 text-[#0F766E] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <div>
              <h2
                id="vault-drawer-title"
                className="text-base font-semibold text-[#141413] dark:text-[#F3F1EC]"
              >
                Tarama Geçmişi
              </h2>
              <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                Bu tarayıcıda saklanan son {records.length} tarama
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tarama Geçmişini Kapat"
            className="rounded-lg border border-transparent p-1.5 text-[#57534E] transition-colors hover:border-[#E5E2DC] hover:bg-[#FAF9F6] hover:text-[#141413] dark:text-[#A8A29E] dark:hover:border-[#3E3D37] dark:hover:bg-[#22221F] dark:hover:text-[#F3F1EC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Search & Filter */}
        <div className="space-y-3 border-b border-[#E5E2DC] bg-[#FFFFFF] px-5 py-3.5 dark:border-[#2E2D29] dark:bg-[#191917]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]"
              aria-hidden="true"
            />
            <label htmlFor="vault-search-input" className="sr-only">
              Tarama geçmişinde ara
            </label>
            <input
              id="vault-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Başlık, metin veya veri türü ara…"
              className="w-full rounded-lg border border-[#E5E2DC] bg-[#FAF9F6] py-2 pl-9 pr-3 text-sm text-[#141413] placeholder:text-[#78716C] focus:border-[#0F766E] focus:bg-[#FFFFFF] focus:outline-none dark:border-[#2E2D29] dark:bg-[#111110] dark:text-[#F3F1EC] dark:focus:border-[#2DD4BF] dark:focus:bg-[#191917]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = riskFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRiskFilter(opt.value)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : 'border-[#E5E2DC] bg-[#FAF9F6] text-[#57534E] hover:text-[#141413] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#A8A29E] dark:hover:text-[#F3F1EC]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6D1C7] bg-[#FFFFFF] p-8 text-center dark:border-[#2E2D29] dark:bg-[#191917]">
              <p className="text-sm font-medium text-[#141413] dark:text-[#F3F1EC]">
                {records.length === 0
                  ? 'Henüz kaydedilmiş bir tarama yok.'
                  : 'Arama kriterlerine uyan kayıt bulunamadı.'}
              </p>
              <p className="mt-1 text-xs text-[#57534E] dark:text-[#A8A29E]">
                Yaptığınız her tarama yalnızca bu tarayıcıda saklanır.
              </p>
            </div>
          ) : (
            filtered.map((record) => {
              const { summary } = record.analysis;
              const riskMeta = RISK_META_MAP[summary.risk_level];
              return (
                <article
                  key={record.id}
                  className="rounded-xl border border-[#E5E2DC] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(20,20,19,0.03)] dark:border-[#2E2D29] dark:bg-[#191917] dark:shadow-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-[#141413] dark:text-[#F3F1EC]">
                        {record.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                        {formatTurkishDate(record.createdAt)} ·{' '}
                        {PROFILE_META_MAP[record.profile]?.label ?? record.profile}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${riskMeta.badgeClass}`}
                    >
                      {riskMeta.shortLabel} ({summary.risk_score})
                    </span>
                  </div>

                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                    {record.textPreview}
                  </p>

                  {summary.detected_categories.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {summary.detected_categories.slice(0, 4).map((cat) => (
                        <span
                          key={cat.key}
                          className="rounded border border-[#E5E2DC] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-medium text-[#141413] dark:border-[#2E2D29] dark:bg-[#22221F] dark:text-[#F3F1EC]"
                        >
                          {cat.label_tr}
                        </span>
                      ))}
                      {summary.detected_categories.length > 4 ? (
                        <span className="px-1 py-0.5 text-[10px] text-[#57534E] dark:text-[#A8A29E]">
                          +{summary.detected_categories.length - 4}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#E5E2DC] pt-2.5 dark:border-[#2E2D29]">
                    <button
                      type="button"
                      onClick={() => onDelete(record.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] dark:text-[#A8A29E] dark:hover:bg-[#450A0A]/70 dark:hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sil</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRestore(record);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#0F766E] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[#115E59]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Aç</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Footer */}
        {records.length > 0 ? (
          <div className="flex items-center justify-between border-t border-[#E5E2DC] bg-[#FFFFFF] px-5 py-3 dark:border-[#2E2D29] dark:bg-[#191917]">
            {confirmClear ? (
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#B91C1C] dark:text-[#FCA5A5]">
                  Tüm kayıtlar silinsin mi?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-md border border-[#E5E2DC] px-2.5 py-1 text-xs font-medium text-[#57534E] hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:text-[#A8A29E] dark:hover:bg-[#22221F]"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                    className="rounded-md bg-[#B91C1C] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#991B1B]"
                  >
                    Evet, Sil
                  </button>
                </div>
              </div>
            ) : (
              <>
                <span className="text-xs text-[#57534E] dark:text-[#A8A29E]">
                  En fazla 50 son tarama saklanır
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#991B1B] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5] dark:hover:bg-[#450A0A]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tümünü Temizle</span>
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
