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
  { id: 'gui', label: 'Десктоп-приложение (GUI оффлайн)', filename: 'kovcheg_gui.py' },
  { id: 'python', label: 'Python CLI (Win / Mac / Linux)', filename: 'collect_migration.py' },
  { id: 'powershell', label: 'PowerShell (Windows)', filename: 'collect_windows.ps1' },
  { id: 'bash', label: 'Bash (Linux / macOS)', filename: 'collect_unix.sh' },
  { id: 'restore', label: 'Восстановление (restore.py)', filename: 'restore_migration.py' },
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
      // Fallback ignored if clipboard blocked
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
    if (engine === 'gui') return 'python3 kovcheg_gui.py  (открывает окно программы без браузера и интернета)';
    if (engine === 'python') return 'python3 collect_migration.py';
    if (engine === 'powershell')
      return 'powershell -ExecutionPolicy Bypass -File .\\collect_windows.ps1';
    if (engine === 'bash') return 'chmod +x collect_unix.sh && ./collect_unix.sh';
    return 'python3 restore_migration.py --dry-run';
  }, [engine]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Автономная оффлайн-программа и скрипты
            </h1>
            <p className="text-sm text-slate-600">
              Скачайте <span className="font-mono text-slate-900">kovcheg_gui.py</span> (окно с кнопками и прогресс-баром) или нативный скрипт под {OS_LABELS[sourceOS]} → {OS_LABELS[targetOS]} — всё работает полностью оффлайн без интернета.
            </p>
          </div>
          <button
            type="button"
            onClick={onDownloadBundle}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Скачать весь оффлайн-набор (.zip)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">01. Запустите локально без интернета</div>
            <p className="text-slate-600 leading-relaxed">
              Откройте <span className="font-mono text-slate-800">Запустить_Ковчег_Windows.bat</span> (или <span className="font-mono text-slate-800">kovcheg_gui.py</span>) — откроется локальное окно без браузера и сети.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">02. Перенесите на физический носитель</div>
            <p className="text-slate-600 leading-relaxed">
              Скопируйте получившуюся папку (или зашифрованный файл <span className="font-mono text-slate-800">.kovcheg</span>) на флешку, внешний SSD или локальный диск.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">03. Разверните на новой системе</div>
            <p className="text-slate-600 leading-relaxed">
              Откройте вторую вкладку в <span className="font-mono text-slate-800">kovcheg_gui.py</span> или запустите <span className="font-mono text-slate-800">restore_migration.py</span>.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {ENGINE_TABS.map((tab) => {
              const active = engine === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEngine(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Скачать {activeMeta.filename}</span>
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 bg-slate-950 border-b border-slate-800 flex items-center gap-2.5 text-xs font-mono text-slate-300">
          <Terminal className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="text-slate-500">Запуск:</span>
          <span className="text-slate-100 select-all">{runCommandHint}</span>
        </div>

        <pre className="p-4 bg-slate-900 text-slate-100 text-xs font-mono overflow-auto max-h-[540px] leading-relaxed">
          <code>{scriptContent}</code>
        </pre>
      </div>
    </div>
  );
};
