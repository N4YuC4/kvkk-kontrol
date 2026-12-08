import { useState } from 'react';
import { AuditVaultDrawer } from './components/AuditVaultDrawer';
import { DocumentPane } from './components/DocumentPane';
import { ModelInfoModal } from './components/ModelInfoModal';
import { RiskInspectorPane } from './components/RiskInspectorPane';
import { ThresholdDrawer } from './components/ThresholdDrawer';
import { TopBar } from './components/TopBar';
import { useKvkkWorkspace } from './hooks/useKvkkWorkspace';
import { useTheme } from './hooks/useTheme';

export default function App() {
  const workspace = useKvkkWorkspace();
  const { theme, toggleTheme } = useTheme();
  const [vaultOpen, setVaultOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  const customThresholdCount = Object.keys(workspace.settings.customThresholds).length;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF9F6] text-[#141413] dark:bg-[#111110] dark:text-[#F3F1EC]">
      <a
        href="#workspace-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#0F766E] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Çalışma alanına geç
      </a>

      <TopBar
        apiState={workspace.apiState}
        profile={workspace.settings.profile}
        customThresholdCount={customThresholdCount}
        vaultCount={workspace.vault.length}
        theme={theme}
        onToggleTheme={toggleTheme}
        onRefreshHealth={() => void workspace.refreshApiStatus()}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenVault={() => setVaultOpen(true)}
      />

      <main
        id="workspace-main"
        className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6 lg:py-6"
      >
        {/* Editorial Intro Strip */}
        <div className="border-b border-[#E5E2DC] pb-4 dark:border-[#2E2D29]">
          <h1 className="font-serif text-[28px] leading-tight tracking-tight text-[#141413] dark:text-[#F3F1EC] sm:text-[32px]">
            Kişisel veri kontrolü
          </h1>
          <p className="mt-1 text-sm text-[#57534E] dark:text-[#A8A29E]">
            Paylaşmadan önce metindeki kişisel verileri görün ve tek tıkla maskeleyin.
          </p>
        </div>

        {/* Split Workspace */}
        <div className="grid flex-1 grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <DocumentPane
              documentTitle={workspace.documentTitle}
              documentText={workspace.documentText}
              analyzedText={workspace.analyzedText}
              activePresetId={workspace.activePresetId}
              liveSegments={workspace.liveSegments}
              viewMode={workspace.viewMode}
              hasFreshAnalysis={workspace.hasFreshAnalysis}
              redactionMode={workspace.redactionMode}
              selectedSegmentIndex={workspace.selectedSegmentIndex}
              isAnalyzing={workspace.isAnalyzing}
              analysis={workspace.analysis}
              analysisError={workspace.analysisError}
              thresholdsDirty={workspace.thresholdsDirty}
              redaction={workspace.redaction}
              onChangeText={workspace.updateText}
              onSelectPreset={workspace.loadPreset}
              onUploadFile={workspace.loadUploadedFile}
              onClearDocument={workspace.clearDocument}
              onChangeViewMode={workspace.setViewMode}
              onChangeRedactionMode={workspace.setRedactionMode}
              onSelectSegment={workspace.setSelectedSegmentIndex}
              onRunScan={() => void workspace.runScan()}
              onCancelScan={workspace.cancelScan}
            />
          </div>

          <div className="lg:sticky lg:top-20 lg:col-span-5">
            <RiskInspectorPane
              analysis={workspace.analysis}
              selectedSegment={workspace.selectedSegment}
              isAnalyzing={workspace.isAnalyzing}
              onJumpToCategory={workspace.jumpToCategorySegment}
              onDownloadJson={workspace.downloadJsonReport}
              onDownloadMarkdown={workspace.downloadMarkdownReport}
            />
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E5E2DC] bg-[#FFFFFF] py-3 dark:border-[#2E2D29] dark:bg-[#191917]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 text-xs text-[#57534E] dark:text-[#A8A29E] sm:px-6">
          <span>Bu araç ön kontrol içindir; hukuki danışmanlık yerine geçmez.</span>
          <button
            type="button"
            onClick={() => setAboutModalOpen(true)}
            className="font-medium text-[#0F766E] underline-offset-4 hover:underline dark:text-[#2DD4BF]"
          >
            Hakkında
          </button>
        </div>
      </footer>

      <AuditVaultDrawer
        open={vaultOpen}
        records={workspace.vault}
        onClose={() => setVaultOpen(false)}
        onRestore={workspace.restoreAuditRecord}
        onDelete={workspace.removeAuditRecord}
        onClearAll={workspace.wipeVault}
      />

      <ThresholdDrawer
        open={settingsOpen}
        categories={workspace.metadata?.categories ?? []}
        profile={workspace.settings.profile}
        customThresholds={workspace.settings.customThresholds}
        onClose={() => setSettingsOpen(false)}
        onSelectProfile={workspace.updateProfile}
        onChangeThreshold={workspace.updateCustomThreshold}
        onResetCategory={workspace.resetCustomThreshold}
        onResetAll={workspace.resetAllThresholds}
        onRetryMetadata={() => void workspace.refreshApiStatus()}
      />

      <ModelInfoModal
        open={aboutModalOpen}
        onClose={() => setAboutModalOpen(false)}
      />
    </div>
  );
}
