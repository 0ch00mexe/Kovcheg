import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Search, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS, MIGRATION_ITEMS, OS_LABELS } from '../data/catalog';
import { BundleSettings, CategoryId, CustomPathItem, TargetOS } from '../types/migration';

interface CatalogViewProps {
  sourceOS: TargetOS;
  targetOS: TargetOS;
  selectedIds: string[];
  customPaths: CustomPathItem[];
  settings: BundleSettings;
  onToggleItem: (id: string) => void;
  onSelectCategoryAll: (category: CategoryId | 'all', select: boolean) => void;
  onRemoveCustomPath: (id: string) => void;
  onGoToScripts: () => void;
}

const CATEGORY_TABS: Array<{ id: CategoryId | 'all'; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'ai', label: 'Нейросети и ИИ' },
  { id: 'browsers', label: 'Браузеры' },
  { id: 'personal', label: 'Личные файлы' },
  { id: 'keys', label: 'Ключи и терминал' },
  { id: 'devtools', label: 'Редакторы и код' },
  { id: 'apps', label: 'Софт и заметки' },
  { id: 'system', label: 'Архив и система' },
];

export const CatalogView: React.FC<CatalogViewProps> = ({
  sourceOS,
  targetOS,
  selectedIds,
  customPaths,
  settings,
  onToggleItem,
  onSelectCategoryAll,
  onRemoveCustomPath,
  onGoToScripts,
}) => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const availableForOS = useMemo(
    () => MIGRATION_ITEMS.filter((item) => Boolean(item.paths[sourceOS])),
    [sourceOS]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return availableForOS.filter((item) => {
      const catMatch = activeCategory === 'all' || item.category === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      const srcPath = (item.paths[sourceOS] || '').toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        srcPath.includes(q) ||
        item.preserves.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [availableForOS, activeCategory, search, sourceOS]);

  const counts = useMemo(() => {
    const picked = availableForOS.filter((i) => selectedSet.has(i.id));
    return {
      total: picked.length + customPaths.length,
      ai: picked.filter((i) => i.category === 'ai').length,
      browsers: picked.filter((i) => i.category === 'browsers').length,
      keysAndDev: picked.filter((i) => i.category === 'keys' || i.category === 'devtools').length,
      v2Exports:
        (settings.exportReadableBrowsers ? 1 : 0) +
        (settings.exportHiddenSystemSecrets ? 1 : 0) +
        (settings.buildTimeCapsuleHtml ? 1 : 0) +
        (settings.autoScanProjects ? 1 : 0),
    };
  }, [availableForOS, selectedSet, customPaths.length, settings]);

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold text-slate-950 dark:text-white tracking-tight leading-tight">
              Архив прошлой системы и переезд без потерь
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Собирает не только документы и фото, но и неявные ценности: чаты и конфиги нейросетей (Codex, Cursor, Claude, Gemini, LM Studio), закладки всех браузеров, Записки Windows, Wi-Fi пароли, переменные ENV, историю терминала и ваши проекты.
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1">
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {OS_LABELS[sourceOS]} → {OS_LABELS[targetOS]}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-700 dark:text-slate-300">{settings.bundleName}/</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {settings.maxFileSizeMb > 0 ? `До ${settings.maxFileSizeMb} МБ/файл` : 'Без лимита файла'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Только копирование, 100% оффлайн</span>
              {settings.encryptArchive && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Шифрование .kovcheg</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToScripts}
            className="px-4 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 self-start"
          >
            Открыть оффлайн-программу
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Выбрано модулей</div>
            <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {counts.total}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              из {availableForOS.length} доступных + {customPaths.length} своих
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Нейросети и ИИ</div>
            <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {counts.ai}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Codex, Cursor, Claude, LM Studio
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Браузеры и ключи</div>
            <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {counts.browsers} / {counts.keysAndDev}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Браузеры · SSH, Git, IDE, ENV
            </div>
          </div>
          <div className="space-y-0.5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Умные экспорты 2.0</div>
            <div className="font-display text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {counts.v2Exports} / 4
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Закладки · Секреты · Портал · Проекты
            </div>
          </div>
        </div>
      </section>

      {sourceOS === 'windows' && targetOS === 'linux' && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-950 dark:text-white">
              Чек-лист переезда Windows → Linux
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Что важно сделать перед форматированием Windows
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-slate-400 leading-relaxed pt-1 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-1 pt-2">
              <div className="font-semibold text-slate-900 dark:text-slate-200">
                01. Пароли Chrome / Edge / Яндекс
              </div>
              <p>
                Закладки и история переедут автоматически в{' '}
                <span className="font-mono text-slate-800 dark:text-slate-200">ВСЕ_ЗАКЛАДКИ.html</span>, а пароли Chromium на Windows зашифрованы DPAPI — откройте{' '}
                <span className="font-mono text-slate-800 dark:text-slate-200">chrome://password-manager/settings</span> и сохраните CSV в папку архива.
              </p>
            </div>
            <div className="space-y-1 pt-2">
              <div className="font-semibold text-slate-900 dark:text-slate-200">
                02. Проекты Cursor, Codex и Git
              </div>
              <p>
                В десктоп-версии откройте вкладку <span className="font-medium text-slate-900 dark:text-slate-200">«Радар проектов»</span> — Ковчег найдёт проекты на всех дисках (C:, D:) и из истории Cursor/VS Code, отметив <span className="font-mono text-slate-800 dark:text-slate-200">.env</span> и незакоммиченный код.
              </p>
            </div>
            <div className="space-y-1 pt-2">
              <div className="font-semibold text-slate-900 dark:text-slate-200">
                03. Капсула времени на годы вперёд
              </div>
              <p>
                После сбора в корне папки появится{' '}
                <span className="font-mono text-slate-800 dark:text-slate-200">ОТКРЫТЬ_АРХИВ.html</span> — открывайте его на Linux в любом браузере, чтобы искать старые заметки, Wi-Fi пароли, программы и файлы без восстановления всей системы.
              </p>
            </div>
          </div>
        </section>
      )}

      <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200/90 dark:border-slate-800 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg overflow-x-auto">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex-1 sm:w-56">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск: codex, cursor, wifi..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-950"
              />
            </div>

            <button
              type="button"
              onClick={() => onSelectCategoryAll(activeCategory, true)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap shrink-0"
            >
              Выбрать все
            </button>
            <button
              type="button"
              onClick={() => onSelectCategoryAll(activeCategory, false)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap shrink-0"
            >
              Снять
            </button>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Ничего не найдено по запросу «{search}»
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Сбросьте фильтр или добавьте свою папку с проектами через боковую панель слева.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredItems.map((item) => {
              const checked = selectedSet.has(item.id);
              const sourcePath = item.paths[sourceOS] || '';
              const targetPath = item.paths[targetOS] || sourcePath;
              const isCrossMapped = sourceOS !== targetOS && Boolean(item.paths[targetOS]);

              return (
                <div
                  key={item.id}
                  onClick={() => onToggleItem(item.id)}
                  role="checkbox"
                  aria-checked={checked}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      onToggleItem(item.id);
                    }
                  }}
                  className={`px-5 py-4 flex items-start gap-4 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                    checked
                      ? 'bg-blue-50/40 dark:bg-blue-950/25 hover:bg-blue-50/65 dark:hover:bg-blue-950/40'
                      : 'bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-blue-600 border-blue-600 dark:bg-blue-500 dark:border-blue-500 text-white dark:text-slate-950'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2.6} aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-semibold text-slate-950 dark:text-slate-100">
                          {item.name}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {item.estimatedNote}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {item.description}
                    </p>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-xs pt-0.5">
                      <span className="font-mono text-[11px] text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/90 px-2 py-0.5 rounded truncate max-w-full">
                        {sourcePath}
                      </span>
                      <span className="text-slate-400 hidden sm:inline" aria-hidden="true">
                        →
                      </span>
                      <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {settings.bundleName}/{item.targetSubdir}
                      </span>
                    </div>

                    {isCrossMapped && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        На {OS_LABELS[targetOS]} восстановится в:{' '}
                        <span className="font-mono text-slate-800 dark:text-slate-200">{targetPath}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                      <span className="text-slate-700 dark:text-slate-300 font-medium">Сохраняет:</span>
                      {item.preserves.map((p, idx) => (
                        <React.Fragment key={p}>
                          {idx > 0 && <span aria-hidden="true">·</span>}
                          <span>{p}</span>
                        </React.Fragment>
                      ))}
                    </div>

                    {item.warningNote && checked && (
                      <div className="flex items-start gap-2 pt-1 text-xs text-amber-800 dark:text-amber-300">
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{item.warningNote}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {customPaths.length > 0 && (
        <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Пользовательские папки и проекты ({customPaths.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {customPaths.map((custom) => (
              <div
                key={custom.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {custom.name}
                    </span>
                    {custom.preservePermissions && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">· Сохранить chmod</span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-400 truncate">
                    {custom.sourcePath} → {settings.bundleName}/{custom.targetSubdir}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveCustomPath(custom.id)}
                  aria-label={`Удалить ${custom.name}`}
                  className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
