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
  { id: 'system', label: 'Система' },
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
      smartExports:
        (settings.exportReadableBrowsers ? 1 : 0) +
        (settings.exportHiddenSystemSecrets ? 1 : 0) +
        (settings.buildTimeCapsuleHtml ? 1 : 0) +
        (settings.autoScanProjects ? 1 : 0),
    };
  }, [availableForOS, selectedSet, customPaths.length, settings]);

  const coverageRatio =
    availableForOS.length > 0
      ? Math.round((Math.min(counts.total, availableForOS.length) / availableForOS.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Hero Split — Coren33 Monochrome Terminal Architecture */}
      <section className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
        <div className="grid grid-cols-1 xl:grid-cols-12 items-stretch">
          <div className="xl:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b xl:border-b-0 xl:border-r border-[#050505] dark:border-[#00ff41]">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#696969] dark:text-[#6b9e78]">
                <span className="font-bold text-[#050505] dark:text-[#00ff41]">
                  {OS_LABELS[sourceOS]} → {OS_LABELS[targetOS]}
                </span>
                <span aria-hidden="true">·</span>
                <span>Только копирование</span>
                <span aria-hidden="true">·</span>
                <span>100% оффлайн</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#050505] dark:text-[#00ff41] tracking-[-0.06em] leading-[1.02]">
                Архив прошлой системы и переезд без потерь
              </h1>

              <p className="text-xs sm:text-[13px] text-[#171717] dark:text-[#e5f5e9] leading-relaxed max-w-2xl">
                Собирает не только документы и фото, но и всё неочевидное: чаты и конфиги нейросетей (Codex, Cursor, Claude, Gemini, LM Studio), закладки всех браузеров, Записки Windows, пароли Wi-Fi, переменные ENV, историю терминала и локальные проекты.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onGoToScripts}
                className="px-4 py-2.5 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-[#050505] text-white hover:bg-white hover:text-[#050505] dark:bg-[#00ff41] dark:text-[#050505] dark:hover:bg-[#050505] dark:hover:text-[#00ff41] transition-colors whitespace-nowrap cursor-pointer"
              >
                Открыть оффлайн-программу
              </button>
              <span className="text-[11px] text-[#696969] dark:text-[#6b9e78] tabular-nums">
                {settings.bundleName}/ ·{' '}
                {settings.maxFileSizeMb > 0
                  ? `до ${settings.maxFileSizeMb} МБ/файл`
                  : 'без лимита файла'}
                {settings.encryptArchive ? ' · .kovcheg' : ''}
              </span>
            </div>
          </div>

          {/* Live Plan Terminal Window */}
          <div className="xl:col-span-5 flex flex-col bg-white dark:bg-[#050505]">
            <div className="px-4 py-2.5 bg-[#050505] dark:bg-[#00ff41] text-white dark:text-[#050505] flex items-center justify-between text-[11px] font-bold">
              <span>ПЛАН СБОРКИ</span>
              <span className="tabular-nums">v3.0.0 · LOCAL</span>
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between gap-3 text-xs">
              <div className="space-y-2.5">
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <span className="text-[#696969] dark:text-[#6b9e78]">Маршрут</span>
                  <span className="font-bold text-[#050505] dark:text-[#00ff41]">
                    {OS_LABELS[sourceOS]} → {OS_LABELS[targetOS]}
                  </span>
                </div>
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <span className="text-[#696969] dark:text-[#6b9e78]">Папка</span>
                  <span className="text-[#050505] dark:text-[#00ff41] truncate">
                    {settings.bundleName}_YYYY-MM-DD/
                  </span>
                </div>
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <span className="text-[#696969] dark:text-[#6b9e78]">Покрытие</span>
                  <span className="text-[#050505] dark:text-[#00ff41] tabular-nums">
                    {counts.total} из {availableForOS.length} ({coverageRatio}%)
                  </span>
                </div>
                <div className="border-t border-dashed border-[#c9c9c9] dark:border-[#1a3d24] my-2" />
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <span className="text-[#696969] dark:text-[#6b9e78]">Нейросети</span>
                  <span className="text-[#050505] dark:text-[#00ff41] tabular-nums">
                    {counts.ai} модулей · Codex / Cursor / Claude
                  </span>
                </div>
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <span className="text-[#696969] dark:text-[#6b9e78]">Портал</span>
                  <span className="text-[#050505] dark:text-[#00ff41]">
                    {settings.buildTimeCapsuleHtml ? 'ОТКРЫТЬ_АРХИВ.html' : 'Выключен'}
                  </span>
                </div>
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <span className="text-[#696969] dark:text-[#6b9e78]">Браузеры</span>
                  <span className="text-[#050505] dark:text-[#00ff41]">
                    {settings.exportReadableBrowsers
                      ? 'ВСЕ_ЗАКЛАДКИ.html + История'
                      : 'Только профили'}
                  </span>
                </div>
                <div className="grid grid-cols-[110px_1fr] gap-2">
                  <span className="text-[#696969] dark:text-[#6b9e78]">Проекты</span>
                  <span className="text-[#050505] dark:text-[#00ff41]">
                    {settings.autoScanProjects ? 'Радар активен (09_Projects/)' : 'Вручную'}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#c9c9c9] dark:border-[#1a3d24] text-[11px] text-[#696969] dark:text-[#6b9e78] flex items-center justify-between">
                <span>Исходные файлы не удаляются</span>
                <span className="font-bold text-[#050505] dark:text-[#00ff41]">SHA-256</span>
              </div>
            </div>
          </div>
        </div>

        {/* 4-column Shared-Border KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-[#050505] dark:border-[#00ff41]">
          <div className="p-4 border-r border-b lg:border-b-0 border-[#050505] dark:border-[#00ff41] space-y-1">
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Выбрано модулей</div>
            <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
              {counts.total}
            </div>
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
              из {availableForOS.length} + {customPaths.length} своих
            </div>
          </div>
          <div className="p-4 lg:border-r border-b lg:border-b-0 border-[#050505] dark:border-[#00ff41] space-y-1">
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Нейросети и ИИ</div>
            <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
              {counts.ai}
            </div>
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
              Codex, Cursor, Claude, LM Studio
            </div>
          </div>
          <div className="p-4 border-r border-[#050505] dark:border-[#00ff41] space-y-1">
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Браузеры и ключи</div>
            <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
              {counts.browsers} / {counts.keysAndDev}
            </div>
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
              Профили · SSH, Git, IDE, ENV
            </div>
          </div>
          <div className="p-4 space-y-1">
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Автоэкспорты 3.0</div>
            <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
              {counts.smartExports} / 4
            </div>
            <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
              Закладки · Секреты · Портал · Радар
            </div>
          </div>
        </div>
      </section>

      {sourceOS === 'windows' && targetOS === 'linux' && (
        <section className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
          <div className="px-5 py-3 border-b border-[#050505] dark:border-[#00ff41] flex flex-wrap items-baseline justify-between gap-2 bg-[#f2f2f2] dark:bg-[#0a110b]">
            <h2 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">
              Чек-лист переезда Windows → Linux
            </h2>
            <span className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
              Что важно проверить до форматирования Windows
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#050505] dark:divide-[#00ff41] text-xs text-[#171717] dark:text-[#e5f5e9] leading-relaxed">
            <div className="p-5 space-y-1.5">
              <div className="font-bold text-[#050505] dark:text-[#00ff41]">
                01. Пароли Chrome / Edge / Яндекс
              </div>
              <p className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
                Закладки и история попадут в{' '}
                <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                  ВСЕ_ЗАКЛАДКИ.html
                </span>
                , но пароли Chromium на Windows привязаны к DPAPI — откройте{' '}
                <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                  chrome://password-manager/settings
                </span>{' '}
                и сохраните CSV в папку архива.
              </p>
            </div>
            <div className="p-5 space-y-1.5">
              <div className="font-bold text-[#050505] dark:text-[#00ff41]">
                02. Проекты Cursor, Codex и Git
              </div>
              <p className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
                В десктоп-версии откройте вкладку{' '}
                <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                  «2. Радар проектов»
                </span>{' '}
                — найдите проекты на дисках и нажмите{' '}
                <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                  «Сохранить выбранные проекты»
                </span>{' '}
                или включите их в общий архив.
              </p>
            </div>
            <div className="p-5 space-y-1.5">
              <div className="font-bold text-[#050505] dark:text-[#00ff41]">
                03. Капсула времени на годы вперёд
              </div>
              <p className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
                В корне архива создаётся{' '}
                <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                  ОТКРЫТЬ_АРХИВ.html
                </span>{' '}
                — открывается в любом браузере на Linux, чтобы искать заметки, Wi-Fi, программы и
                файлы без полного восстановления.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Main Catalog Frame */}
      <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
        <div className="p-4 border-b border-[#050505] dark:border-[#00ff41] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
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
            <div className="relative flex-1 sm:w-52">
              <Search
                className="w-3.5 h-3.5 text-[#696969] dark:text-[#6b9e78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск: codex, cursor..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] placeholder:text-[#696969] dark:placeholder:text-[#6b9e78] focus:outline-none focus:bg-[#f2f2f2] dark:focus:bg-[#0a110b]"
              />
            </div>

            <button
              type="button"
              onClick={() => onSelectCategoryAll(activeCategory, true)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-[#050505] dark:border-[#00ff41] bg-white dark:bg-[#050505] text-[#050505] dark:text-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Выбрать все
            </button>
            <button
              type="button"
              onClick={() => onSelectCategoryAll(activeCategory, false)}
              className="px-2.5 py-1.5 text-xs font-semibold border border-[#c9c9c9] dark:border-[#1a3d24] bg-white dark:bg-[#050505] text-[#696969] dark:text-[#6b9e78] hover:border-[#050505] dark:hover:border-[#00ff41] hover:text-[#050505] dark:hover:text-[#00ff41] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Снять
            </button>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-bold text-[#050505] dark:text-[#00ff41]">
              Ничего не найдено по запросу «{search}»
            </p>
            <p className="text-xs text-[#696969] dark:text-[#6b9e78]">
              Сбросьте фильтр или добавьте свою папку через левую панель.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#c9c9c9] dark:divide-[#1a3d24]">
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
                  className={`px-5 py-4 flex items-start gap-4 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#050505] dark:focus-visible:ring-[#00ff41] ${
                    checked
                      ? 'bg-[#f2f2f2] dark:bg-[#0a110b]'
                      : 'bg-white dark:bg-[#050505] hover:bg-[#f2f2f2]/70 dark:hover:bg-[#0a110b]/70'
                  }`}
                >
                  <div
                    className={`mt-0.5 w-4 h-4 border border-[#050505] dark:border-[#00ff41] flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-[#050505] dark:bg-[#00ff41] text-white dark:text-[#050505]'
                        : 'bg-white dark:bg-[#050505] text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-xs sm:text-sm font-bold text-[#050505] dark:text-[#00ff41]">
                          {item.name}
                        </span>
                        <span className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
                          · {CATEGORY_LABELS[item.category]}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#696969] dark:text-[#6b9e78] tabular-nums shrink-0">
                        {item.estimatedNote}
                      </span>
                    </div>

                    <p className="text-xs text-[#171717] dark:text-[#e5f5e9] leading-relaxed">
                      {item.description}
                    </p>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 text-[11px] pt-0.5">
                      <span className="text-[#050505] dark:text-[#00ff41] border border-[#c9c9c9] dark:border-[#1a3d24] bg-white dark:bg-[#050505] px-2 py-0.5 truncate max-w-full">
                        {sourcePath}
                      </span>
                      <span className="text-[#696969] hidden sm:inline" aria-hidden="true">
                        →
                      </span>
                      <span className="text-[#696969] dark:text-[#6b9e78] truncate">
                        {settings.bundleName}/{item.targetSubdir}
                      </span>
                    </div>

                    {isCrossMapped && (
                      <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
                        На {OS_LABELS[targetOS]} восстановится в:{' '}
                        <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
                          {targetPath}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#696969] dark:text-[#6b9e78] pt-0.5">
                      <span className="text-[#050505] dark:text-[#00ff41] font-semibold">Сохраняет:</span>
                      {item.preserves.map((p, idx) => (
                        <React.Fragment key={p}>
                          {idx > 0 && <span aria-hidden="true">·</span>}
                          <span>{p}</span>
                        </React.Fragment>
                      ))}
                    </div>

                    {item.warningNote && checked && (
                      <div className="flex items-start gap-2 pt-1.5 text-[11px] text-[#050505] dark:text-[#00ff41] border-t border-dashed border-[#c9c9c9] dark:border-[#1a3d24]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                          <strong>Важно:</strong> {item.warningNote}
                        </span>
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
        <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
          <div className="px-5 py-3 border-b border-[#050505] dark:border-[#00ff41] bg-[#f2f2f2] dark:bg-[#0a110b]">
            <h2 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">
              Пользовательские папки и проекты ({customPaths.length})
            </h2>
          </div>
          <div className="divide-y divide-[#c9c9c9] dark:divide-[#1a3d24]">
            {customPaths.map((custom) => (
              <div
                key={custom.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#f2f2f2] dark:hover:bg-[#0a110b]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">
                      {custom.name}
                    </span>
                    {custom.preservePermissions && (
                      <span className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
                        · Сохранить chmod
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#696969] dark:text-[#6b9e78] truncate">
                    {custom.sourcePath} → {settings.bundleName}/{custom.targetSubdir}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveCustomPath(custom.id)}
                  aria-label={`Удалить ${custom.name}`}
                  className="p-2 border border-transparent hover:border-[#050505] dark:hover:border-[#00ff41] text-[#696969] hover:text-[#050505] dark:hover:text-[#00ff41] transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
