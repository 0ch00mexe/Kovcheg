import { useEffect, useState } from 'react';
import { CatalogView } from './components/CatalogView';
import { ConfigSidebar } from './components/ConfigSidebar';
import { InspectorView } from './components/InspectorView';
import { ScriptsView } from './components/ScriptsView';
import { StructureView } from './components/StructureView';
import { TopBar } from './components/TopBar';
import { MIGRATION_ITEMS, MIGRATION_PRESETS } from './data/catalog';
import {
  BundleSettings,
  CategoryId,
  CustomPathItem,
  TargetOS,
  WorkspaceView,
} from './types/migration';
import {
  buildManifestPreview,
  generateBashCollector,
  generateDesktopGuiApp,
  generatePowerShellCollector,
  generatePythonCollector,
  generateReadmeText,
  generateRestoreScript,
  generateUnixLauncherSh,
  generateWindowsLauncherBat,
} from './utils/scriptGenerator';
import { buildZipBlob } from './utils/zipBuilder';

const STORAGE_KEY = 'kovcheg_migration_state_v2';
const THEME_STORAGE_KEY = 'kovcheg_theme_v2';

function detectInitialOS(): TargetOS {
  if (typeof navigator === 'undefined') return 'linux';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac')) return 'macos';
  return 'linux';
}

interface PersistedState {
  sourceOS: TargetOS;
  targetOS: TargetOS;
  selectedIds: string[];
  activePresetId: string | null;
  customPaths: CustomPathItem[];
  settings: BundleSettings;
}

const DEFAULT_SETTINGS: BundleSettings = {
  bundleName: 'PC_Migration',
  archiveFormat: 'folder',
  encryptArchive: false,
  excludeHeavyCaches: true,
  maxFileSizeMb: 500,
  customExcludes: '*.iso, *.dmg',
  includeSystemPackages: true,
  includeChecksumManifest: true,
  closeBrowsersPrompt: true,
  exportReadableBrowsers: true,
  exportHiddenSystemSecrets: true,
  buildTimeCapsuleHtml: true,
  autoScanProjects: true,
};

function loadInitialState(): PersistedState {
  const detectedOS = detectInitialOS();
  const winToLinuxPreset = MIGRATION_PRESETS[0];
  const defaultIds =
    detectedOS === 'windows'
      ? winToLinuxPreset.itemIds
      : MIGRATION_ITEMS.filter((i) => i.defaultSelected).map((i) => i.id);

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        sourceOS: parsed.sourceOS || detectedOS,
        targetOS: parsed.targetOS || (detectedOS === 'windows' ? 'linux' : detectedOS),
        selectedIds: Array.isArray(parsed.selectedIds) ? parsed.selectedIds : defaultIds,
        activePresetId:
          parsed.activePresetId !== undefined
            ? parsed.activePresetId
            : detectedOS === 'windows'
              ? 'win_to_linux'
              : 'balanced',
        customPaths: Array.isArray(parsed.customPaths) ? parsed.customPaths : [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      };
    }
  } catch {
    // Ignore storage read errors
  }

  return {
    sourceOS: detectedOS,
    targetOS: detectedOS === 'windows' ? 'linux' : detectedOS,
    selectedIds: defaultIds,
    activePresetId: detectedOS === 'windows' ? 'win_to_linux' : 'balanced',
    customPaths: [],
    settings: DEFAULT_SETTINGS,
  };
}

function loadInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

export default function App() {
  const [initial] = useState<PersistedState>(loadInitialState);

  const [theme, setTheme] = useState<'light' | 'dark'>(loadInitialTheme);
  const [activeView, setActiveView] = useState<WorkspaceView>('catalog');
  const [sourceOS, setSourceOS] = useState<TargetOS>(initial.sourceOS);
  const [targetOS, setTargetOS] = useState<TargetOS>(initial.targetOS);
  const [selectedIds, setSelectedIds] = useState<string[]>(initial.selectedIds);
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.activePresetId);
  const [customPaths, setCustomPaths] = useState<CustomPathItem[]>(initial.customPaths);
  const [settings, setSettings] = useState<BundleSettings>(initial.settings);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        sourceOS,
        targetOS,
        selectedIds,
        activePresetId,
        customPaths,
        settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }, [sourceOS, targetOS, selectedIds, activePresetId, customPaths, settings]);

  const handleToggleItem = (id: string) => {
    setActivePresetId(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectCategoryAll = (category: CategoryId | 'all', select: boolean) => {
    setActivePresetId(null);
    const affectedIds = MIGRATION_ITEMS.filter(
      (item) => Boolean(item.paths[sourceOS]) && (category === 'all' || item.category === category)
    ).map((item) => item.id);

    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of affectedIds) {
        if (select) next.add(id);
        else next.delete(id);
      }
      return Array.from(next);
    });
  };

  const handleApplyPreset = (presetId: string) => {
    const found = MIGRATION_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(found.id);
    setSelectedIds(found.itemIds);
    if (found.recommendedSourceOS) setSourceOS(found.recommendedSourceOS);
    if (found.recommendedTargetOS) setTargetOS(found.recommendedTargetOS);
  };

  const handleChangeSettings = (patch: Partial<BundleSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleAddCustomPath = (item: Omit<CustomPathItem, 'id'>) => {
    setCustomPaths((prev) => [
      ...prev,
      { ...item, id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` },
    ]);
  };

  const handleRemoveCustomPath = (id: string) => {
    setCustomPaths((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDownloadBundle = () => {
    const manifestConfig = buildManifestPreview(
      sourceOS,
      targetOS,
      selectedIds,
      customPaths,
      settings
    );

    const zipBlob = buildZipBlob([
      {
        name: 'Запустить_Ковчег_Windows.bat',
        content: generateWindowsLauncherBat(),
      },
      {
        name: 'Запустить_Ковчег_Mac_Linux.command',
        content: generateUnixLauncherSh(),
        executable: true,
      },
      {
        name: 'kovcheg_gui.py',
        content: generateDesktopGuiApp(sourceOS, targetOS, selectedIds, customPaths, settings),
        executable: true,
      },
      {
        name: 'collect_migration.py',
        content: generatePythonCollector(sourceOS, targetOS, selectedIds, customPaths, settings),
        executable: true,
      },
      {
        name: 'collect_windows.ps1',
        content: generatePowerShellCollector(
          sourceOS,
          targetOS,
          selectedIds,
          customPaths,
          settings
        ),
      },
      {
        name: 'collect_unix.sh',
        content: generateBashCollector(sourceOS, targetOS, selectedIds, customPaths, settings),
        executable: true,
      },
      {
        name: 'restore_migration.py',
        content: generateRestoreScript(sourceOS, targetOS, settings),
        executable: true,
      },
      {
        name: 'migration_config.json',
        content: JSON.stringify(manifestConfig, null, 2),
      },
      {
        name: 'README_ПЕРЕНОС.txt',
        content: generateReadmeText(sourceOS, targetOS, selectedIds, customPaths, settings),
      },
    ]);

    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${settings.bundleName}_Kovcheg_v3_Offline_Kit.zip`;
    a.click();
    URL.revokeObjectURL(url);

    setDownloadFeedback(
      `Скачан оффлайн-набор ${settings.bundleName}_Kovcheg_v3_Offline_Kit.zip — распакуйте и запустите локально без интернета.`
    );
    setTimeout(() => setDownloadFeedback(null), 5000);
  };

  return (
    <div
      id="top"
      className="min-h-screen flex flex-col text-[#171717] dark:text-[#e5f5e9]"
    >
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onDownloadBundle={handleDownloadBundle}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      {downloadFeedback && (
        <div
          role="status"
          className="bg-[#050505] dark:bg-[#00ff41] text-white dark:text-[#050505] border-b border-[#050505] dark:border-[#00ff41] text-xs font-bold px-6 py-2.5 text-center"
        >
          {downloadFeedback}
        </div>
      )}

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-6">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          <ConfigSidebar
            sourceOS={sourceOS}
            targetOS={targetOS}
            onChangeSourceOS={setSourceOS}
            onChangeTargetOS={setTargetOS}
            activePresetId={activePresetId}
            onApplyPreset={handleApplyPreset}
            settings={settings}
            onChangeSettings={handleChangeSettings}
            onAddCustomPath={handleAddCustomPath}
            theme={theme}
            onChangeTheme={setTheme}
          />

          <div className="flex-1 min-w-0 w-full">
            {activeView === 'catalog' && (
              <CatalogView
                sourceOS={sourceOS}
                targetOS={targetOS}
                selectedIds={selectedIds}
                customPaths={customPaths}
                settings={settings}
                onToggleItem={handleToggleItem}
                onSelectCategoryAll={handleSelectCategoryAll}
                onRemoveCustomPath={handleRemoveCustomPath}
                onGoToScripts={() => setActiveView('scripts')}
              />
            )}

            {activeView === 'structure' && (
              <StructureView
                sourceOS={sourceOS}
                targetOS={targetOS}
                selectedIds={selectedIds}
                customPaths={customPaths}
                settings={settings}
              />
            )}

            {activeView === 'scripts' && (
              <ScriptsView
                sourceOS={sourceOS}
                targetOS={targetOS}
                selectedIds={selectedIds}
                customPaths={customPaths}
                settings={settings}
                onDownloadBundle={handleDownloadBundle}
              />
            )}

            {activeView === 'inspector' && <InspectorView />}
          </div>
        </div>
      </main>
    </div>
  );
}
