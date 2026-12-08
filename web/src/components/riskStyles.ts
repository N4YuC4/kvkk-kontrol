import type { RiskLevel, SensitivityProfile } from '../types/kvkk';

export interface RiskMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  barClass: string;
  borderClass: string;
}

export const RISK_META_MAP: Record<RiskLevel, RiskMeta> = {
  clean: {
    label: 'Temiz',
    shortLabel: 'Temiz',
    badgeClass:
      'bg-[#ECFDF5] text-[#15803D] border-[#BBF7D0] dark:bg-[#052E16]/70 dark:text-[#86EFAC] dark:border-[#166534]',
    dotClass: 'bg-[#15803D] dark:bg-[#4ADE80]',
    barClass: 'bg-[#15803D] dark:bg-[#22C55E]',
    borderClass: 'border-[#BBF7D0] dark:border-[#166534]',
  },
  medium: {
    label: 'Orta Risk',
    shortLabel: 'Orta Risk',
    badgeClass:
      'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] dark:bg-[#451A03]/65 dark:text-[#FCD34D] dark:border-[#92400E]',
    dotClass: 'bg-[#D97706] dark:bg-[#FBBF24]',
    barClass: 'bg-[#D97706] dark:bg-[#F59E0B]',
    borderClass: 'border-[#FDE68A] dark:border-[#92400E]',
  },
  high: {
    label: 'Yüksek Risk',
    shortLabel: 'Yüksek Risk',
    badgeClass:
      'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA] dark:bg-[#431407]/70 dark:text-[#FDBA74] dark:border-[#9A3412]',
    dotClass: 'bg-[#EA580C] dark:bg-[#FB923C]',
    barClass: 'bg-[#EA580C] dark:bg-[#F97316]',
    borderClass: 'border-[#FED7AA] dark:border-[#9A3412]',
  },
  critical: {
    label: 'Özel Nitelikli Veri',
    shortLabel: 'Özel Nitelikli Veri',
    badgeClass:
      'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] dark:bg-[#450A0A]/70 dark:text-[#FCA5A5] dark:border-[#991B1B]',
    dotClass: 'bg-[#DC2626] dark:bg-[#F87171]',
    barClass: 'bg-[#DC2626] dark:bg-[#EF4444]',
    borderClass: 'border-[#FECACA] dark:border-[#991B1B]',
  },
};

export const PROFILE_META_MAP: Record<
  SensitivityProfile,
  { label: string; description: string }
> = {
  optimized: {
    label: 'Dengeli',
    description: 'Önerilen standart hassasiyet',
  },
  strict: {
    label: 'Hassas',
    description: 'Şüpheli ifadeleri de işaretler',
  },
  lenient: {
    label: 'Esnek',
    description: 'Yalnızca belirgin verileri işaretler',
  },
};

export function formatTurkishDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
