import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearVault,
  deleteAuditRecord,
  exportReportJson,
  exportReportMarkdown,
  filterVault,
  loadSettings,
  loadVault,
  MAX_VAULT_RECORDS,
  saveAuditRecord,
  saveSettings,
  SETTINGS_STORAGE_KEY,
  VAULT_STORAGE_KEY,
} from '../storage';
import type { AnalyzeDocumentResponse, AuditRecord } from '../../types/kvkk';

function createSampleAnalysis(riskLevel: 'clean' | 'medium' | 'high' | 'critical' = 'critical'): AnalyzeDocumentResponse {
  return {
    summary: {
      segment_count: 2,
      flagged_segment_count: riskLevel === 'clean' ? 0 : 1,
      special_segment_count: riskLevel === 'critical' ? 1 : 0,
      has_kvkk: riskLevel !== 'clean',
      has_special_category: riskLevel === 'critical',
      risk_level: riskLevel,
      risk_score: riskLevel === 'critical' ? 88 : riskLevel === 'high' ? 60 : riskLevel === 'medium' ? 30 : 0,
      detected_categories:
        riskLevel === 'clean'
          ? []
          : [
              {
                key: 'saglik',
                label_tr: 'Sağlık Bilgisi',
                tier: 'ozel_nitelikli',
                count: 1,
                max_probability: 0.94,
              },
            ],
      profile: 'optimized',
      latency_ms: 14.5,
    },
    segments: [
      {
        index: 0,
        text: 'Hastaya diyabet tanısı konuldu.',
        start: 0,
        end: 31,
        has_kvkk: riskLevel !== 'clean',
        has_special_category: riskLevel === 'critical',
        risk_level: riskLevel,
        detected: riskLevel === 'clean' ? [] : ['saglik'],
        scores: [],
      },
    ],
  };
}

describe('storage (Audit Vault & Settings)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads empty vault by default and handles corrupted JSON gracefully', () => {
    expect(loadVault()).toEqual([]);
    localStorage.setItem(VAULT_STORAGE_KEY, '{invalid-json');
    expect(loadVault()).toEqual([]);
  });

  it('saves, prepends, caps at MAX_VAULT_RECORDS, deletes, and clears audit records', () => {
    const analysis = createSampleAnalysis('critical');
    const saved = saveAuditRecord({
      title: 'Hastane Epikriz',
      sourceText: 'Hastaya diyabet tanısı konuldu.',
      profile: 'optimized',
      analysis,
    });

    expect(saved).toHaveLength(1);
    expect(saved[0].title).toBe('Hastane Epikriz');
    expect(saved[0].id).toBeTruthy();
    expect(loadVault()).toHaveLength(1);

    for (let i = 0; i < MAX_VAULT_RECORDS + 5; i++) {
      saveAuditRecord({
        id: `rec-${i}`,
        title: `Kayıt ${i}`,
        sourceText: `Metin ${i}`,
        profile: 'optimized',
        analysis,
      });
    }

    const capped = loadVault();
    expect(capped).toHaveLength(MAX_VAULT_RECORDS);
    expect(capped[0].id).toBe(`rec-${MAX_VAULT_RECORDS + 4}`);

    const afterDelete = deleteAuditRecord(`rec-${MAX_VAULT_RECORDS + 4}`);
    expect(afterDelete).toHaveLength(MAX_VAULT_RECORDS - 1);

    clearVault();
    expect(loadVault()).toEqual([]);
  });

  it('filters vault by search query and riskLevel', () => {
    const records: AuditRecord[] = [
      {
        id: '1',
        createdAt: '2026-12-08T10:00:00.000Z',
        title: 'Hastane Raporu',
        sourceText: 'Tip 2 diyabet epikriz raporu',
        textPreview: 'Tip 2 diyabet epikriz raporu',
        profile: 'optimized',
        analysis: createSampleAnalysis('critical'),
      },
      {
        id: '2',
        createdAt: '2026-12-08T11:00:00.000Z',
        title: 'Aydınlatma Metni',
        sourceText: 'Temiz kurumsal metin',
        textPreview: 'Temiz kurumsal metin',
        profile: 'optimized',
        analysis: createSampleAnalysis('clean'),
      },
    ];

    expect(filterVault(records, { riskLevel: 'all', query: '' })).toHaveLength(2);
    expect(filterVault(records, { riskLevel: 'critical' })).toHaveLength(1);
    expect(filterVault(records, { query: 'diyabet' })).toHaveLength(1);
    expect(filterVault(records, { riskLevel: 'clean', query: 'aydınlatma' })).toHaveLength(1);
    expect(filterVault(records, { riskLevel: 'clean', query: 'diyabet' })).toHaveLength(0);
  });

  it('loads default settings and persists updates', () => {
    expect(loadSettings()).toEqual({ profile: 'optimized', customThresholds: {} });

    const updated = saveSettings({
      profile: 'strict',
      customThresholds: { saglik: 0.42 },
    });
    expect(updated.profile).toBe('strict');
    expect(loadSettings()).toEqual({ profile: 'strict', customThresholds: { saglik: 0.42 } });

    localStorage.setItem(SETTINGS_STORAGE_KEY, 'not-json');
    expect(loadSettings()).toEqual({ profile: 'optimized', customThresholds: {} });
  });

  it('gracefully handles localStorage errors without throwing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    expect(loadVault()).toEqual([]);
    expect(loadSettings()).toEqual({ profile: 'optimized', customThresholds: {} });
    expect(() =>
      saveAuditRecord({
        title: 'Test',
        sourceText: 'Test',
        profile: 'optimized',
        analysis: createSampleAnalysis('clean'),
      }),
    ).not.toThrow();
    expect(() => saveSettings({ profile: 'lenient', customThresholds: {} })).not.toThrow();
  });

  it('exports valid JSON and Markdown compliance reports', () => {
    const analysis = createSampleAnalysis('critical');
    const jsonStr = exportReportJson(analysis, 'Hastaya diyabet tanısı konuldu.', 'Epikriz Raporu');
    const parsed = JSON.parse(jsonStr);
    expect(parsed.title).toBe('Epikriz Raporu');
    expect(parsed.summary.risk_level).toBe('critical');
    expect(parsed.segments).toHaveLength(1);

    const md = exportReportMarkdown(analysis, 'Hastaya diyabet tanısı konuldu.', 'Epikriz Raporu');
    expect(md).toContain('# KVKK Doküman X-Ray Raporu');
    expect(md).toContain('Epikriz Raporu');
    expect(md).toContain('Sağlık Bilgisi');
    expect(md).toContain('critical');
  });
});
