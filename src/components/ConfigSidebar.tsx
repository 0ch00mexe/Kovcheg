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
        customSubdir.trim() ||
        `07_Custom/${customName.trim().replace(/[^a-zA-Zа-яА-Я0-9_-]/g, '_')}`,
      preservePermissions: customPerm,
    });
    setCustomName('');
    setCustomPath('');
    setCustomSubdir('');
    setCustomPerm(false);
    setShowCustomForm(false);
  };

  return (
    <aside className="w-full lg:w-[296px] shrink-0 space-y-5">
      <section className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] p-4 space-y-4">
        <div>
          <label className="block text-xs font-bold text-[#050505] dark:text-[#00ff41] mb-2">
            Откуда собираем (текущий ПК)
          </label>
          <div className="grid grid-cols-3 border-t border-l border-[#050505] dark:border-[#00ff41]">
            {OS_OPTIONS.map((os) => (
              <button
                key={os.id}
                type="button"
                onClick={() => onChangeSourceOS(os.id)}
                className={`px-2 py-2 text-xs font-semibold border-r border-b border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap cursor-pointer ${
                  sourceOS === os.id
                    ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505]'
                    : 'bg-white text-[#171717] hover:bg-[#f2f2f2] dark:bg-[#050505] dark:text-[#e5f5e9] dark:hover:bg-[#0a110b]'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#050505] dark:text-[#00ff41] mb-2">
            Куда переносим (новая ОС)
          </label>
          <div className="grid grid-cols-3 border-t border-l border-[#050505] dark:border-[#00ff41]">
            {OS_OPTIONS.map((os) => (
              <button
                key={os.id}
                type="button"
                onClick={() => onChangeTargetOS(os.id)}
                className={`px-2 py-2 text-xs font-semibold border-r border-b border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap cursor-pointer ${
                  targetOS === os.id
                    ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505]'
                    : 'bg-white text-[#171717] hover:bg-[#f2f2f2] dark:bg-[#050505] dark:text-[#e5f5e9] dark:hover:bg-[#0a110b]'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
          {sourceOS !== targetOS && (
            <p className="mt-2.5 text-[11px] text-[#696969] dark:text-[#6b9e78] leading-relaxed">
              Кросс-ОС режим: пути в{' '}
              <span className="text-[#050505] dark:text-[#00ff41] font-semibold">manifest.json</span> и{' '}
              <span className="text-[#050505] dark:text-[#00ff41] font-semibold">restore.py</span>{' '}
              автоматически переведены под структуру новой ОС.
            </p>
          )}
        </div>
      </section>

      <section className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
        <div className="px-4 py-2.5 border-b border-[#050505] dark:border-[#00ff41] bg-[#050505] dark:bg-[#00ff41] text-white dark:text-[#050505]">
          <h2 className="text-xs font-bold">Сценарии Ковчега 3.0</h2>
        </div>
        <div className="divide-y divide-[#c9c9c9] dark:divide-[#1a3d24]">
          {MIGRATION_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.id)}
                className={`group w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505]'
                    : 'bg-white dark:bg-[#050505] text-[#050505] dark:text-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505]'
                }`}
              >
                <div className="text-xs font-bold">{preset.name}</div>
                <div
                  className={`text-[11px] mt-1 leading-snug ${
                    active
                      ? 'text-[#d8d8d8] dark:text-[#05290d]'
                      : 'text-[#696969] dark:text-[#6b9e78] group-hover:text-[#d8d8d8] dark:group-hover:text-[#05290d]'
                  }`}
                >
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] p-4 space-y-3.5">
        <h2 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">Параметры архива</h2>

        <div>
          <label
            htmlFor="bundle-name"
            className="block text-[11px] text-[#696969] dark:text-[#6b9e78] mb-1"
          >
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
            className="w-full px-3 py-1.5 text-xs bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] focus:outline-none focus:bg-[#f2f2f2] dark:focus:bg-[#0a110b]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#696969] dark:text-[#6b9e78] mb-1.5">
            Упаковка результата
          </label>
          <div className="grid grid-cols-3 border-t border-l border-[#050505] dark:border-[#00ff41]">
            {[
              { id: 'folder' as const, label: 'Папка' },
              { id: 'zip' as const, label: '.zip' },
              { id: 'tar.gz' as const, label: '.tar.gz' },
            ].map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                onClick={() => onChangeSettings({ archiveFormat: fmt.id })}
                className={`px-2 py-1.5 text-xs font-semibold border-r border-b border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap cursor-pointer ${
                  settings.archiveFormat === fmt.id
                    ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505]'
                    : 'bg-white text-[#171717] hover:bg-[#f2f2f2] dark:bg-[#050505] dark:text-[#e5f5e9] dark:hover:bg-[#0a110b]'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="max-size-mb"
              className="block text-[11px] text-[#696969] dark:text-[#6b9e78] mb-1"
            >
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
              className="w-full px-2.5 py-1.5 text-xs tabular-nums bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] focus:outline-none focus:bg-[#f2f2f2] dark:focus:bg-[#0a110b]"
            />
          </div>
          <div>
            <label
              htmlFor="custom-excludes"
              className="block text-[11px] text-[#696969] dark:text-[#6b9e78] mb-1"
            >
              Исключения
            </label>
            <input
              id="custom-excludes"
              type="text"
              placeholder="*.iso, *.dmg"
              value={settings.customExcludes}
              onChange={(e) => onChangeSettings({ customExcludes: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] focus:outline-none focus:bg-[#f2f2f2] dark:focus:bg-[#0a110b]"
            />
          </div>
        </div>

        <div className="space-y-2.5 pt-3 border-t border-[#c9c9c9] dark:border-[#1a3d24]">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.exportReadableBrowsers}
              onChange={(e) => onChangeSettings({ exportReadableBrowsers: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 accent-[#050505] dark:accent-[#00ff41]"
            />
            <span className="text-[11px] text-[#171717] dark:text-[#e5f5e9] leading-snug">
              Экспорт <span className="font-bold">ВСЕ_ЗАКЛАДКИ.html</span> и истории сайтов
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.exportHiddenSystemSecrets}
              onChange={(e) => onChangeSettings({ exportHiddenSystemSecrets: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 accent-[#050505] dark:accent-[#00ff41]"
            />
            <span className="text-[11px] text-[#171717] dark:text-[#e5f5e9] leading-snug">
              Wi-Fi пароли, переменные ENV, Записки и <span className="font-bold">/etc</span> Linux
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.buildTimeCapsuleHtml}
              onChange={(e) => onChangeSettings({ buildTimeCapsuleHtml: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 accent-[#050505] dark:accent-[#00ff41]"
            />
            <span className="text-[11px] text-[#171717] dark:text-[#e5f5e9] leading-snug">
              Создать оффлайн-портал <span className="font-bold">ОТКРЫТЬ_АРХИВ.html</span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoScanProjects}
              onChange={(e) => onChangeSettings({ autoScanProjects: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 accent-[#050505] dark:accent-[#00ff41]"
            />
            <span className="text-[11px] text-[#171717] dark:text-[#e5f5e9] leading-snug">
              Радар проектов Cursor / Codex / Git и индекс
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.encryptArchive}
              onChange={(e) => onChangeSettings({ encryptArchive: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 accent-[#050505] dark:accent-[#00ff41]"
            />
            <span className="text-[11px] text-[#171717] dark:text-[#e5f5e9] leading-snug">
              Зашифровать паролем (<span className="font-bold">.kovcheg</span>)
            </span>
          </label>

          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.excludeHeavyCaches}
              onChange={(e) => onChangeSettings({ excludeHeavyCaches: e.target.checked })}
              className="mt-0.5 h-3.5 w-3.5 accent-[#050505] dark:accent-[#00ff41]"
            />
            <span className="text-[11px] text-[#171717] dark:text-[#e5f5e9] leading-snug">
              Пропускать кэши (<span className="font-bold">node_modules</span>,{' '}
              <span className="font-bold">.gguf</span>)
            </span>
          </label>
        </div>
      </section>

      <section className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] p-4 space-y-3">
        {!showCustomForm ? (
          <button
            type="button"
            onClick={() => setShowCustomForm(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#050505] dark:text-[#00ff41] bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Добавить свою папку</span>
          </button>
        ) : (
          <form onSubmit={handleSubmitCustom} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">Свой путь</h3>
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="text-xs text-[#696969] dark:text-[#6b9e78] hover:text-[#050505] dark:hover:text-[#00ff41] cursor-pointer"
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
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] focus:outline-none"
            />
            <input
              type="text"
              required
              placeholder={sourceOS === 'windows' ? 'Путь (D:\\Projects)' : 'Путь (~/projects)'}
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] focus:outline-none"
            />
            <input
              type="text"
              placeholder="Подпапка в архиве (необязательно)"
              value={customSubdir}
              onChange={(e) => setCustomSubdir(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] focus:outline-none"
            />
            <label className="flex items-center gap-2 text-[11px] text-[#171717] dark:text-[#e5f5e9] cursor-pointer">
              <input
                type="checkbox"
                checked={customPerm}
                onChange={(e) => setCustomPerm(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#050505] dark:accent-[#00ff41]"
              />
              <span>Сохранять права доступа (chmod)</span>
            </label>
            <button
              type="submit"
              className="w-full py-2 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-[#050505] text-white hover:bg-white hover:text-[#050505] dark:bg-[#00ff41] dark:text-[#050505] dark:hover:bg-[#050505] dark:hover:text-[#00ff41] transition-colors cursor-pointer"
            >
              Добавить в сбор
            </button>
          </form>
        )}

        <PWAInstallButton />

        <div className="pt-3 border-t border-[#c9c9c9] dark:border-[#1a3d24] flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Тема экрана</span>
          <div className="grid grid-cols-2 border-t border-l border-[#050505] dark:border-[#00ff41]">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`px-2.5 py-1 text-[11px] font-semibold border-r border-b border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap cursor-pointer ${
                theme === 'light'
                  ? 'bg-[#050505] text-white'
                  : 'bg-white text-[#696969] hover:text-[#050505] dark:bg-[#050505] dark:text-[#6b9e78] dark:hover:text-[#00ff41]'
              }`}
            >
              ◐ Светлая
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`px-2.5 py-1 text-[11px] font-semibold border-r border-b border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#00ff41] text-[#050505]'
                  : 'bg-white text-[#696969] hover:text-[#050505] dark:bg-[#050505] dark:text-[#6b9e78] dark:hover:text-[#00ff41]'
              }`}
            >
              ◑ Матрица
            </button>
          </div>
        </div>
      </section>
    </aside>
  );
};
