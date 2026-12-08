import React, { useState } from 'react';
import { FolderPlus } from 'lucide-react';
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
    <aside className="w-full lg:w-[280px] shrink-0 space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Откуда собираем (текущий ПК)
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {OS_OPTIONS.map((os) => (
              <button
                key={os.id}
                type="button"
                onClick={() => onChangeSourceOS(os.id)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  sourceOS === os.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-2">
            Куда переносим (новая система)
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {OS_OPTIONS.map((os) => (
              <button
                key={os.id}
                type="button"
                onClick={() => onChangeTargetOS(os.id)}
                className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  targetOS === os.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
          {sourceOS !== targetOS && (
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Кросс-ОС режим: пути в <span className="font-mono text-slate-800">manifest.json</span> и{' '}
              <span className="font-mono text-slate-800">restore.py</span> будут переведены под структуру новой системы.
            </p>
          )}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
        <h2 className="text-xs font-semibold text-slate-700">Готовые профили сбора</h2>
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
                    ? 'bg-blue-50/70 border-blue-200 text-slate-900'
                    : 'bg-white border-transparent hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="text-xs font-semibold">{preset.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{preset.description}</div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
        <h2 className="text-xs font-semibold text-slate-700">Параметры единой папки</h2>

        <div>
          <label htmlFor="bundle-name" className="block text-xs text-slate-600 mb-1">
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
            className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-600 mb-1.5">Упаковка результата</label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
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
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="max-size-mb" className="block text-xs text-slate-600 mb-1">
            Макс. размер 1 файла (МБ, 0 = без лимита)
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
            className="w-full px-3 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        <div>
          <label htmlFor="custom-excludes" className="block text-xs text-slate-600 mb-1">
            Исключить маски (через запятую)
          </label>
          <input
            id="custom-excludes"
            type="text"
            placeholder="*.iso, *.dmg, *.mp4"
            value={settings.customExcludes}
            onChange={(e) => onChangeSettings({ customExcludes: e.target.value })}
            className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.encryptArchive}
              onChange={(e) => onChangeSettings({ encryptArchive: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              Зашифровать паролем (<span className="font-mono">.kovcheg</span>, Win/Mac/Linux)
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.excludeHeavyCaches}
              onChange={(e) => onChangeSettings({ excludeHeavyCaches: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              Пропускать тяжёлые кэши (<span className="font-mono">node_modules</span>, GPUCache)
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.includeChecksumManifest}
              onChange={(e) => onChangeSettings({ includeChecksumManifest: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              Считать SHA-256 и писать <span className="font-mono">manifest.json</span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.includeSystemPackages}
              onChange={(e) => onChangeSettings({ includeSystemPackages: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              Сохранить список программ (winget / brew / apt)
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.closeBrowsersPrompt}
              onChange={(e) => onChangeSettings({ closeBrowsersPrompt: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-700 leading-snug">
              Напомнить закрыть браузеры перед копированием
            </span>
          </label>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        {!showCustomForm ? (
          <button
            type="button"
            onClick={() => setShowCustomForm(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <FolderPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Добавить свою папку или файл</span>
          </button>
        ) : (
          <form onSubmit={handleSubmitCustom} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-800">Свой путь</h3>
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Отмена
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Название (напр. Мои проекты)"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              required
              placeholder={sourceOS === 'windows' ? 'Путь (D:\\Projects)' : 'Путь (~/Projects)'}
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="text"
              placeholder="Подпапка в архиве (необязательно)"
              value={customSubdir}
              onChange={(e) => setCustomSubdir(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={customPerm}
                onChange={(e) => setCustomPerm(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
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
      </section>
    </aside>
  );
};
