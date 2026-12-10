import React, { useState } from 'react';
import { FolderPlus, Moon, Sun } from 'lucide-react';
import { MIGRATION_PRESETS } from '../data/catalog';
import { BundleSettings, CustomPathItem, TargetOS } from '../types/migration';
import { PWAInstallButton } from './OfflineControls';

interface ConfigSidebarProps {
  sourceOS: TargetOS;
  targetOS: TargetOS;
  onChangeSourceOS: (os: TargetOS) => void;
  onChangeTargetOS: (os: TargetOS) => void;
  activePresetId: string | null;
  onApplyPreset: (presetId: string) => void;
  settings: BundleSettings;
  onChangeSettings: (patch: Partial<BundleSettings>) => void;
  onAddCustomPath: (item: Omit<CustomPathItem, 'id'>) => void;
  theme: 'light' | 'dark';
  onChangeTheme: (theme: 'light' | 'dark') => void;
}

const OS_OPTIONS: Array<{ id: TargetOS; label: string }> = [
  { id: 'windows', label: 'Windows' },
  { id: 'macos', label: 'macOS' },
  { id: 'linux', label: 'Linux' },
];

export const ConfigSidebar: React.FC<ConfigSidebarProps> = ({
  sourceOS,
  targetOS,
  onChangeSourceOS,
  onChangeTargetOS,
  activePresetId,
  onApplyPreset,
  settings,
  onChangeSettings,
  onAddCustomPath,
  theme,
  onChangeTheme,
}) => {
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPath, setCustomPath] = useState('');
  const [customSubdir, setCustomSubdir] = useState('');
  const [customPerm, setCustomPerm] = useState(false);

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customPath.trim()) return;
    onAddCustomPath({
      name: customName.trim(),
      sourcePath: customPath.trim(),
      targetSubdir:
        customSubdir.trim() || `07_Custom/${customName.trim().replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_')}`,
      preservePermissions: customPerm,
    });
    setCustomName('');
    setCustomPath('');
    setCustomSubdir('');
    setCustomPerm(false);
    setShowCustomForm(false);
  };

  return (
    <aside className="w-full lg:w-[292px] shrink-0 space-y-5">
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Откуда собираем (текущий ПК)
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            {OS_OPTIONS.map((os) => (
              <button
                key={os.id}
                type="button"
                onClick={() => onChangeSourceOS(os.id)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  sourceOS === os.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Куда переносим (новая система)
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            {OS_OPTIONS.map((os) => (
              <button
                key={os.id}
                type="button"
                onClick={() => onChangeTargetOS(os.id)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  targetOS === os.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
          {sourceOS !== targetOS && (
            <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Кросс-ОС режим: пути в{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">manifest.json</span> и{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">restore.py</span>{' '}
              автоматически переведены под структуру новой ОС.
            </p>
          )}
        </div>
      </section>

      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
        <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Сценарии Ковчега 2.0</h2>
        <div className="space-y-1.5">
          {MIGRATION_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors ${
                  active
                    ? 'bg-blue-50/80 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800 text-slate-950 dark:text-white'
                    : 'bg-white dark:bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="text-xs font-semibold">{preset.name}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-3.5">
        <h2 className="text-xs font-semibold text-slate-700 dark:text-slate-300">Параметры архива</h2>

        <div>
          <label htmlFor="bundle-name" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
            Имя папки переноса
          </label>
          <input
            id="bundle-name"
            type="text"
            value={settings.bundleName}
            onChange={(e) =>
              onChangeSettings({
                bundleName: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') || 'PC_Migration',
              })
            }
            className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-950"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">Упаковка результата</label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg">
            {[
              { id: 'folder' as const, label: 'Папка' },
              { id: 'zip' as const, label: '.zip' },
              { id: 'tar.gz' as const, label: '.tar.gz' },
            ].map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onChangeSettings({ archiveFormat: fmt.id })}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  settings.archiveFormat === fmt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="max-size-mb" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Лимит (МБ, 0=∞)
            </label>
            <input
              id="max-size-mb"
              type="number"
              min={0}
              step={50}
              value={settings.maxFileSizeMb}
              onChange={(e) =>
                onChangeSettings({
                  maxFileSizeMb: Math.max(0, Number.parseInt(e.target.value || '0', 10) || 0),
                })
              }
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label htmlFor="custom-excludes" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Исключения
            </label>
            <input
              id="custom-excludes"
              type="text"
              placeholder="*.iso, *.dmg"
              value={settings.customExcludes}
              onChange={(e) => onChangeSettings({ customExcludes: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.exportReadableBrowsers}
              onChange={(e) => onChangeSettings({ exportReadableBrowsers: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
              Экспорт <span className="font-mono">ВСЕ_ЗАКЛАДКИ.html</span> и топ-истории сайтов
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.exportHiddenSystemSecrets}
              onChange={(e) => onChangeSettings({ exportHiddenSystemSecrets: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
              Спасти Wi-Fi пароли, переменные ENV, Записки и <span className="font-mono">/etc</span> Linux
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.buildTimeCapsuleHtml}
              onChange={(e) => onChangeSettings({ buildTimeCapsuleHtml: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
              Создать оффлайн-портал <span className="font-mono">ОТКРЫТЬ_АРХИВ.html</span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoScanProjects}
              onChange={(e) => onChangeSettings({ autoScanProjects: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
              Просканировать проекты Cursor / Codex / Git и записать индекс
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.encryptArchive}
              onChange={(e) => onChangeSettings({ encryptArchive: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
              Зашифровать паролем (<span className="font-mono">.kovcheg</span>)
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.excludeHeavyCaches}
              onChange={(e) => onChangeSettings({ excludeHeavyCaches: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
              Пропускать тяжёлые кэши (<span className="font-mono">node_modules</span>, <span className="font-mono">.gguf</span>)
            </span>
          </label>
        </div>
      </section>

      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-3">
        {!showCustomForm ? (
          <button
            type="button"
            onClick={() => setShowCustomForm(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Добавить свою папку с проектами</span>
          </button>
        ) : (
          <form onSubmit={handleSubmitCustom} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">Свой путь</h3>
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Отмена
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Название (напр. Проекты Cursor)"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              required
              placeholder={sourceOS === 'windows' ? 'Путь (D:\\Projects)' : 'Путь (~/projects)'}
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              placeholder="Подпапка в архиве (необязательно)"
              value={customSubdir}
              onChange={(e) => setCustomSubdir(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={customPerm}
                onChange={(e) => setCustomPerm(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600"
              />
              <span>Сохранять права доступа (chmod)</span>
            </label>
            <button
              type="submit"
              className="w-full py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Добавить в сбор
            </button>
          </form>
        )}

        <PWAInstallButton />

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Оформление</span>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-lg">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Светлая</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                theme === 'dark'
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Тёмная</span>
            </button>
          </div>
        </div>
      </section>
    </aside>
  );
};
