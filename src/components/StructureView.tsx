import React, { useMemo, useState } from 'react';
import { FileCode, FileText, Folder, FolderOpen, Globe } from 'lucide-react';
import { OS_LABELS } from '../data/catalog';
import { BundleSettings, CustomPathItem, TargetOS } from '../types/migration';
import {
  buildManifestPreview,
  generateReadmeText,
  generateRestoreScript,
} from '../utils/scriptGenerator';

interface StructureViewProps {
  sourceOS: TargetOS;
  targetOS: TargetOS;
  selectedIds: string[];
  customPaths: CustomPathItem[];
  settings: BundleSettings;
}

type InspectTarget =
  | { type: 'manifest' }
  | { type: 'portal' }
  | { type: 'restore' }
  | { type: 'readme' }
  | { type: 'entry'; id: string };

export const StructureView: React.FC<StructureViewProps> = ({
  sourceOS,
  targetOS,
  selectedIds,
  customPaths,
  settings,
}) => {
  const [selectedNode, setSelectedNode] = useState<InspectTarget>({ type: 'manifest' });

  const manifest = useMemo(
    () => buildManifestPreview(sourceOS, targetOS, selectedIds, customPaths, settings),
    [sourceOS, targetOS, selectedIds, customPaths, settings]
  );

  const groupedFolders = useMemo(() => {
    const groups = new Map<string, typeof manifest.entries>();
    for (const entry of manifest.entries) {
      const topDir = entry.bundle_path.split('/')[0];
      const existing = groups.get(topDir) || [];
      existing.push(entry);
      groups.set(topDir, existing);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [manifest.entries]);

  const previewTitle = useMemo(() => {
    if (selectedNode.type === 'manifest') return 'manifest.json (паспорт архива и SHA-256)';
    if (selectedNode.type === 'portal') return 'ОТКРЫТЬ_АРХИВ.html (капсула времени)';
    if (selectedNode.type === 'restore') return 'restore_migration.py (скрипт восстановления)';
    if (selectedNode.type === 'readme') return 'README_ПЕРЕНОС.txt';
    const found = manifest.entries.find((e) => e.id === selectedNode.id);
    return found ? `${found.bundle_path} — ${found.name}` : 'Просмотр';
  }, [selectedNode, manifest.entries]);

  const previewContent = useMemo(() => {
    if (selectedNode.type === 'manifest') {
      return JSON.stringify(manifest, null, 2);
    }
    if (selectedNode.type === 'portal') {
      return [
        'ОТКРЫТЬ_АРХИВ.html — автономная HTML-страница, создаётся автоматически в корне папки архива.',
        '',
        'Что открывается двойным кликом на любой ОС (Linux / Windows / macOS) без установки программ:',
        '  1. Паспорт старого компьютера (ОС, имя хоста, дата снимка, общий объём).',
        '  2. Быстрые ссылки на ВСЕ_ЗАКЛАДКИ.html, ИСТОРИЯ_И_САЙТЫ.html и МОИ_ПРОГРАММЫ.html.',
        '  3. Блок сохранённых секретов и заметок: WIFI_ПАРОЛИ.txt, ПЕРЕМЕННЫЕ_СРЕДЫ.txt, ЗАПИСКИ_WINDOWS.txt.',
        '  4. Список всех найденных локальных проектов (Cursor / Codex / Git) с пометками .env и незакоммиченных правок.',
        '  5. Живой поиск по всем собранным разделам и файлам архива.',
      ].join('\n');
    }
    if (selectedNode.type === 'restore') {
      return generateRestoreScript(sourceOS, targetOS, settings);
    }
    if (selectedNode.type === 'readme') {
      return generateReadmeText(sourceOS, targetOS, selectedIds, customPaths, settings);
    }
    const found = manifest.entries.find((e) => e.id === selectedNode.id);
    return found ? JSON.stringify(found, null, 2) : '';
  }, [selectedNode, manifest, sourceOS, targetOS, settings, selectedIds, customPaths]);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 space-y-1.5">
        <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
          Устройство капсулы архива 2.0
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Все данные раскладываются в одну папку{' '}
          <span className="font-mono text-slate-900 dark:text-slate-200">{settings.bundleName}_YYYY-MM-DD/</span>{' '}
          вместе с навигатором <span className="font-mono text-slate-900 dark:text-slate-200">ОТКРЫТЬ_АРХИВ.html</span>,
          метаданными <span className="font-mono text-slate-900 dark:text-slate-200">manifest.json</span> и
          скриптом восстановления под {OS_LABELS[targetOS]}.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200/90 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 font-mono">
              <FolderOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span>{settings.bundleName}/</span>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {manifest.entries.length} модулей
            </span>
          </div>

          <div className="p-3 space-y-1 text-xs overflow-y-auto max-h-[580px]">
            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'portal' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                selectedNode.type === 'portal'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span className="font-mono">ОТКРЫТЬ_АРХИВ.html</span>
              <span className="text-slate-400 ml-auto">оффлайн-портал</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'manifest' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                selectedNode.type === 'manifest'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <FileCode className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
              <span className="font-mono">manifest.json</span>
              <span className="text-slate-400 ml-auto">метаданные и SHA-256</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'restore' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                selectedNode.type === 'restore'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <FileCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="font-mono">restore_migration.py</span>
              <span className="text-slate-400 ml-auto">восстановление</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'readme' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                selectedNode.type === 'readme'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <FileText className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              <span className="font-mono">README_ПЕРЕНОС.txt</span>
              <span className="text-slate-400 ml-auto">памятка</span>
            </button>

            <div className="my-2 border-t border-slate-100 dark:border-slate-800" />

            {groupedFolders.map(([topDir, entries]) => (
              <div key={topDir} className="space-y-0.5 pt-1">
                <div className="flex items-center gap-2 px-3 py-1.5 text-slate-800 dark:text-slate-200 font-medium font-mono">
                  <Folder className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>{topDir}/</span>
                </div>
                <div className="pl-5 space-y-0.5">
                  {entries.map((entry) => {
                    const isActive = selectedNode.type === 'entry' && selectedNode.id === entry.id;
                    const subName = entry.bundle_path.includes('/')
                      ? entry.bundle_path.split('/').slice(1).join('/')
                      : entry.bundle_path;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setSelectedNode({ type: 'entry', id: entry.id })}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-left transition-colors ${
                          isActive
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-medium'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <span className="font-mono truncate">{subName}/</span>
                        <span className="text-[11px] text-slate-400 truncate max-w-[130px]">
                          {entry.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-7 bg-[#0b1120] border border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="font-mono text-xs text-slate-200 truncate">{previewTitle}</span>
            <span className="text-xs text-slate-400 shrink-0">Предпросмотр</span>
          </div>
          <pre className="p-4 text-xs font-mono text-slate-200 overflow-auto max-h-[580px] leading-relaxed">
            <code>{previewContent}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
