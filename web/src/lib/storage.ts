import type {
  AnalyzeDocumentResponse,
  AppSettings,
  AuditRecord,
  RiskLevel,
  SensitivityProfile,
} from '../types/kvkk';

export const VAULT_STORAGE_KEY = 'kvkk_xray_vault_v1';
export const SETTINGS_STORAGE_KEY = 'kvkk_xray_settings_v1';
export const MAX_VAULT_RECORDS = 50;

const DEFAULT_SETTINGS: AppSettings = {
  profile: 'optimized',
  customThresholds: {},
};

const VALID_PROFILES = new Set<SensitivityProfile>(['optimized', 'strict', 'lenient']);

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function safeReadItem(key: string): string | null {
  const storage = getStorage();
  if (!storage) {
    return null;
  }
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteItem(key: string, value: string): boolean {
  const storage = getStorage();
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key: string): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(key);
  } catch {
    // Ignore private-browsing / storage access failures
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `kvkk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function loadVault(): AuditRecord[] {
  const raw = safeReadItem(VAULT_STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (item): item is AuditRecord =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.createdAt === 'string' &&
        typeof item.sourceText === 'string' &&
        Boolean(item.analysis?.summary),
    );
  } catch {
    return [];
  }
}

export interface SaveAuditRecordInput {
  id?: string;
  createdAt?: string;
  title: string;
  sourceText: string;
  textPreview?: string;
  profile: SensitivityProfile;
  analysis: AnalyzeDocumentResponse;
}

export function saveAuditRecord(input: SaveAuditRecordInput): AuditRecord[] {
  const preview =
    input.textPreview ??
    input.sourceText.replace(/\s+/g, ' ').trim().slice(0, 140);

  const record: AuditRecord = {
    id: input.id ?? generateId(),
    createdAt: input.createdAt ?? new Date().toISOString(),
    title: input.title.trim() || 'Adsız Denetim',
    sourceText: input.sourceText,
    textPreview: preview,
    profile: input.profile,
    analysis: input.analysis,
  };

  const existing = loadVault().filter((item) => item.id !== record.id);
  const next = [record, ...existing].slice(0, MAX_VAULT_RECORDS);
  safeWriteItem(VAULT_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteAuditRecord(id: string): AuditRecord[] {
  const next = loadVault().filter((item) => item.id !== id);
  safeWriteItem(VAULT_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function clearVault(): void {
  safeRemoveItem(VAULT_STORAGE_KEY);
}

export interface VaultFilterOptions {
  query?: string;
  riskLevel?: RiskLevel | 'all';
}

export function filterVault(
  records: AuditRecord[],
  options: VaultFilterOptions = {},
): AuditRecord[] {
  const query = options.query?.toLocaleLowerCase('tr-TR').trim() ?? '';
  const riskLevel = options.riskLevel ?? 'all';

  return records.filter((record) => {
    if (riskLevel !== 'all' && record.analysis.summary.risk_level !== riskLevel) {
      return false;
    }
    if (!query) {
      return true;
    }
    const titleMatch = record.title.toLocaleLowerCase('tr-TR').includes(query);
    const textMatch = record.sourceText.toLocaleLowerCase('tr-TR').includes(query);
    const categoryMatch = record.analysis.summary.detected_categories.some(
      (cat) =>
        cat.label_tr.toLocaleLowerCase('tr-TR').includes(query) ||
        cat.key.toLocaleLowerCase('tr-TR').includes(query),
    );
    return titleMatch || textMatch || categoryMatch;
  });
}

export function loadSettings(): AppSettings {
  const raw = safeReadItem(SETTINGS_STORAGE_KEY);
  if (!raw) {
    return { ...DEFAULT_SETTINGS, customThresholds: {} };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const profile =
      parsed.profile && VALID_PROFILES.has(parsed.profile)
        ? parsed.profile
        : DEFAULT_SETTINGS.profile;
    const customThresholds: Record<string, number> = {};
    if (parsed.customThresholds && typeof parsed.customThresholds === 'object') {
      for (const [k, v] of Object.entries(parsed.customThresholds)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1) {
          customThresholds[k] = v;
        }
      }
    }
    return { profile, customThresholds };
  } catch {
    return { ...DEFAULT_SETTINGS, customThresholds: {} };
  }
}

export function saveSettings(settings: AppSettings): AppSettings {
  const normalized: AppSettings = {
    profile: VALID_PROFILES.has(settings.profile) ? settings.profile : 'optimized',
    customThresholds: { ...settings.customThresholds },
  };
  safeWriteItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function exportReportJson(
  analysis: AnalyzeDocumentResponse,
  sourceText: string,
  title = 'KVKK Doküman Analizi',
): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      title,
      characterCount: sourceText.length,
      summary: analysis.summary,
      segments: analysis.segments,
    },
    null,
    2,
  );
}

export function exportReportMarkdown(
  analysis: AnalyzeDocumentResponse,
  sourceText: string,
  title = 'KVKK Doküman Analizi',
): string {
  const { summary, segments } = analysis;
  const lines: string[] = [
    '# KVKK Doküman X-Ray Raporu',
    '',
    `- **Belge Başlığı:** ${title}`,
    `- **Tarih:** ${new Date().toISOString()}`,
    `- **Karakter Sayısı:** ${sourceText.length}`,
    `- **Segment Sayısı:** ${summary.segment_count} (İşaretlenen: ${summary.flagged_segment_count}, Madde 6: ${summary.special_segment_count})`,
    `- **Hassasiyet Profili:** ${summary.profile}`,
    `- **Risk Düzeyi:** ${summary.risk_level} (${summary.risk_score}/100)`,
    `- **İşlem Süresi:** ${summary.latency_ms} ms`,
    '',
    '## Tespit Edilen Kategoriler',
    '',
  ];

  if (summary.detected_categories.length === 0) {
    lines.push('Bu belgede kişisel veri tespit edilmedi.');
  } else {
    lines.push('| Kategori | Düzey | Segment Sayısı | Maks. Olasılık |');
    lines.push('| --- | --- | ---: | ---: |');
    for (const cat of summary.detected_categories) {
      const tierLabel = cat.tier === 'ozel_nitelikli' ? 'Madde 6 (Özel)' : 'Madde 5 (Genel)';
      lines.push(
        `| ${cat.label_tr} (\`${cat.key}\`) | ${tierLabel} | ${cat.count} | ${(cat.max_probability * 100).toFixed(1)}% |`,
      );
    }
  }

  const flaggedSegments = segments.filter((s) => s.has_kvkk || s.detected.length > 0);
  lines.push('', '## İşaretlenen Segmentler', '');

  if (flaggedSegments.length === 0) {
    lines.push('İşaretlenen segment bulunmamaktadır.');
  } else {
    for (const seg of flaggedSegments) {
      lines.push(`### Segment #${seg.index + 1} — \`${seg.risk_level}\``);
      lines.push('');
      lines.push(`> ${seg.text}`);
      lines.push('');
      lines.push(`- **Etiketler:** ${seg.detected.join(', ')}`);
      lines.push('');
    }
  }

  lines.push(
    '---',
    '_Not: Bu çıktı yapay zekâ destekli ön denetim amacıyla üretilmiştir; hukuki mütalaa yerine geçmez._',
  );

  return lines.join('\n');
}
