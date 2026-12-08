import { History, Moon, RefreshCw, SlidersHorizontal, Sun } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import type { ApiConnectionState } from '../hooks/useKvkkWorkspace';
import type { SensitivityProfile } from '../types/kvkk';

interface TopBarProps {
  apiState: ApiConnectionState;
  profile: SensitivityProfile;
  customThresholdCount: number;
  vaultCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onRefreshHealth: () => void;
  onOpenSettings: () => void;
  onOpenVault: () => void;
}

export function TopBar({
  apiState,
  profile,
  customThresholdCount,
  vaultCount,
  theme,
  onToggleTheme,
  onRefreshHealth,
  onOpenSettings,
  onOpenVault,
}: TopBarProps) {
  const hasCustomSettings = profile !== 'optimized' || customThresholdCount > 0;
  const isDark = theme === 'dark';

  return (
    <header className="sticky top-0 z-30 border-b border-[#E5E2DC] bg-[#FFFFFF]/95 backdrop-blur-sm dark:border-[#2E2D29] dark:bg-[#191917]/95">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#0F766E]/20 bg-[#0F766E] text-white dark:border-[#2DD4BF]/25"
              aria-hidden="true"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 7V5a1 1 0 0 1 1-1h2" />
                <path d="M17 4h2a1 1 0 0 1 1 1v2" />
                <path d="M20 17v2a1 1 0 0 1-1 1h-2" />
                <path d="M7 20H5a1 1 0 0 1-1-1v-2" />
                <line x1="7" y1="12" x2="17" y2="12" />
                <line x1="9" y1="8.5" x2="15" y2="8.5" />
                <line x1="9" y1="15.5" x2="13" y2="15.5" />
              </svg>
            </span>
            <span className="text-[17px] font-semibold tracking-tight text-[#141413] dark:text-[#F3F1EC]">
              KVKK Kontrol
            </span>
          </div>

          {apiState === 'checking' || apiState === 'cold_start' ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#57534E] dark:text-[#A8A29E]">
              <span
                className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D97706] dark:bg-[#FBBF24]"
                aria-hidden="true"
              />
              <span>Bağlanıyor…</span>
            </span>
          ) : null}

          {apiState === 'offline' ? (
            <button
              type="button"
              onClick={onRefreshHealth}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#991B1B] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5] dark:hover:bg-[#450A0A]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Bağlantı yok · Yeniden dene</span>
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:border-[#D6D1C7] hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#F3F1EC] dark:hover:border-[#3E3D37] dark:hover:bg-[#22221F]"
          >
            <History className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
            <span>Geçmiş</span>
            {vaultCount > 0 ? (
              <span className="tabular-nums rounded-full bg-[#F4F2EC] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#141413] dark:bg-[#22221F] dark:text-[#F3F1EC]">
                {vaultCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:border-[#D6D1C7] hover:bg-[#F4F2EC] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#F3F1EC] dark:hover:border-[#3E3D37] dark:hover:bg-[#22221F]"
          >
            <SlidersHorizontal
              className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <span>Ayarlar</span>
            {customThresholdCount > 0 ? (
              <span className="tabular-nums rounded-full bg-[#0F766E]/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0F766E] dark:bg-[#2DD4BF]/15 dark:text-[#2DD4BF]">
                {customThresholdCount}
              </span>
            ) : hasCustomSettings ? (
              <span
                className="h-2 w-2 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF]"
                aria-label="Özelleştirilmiş tarama ayarı aktif"
              />
            ) : null}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Aydınlık moda geç' : 'Karanlık moda geç'}
            title={isDark ? 'Aydınlık moda geç' : 'Karanlık moda geç'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E2DC] bg-[#FFFFFF] text-[#57534E] transition-colors hover:border-[#D6D1C7] hover:bg-[#F4F2EC] hover:text-[#141413] dark:border-[#2E2D29] dark:bg-[#191917] dark:text-[#A8A29E] dark:hover:border-[#3E3D37] dark:hover:bg-[#22221F] dark:hover:text-[#F3F1EC]"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
