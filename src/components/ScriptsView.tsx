import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import { OS_LABELS } from '../data/catalog';
import { BundleSettings, CustomPathItem, ScriptEngine, TargetOS } from '../types/migration';
import {
  generateBashCollector,
  generateDesktopGuiApp,
  generatePowerShellCollector,
  generatePythonCollector,
  generateRestoreScript,
} from '../utils/scriptGenerator';

interface ScriptsViewProps {
  sourceOS: TargetOS;
  targetOS: TargetOS;
  selectedIds: string[];
  customPaths: CustomPathItem[];
  settings: BundleSettings;
  onDownloadBundle: () => void;
}

const ENGINE_TABS: Array<{ id: ScriptEngine; label: string; filename: string }> = [
  { id: 'gui', label: 'Десктоп-окно (GUI 3.0)', filename: 'kovcheg_gui.py' },
  { id: 'python', label: 'Python CLI', filename: 'collect_migration.py' },
  { id: 'powershell', label: 'PowerShell (Win)', filename: 'collect_windows.ps1' },
  { id: 'bash', label: 'Bash (Linux / Mac)', filename: 'collect_unix.sh' },
  { id: 'restore', label: 'Восстановление', filename: 'restore_migration.py' },
];

export const ScriptsView: React.FC<ScriptsViewProps> = ({
  sourceOS,
  targetOS,
  selectedIds,
  customPaths,
  settings,
  onDownloadBundle,
}) => {
  const [engine, setEngine] = useState<ScriptEngine>('gui');
  const [copied, setCopied] = useState(false);

  const activeMeta = ENGINE_TABS.find((t) => t.id === engine) || ENGINE_TABS[0];

  const scriptContent = useMemo(() => {
    if (engine === 'gui') {
      return generateDesktopGuiApp(sourceOS, targetOS, selectedIds, customPaths, settings);
    }
    if (engine === 'python') {
      return generatePythonCollector(sourceOS, targetOS, selectedIds, customPaths, settings);
    }
    if (engine === 'powershell') {
      return generatePowerShellCollector(sourceOS, targetOS, selectedIds, customPaths, settings);
    }
    if (engine === 'bash') {
      return generateBashCollector(sourceOS, targetOS, selectedIds, customPaths, settings);
    }
    return generateRestoreScript(sourceOS, targetOS, settings);
  }, [engine, sourceOS, targetOS, selectedIds, customPaths, settings]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(scriptContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([scriptContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeMeta.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runCommandHint = useMemo(() => {
    if (engine === 'gui')
      return 'python3 kovcheg_gui.py  (или готовый .exe / Linux бинарник в GitHub Releases)';
    if (engine === 'python') return 'python3 collect_migration.py';
    if (engine === 'powershell')
      return 'powershell -ExecutionPolicy Bypass -File .\\collect_windows.ps1';
    if (engine === 'bash') return 'chmod +x collect_unix.sh && ./collect_unix.sh';
    return 'python3 restore_migration.py --dry-run';
  }, [engine]);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
        <div className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#050505] dark:border-[#00ff41]">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tracking-[-0.05em]">
              Автономная оффлайн-программа и скрипты 3.0
            </h1>
            <p className="text-xs text-[#696969] dark:text-[#6b9e78]">
              Скачайте настроенный под маршрут {OS_LABELS[sourceOS]} → {OS_LABELS[targetOS]} набор
              скриптов или готовые бинарники Ковчег 3.0 из Releases.
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadBundle}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-[#050505] text-white hover:bg-white hover:text-[#050505] dark:bg-[#00ff41] dark:text-[#050505] dark:hover:bg-[#050505] dark:hover:text-[#00ff41] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Скачать весь оффлайн-набор (.zip)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#050505] dark:divide-[#00ff41] text-xs">
          <div className="p-5 space-y-1">
            <div className="font-bold text-[#050505] dark:text-[#00ff41]">01. Запустите на старом ПК</div>
            <p className="text-[11px] text-[#696969] dark:text-[#6b9e78] leading-relaxed">
              Откройте{' '}
              <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                Kovcheg-Windows.exe
              </span>{' '}
              /{' '}
              <span className="text-[#050505] dark:text-[#00ff41] font-semibold">Kovcheg-Linux</span>{' '}
              или{' '}
              <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                Запустить_Ковчег_Windows.bat
              </span>
              .
            </p>
          </div>
          <div className="p-5 space-y-1">
            <div className="font-bold text-[#050505] dark:text-[#00ff41]">
              02. Сохраните проекты и систему
            </div>
            <p className="text-[11px] text-[#696969] dark:text-[#6b9e78] leading-relaxed">
              Сложите архивы со старой Windows и старых Linux-систем на внешний диск — в каждом
              будет{' '}
              <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                ОТКРЫТЬ_АРХИВ.html
              </span>{' '}
              и{' '}
              <span className="text-[#050505] dark:text-[#00ff41] font-semibold">manifest.json</span>.
            </p>
          </div>
          <div className="p-5 space-y-1">
            <div className="font-bold text-[#050505] dark:text-[#00ff41]">
              03. Перенесите или ищите позже
            </div>
            <p className="text-[11px] text-[#696969] dark:text-[#6b9e78] leading-relaxed">
              Восстановите ключи, закладки и проекты на новом Linux, а остальное храните как
              оффлайн-капсулу прошлой жизни.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
        <div className="p-4 border-b border-[#050505] dark:border-[#00ff41] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ENGINE_TABS.map((tab) => {
              const active = engine === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEngine(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold border border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505]'
                      : 'bg-white text-[#171717] hover:bg-[#050505] hover:text-white dark:bg-[#050505] dark:text-[#e5f5e9] dark:hover:bg-[#00ff41] dark:hover:text-[#050505]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#050505] dark:border-[#00ff41] bg-white dark:bg-[#050505] text-[#050505] dark:text-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Скопировано</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Копировать код</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadSingle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-[#050505] text-white hover:bg-white hover:text-[#050505] dark:bg-[#00ff41] dark:text-[#050505] dark:hover:bg-[#050505] dark:hover:text-[#00ff41] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скачать {activeMeta.filename}</span>
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#050505] border-b border-[#3a3a3a] dark:border-[#1a3d24] flex items-center gap-2.5 text-xs text-[#e8e8e8] dark:text-[#b8f5c7]">
          <Terminal className="w-3.5 h-3.5 text-[#8e8e8e] dark:text-[#00ff41] shrink-0" aria-hidden="true" />
          <span className="text-[#8e8e8e] dark:text-[#6b9e78]">Запуск:</span>
          <span className="text-white dark:text-[#00ff41] select-all">{runCommandHint}</span>
        </div>

        <pre className="p-4 bg-[#050505] text-[#e8e8e8] dark:text-[#b8f5c7] text-xs overflow-auto max-h-[540px] leading-relaxed">
          <code>{scriptContent}</code>
        </pre>
      </div>
    </div>
  );
};
