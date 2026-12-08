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
  { id: 'personal', label: 'Личные файлы' },
  { id: 'browsers', label: 'Браузеры' },
  { id: 'keys', label: 'Ключи и сеть' },
  { id: 'devtools', label: 'Редакторы и IDE' },
  { id: 'apps', label: 'Приложения' },
  { id: 'system', label: 'Программы' },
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

  const activeSelectedCount = useMemo(
    () => availableForOS.filter((i) => selectedSet.has(i.id)).length + customPaths.length,
    [availableForOS, selectedSet, customPaths.length]
  );

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Сбор важных файлов и настроек в одну папку
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
            <span className="tabular-nums font-medium text-slate-900">
              Выбрано модулей: {activeSelectedCount}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Маршрут: {OS_LABELS[sourceOS]} → {OS_LABELS[targetOS]}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700">{settings.bundleName}/</span>
            <span aria-hidden="true">·</span>
            <span>
              {settings.maxFileSizeMb > 0 ? `До ${settings.maxFileSizeMb} МБ/файл` : 'Без лимита размера'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Только локально (без сети и облака)</span>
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
          className="px-4 py-2 text-sm font-medium text-slate-900 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          Открыть оффлайн-программу
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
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
            <div className="relative flex-1 sm:w-56">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по пути или программе..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>

            <button
              type="button"
              onClick={() => onSelectCategoryAll(activeCategory, true)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap shrink-0"
            >
              Выбрать все
            </button>
            <button
              type="button"
              onClick={() => onSelectCategoryAll(activeCategory, false)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg whitespace-nowrap shrink-0"
            >
              Снять
            </button>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-800">Ничего не найдено по запросу «{search}»</p>
            <p className="text-xs text-slate-500">
              Сбросьте поиск или добавьте нужную папку вручную через боковую панель.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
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
                    checked ? 'bg-blue-50/35 hover:bg-blue-50/55' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-white border-slate-300 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-semibold text-slate-900">{item.name}</span>
                        <span className="text-xs text-slate-500">
                          {CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums shrink-0">
                        {item.estimatedNote}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-xs pt-0.5">
                      <span className="font-mono text-[11px] text-slate-800 bg-slate-100 px-2 py-0.5 rounded truncate max-w-full">
                        {sourcePath}
                      </span>
                      <span className="text-slate-400 hidden sm:inline" aria-hidden="true">
                        →
                      </span>
                      <span className="font-mono text-[11px] text-slate-600 truncate">
                        {settings.bundleName}/{item.targetSubdir}
                      </span>
                    </div>

                    {isCrossMapped && (
                      <div className="text-[11px] text-slate-600">
                        На {OS_LABELS[targetOS]} восстановится в:{' '}
                        <span className="font-mono text-slate-800">{targetPath}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 pt-0.5">
                      <span className="text-slate-700 font-medium">Сохраняет:</span>
                      {item.preserves.map((p, idx) => (
                        <React.Fragment key={p}>
                          {idx > 0 && <span aria-hidden="true">·</span>}
                          <span>{p}</span>
                        </React.Fragment>
                      ))}
                    </div>

                    {item.warningNote && checked && (
                      <div className="flex items-start gap-2 pt-1 text-xs text-amber-800">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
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
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Пользовательские папки и файлы ({customPaths.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {customPaths.map((custom) => (
              <div
                key={custom.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900">{custom.name}</span>
                    {custom.preservePermissions && (
                      <span className="text-xs text-slate-500">· Сохранить chmod</span>
                    )}
                  </div>
                  <div className="text-xs font-mono text-slate-600 truncate">
                    {custom.sourcePath} → {settings.bundleName}/{custom.targetSubdir}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveCustomPath(custom.id)}
                  aria-label={`Удалить ${custom.name}`}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors shrink-0"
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
