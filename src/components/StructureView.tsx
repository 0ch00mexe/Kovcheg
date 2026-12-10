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
    if (selectedNode.type === 'portal') return 'ОТКРЫТЬ_АРХИВ.html (капсула времени 3.0)';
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
        'ОТКРЫТЬ_АРХИВ.html — автономная HTML-страница в монохромном стиле Ковчег 3.0.',
        'Создаётся автоматически в корне каждого архива (включая отдельные выгрузки Радара проектов).',
        '',
        'Что открывается двойным кликом на любой ОС (Linux / Windows / macOS) без интернета:',
        '  01. Паспорт старого ПК (ОС, хост, дата снимка, общий объём).',
        '  02. Прямые ссылки на ВСЕ_ЗАКЛАДКИ.html, ИСТОРИЯ_И_САЙТЫ.html и МОИ_ПРОГРАММЫ.html.',
        '  03. Секреты и заметки: WIFI_ПАРОЛИ.txt, ПЕРЕМЕННЫЕ_СРЕДЫ.txt, ЗАПИСКИ_WINDOWS.txt.',
        '  04. Все найденные локальные проекты (Cursor / Codex / Git) с флагами .env и незакоммиченных правок.',
        '  05. Живой поиск по архиву и переключение светлой/тёмной темы.',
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

  const nodeBtnClass = (active: boolean) =>
    `w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
      active
        ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505] font-bold'
        : 'text-[#171717] dark:text-[#e5f5e9] hover:bg-[#f2f2f2] dark:hover:bg-[#0a110b]'
    }`;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] p-6 space-y-2">
        <h1 className="font-display text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tracking-[-0.05em]">
          Устройство капсулы архива 3.0
        </h1>
        <p className="text-xs text-[#696969] dark:text-[#6b9e78] leading-relaxed">
          Все данные раскладываются в одну папку{' '}
          <span className="text-[#050505] dark:text-[#00ff41] font-semibold">
            {settings.bundleName}_YYYY-MM-DD/
          </span>{' '}
          вместе с навигатором{' '}
          <span className="text-[#050505] dark:text-[#00ff41] font-semibold">ОТКРЫТЬ_АРХИВ.html</span>,
          метаданными{' '}
          <span className="text-[#050505] dark:text-[#00ff41] font-semibold">manifest.json</span> и
          скриптом восстановления под {OS_LABELS[targetOS]}.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5 bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] flex flex-col">
          <div className="px-4 py-2.5 border-b border-[#050505] dark:border-[#00ff41] bg-[#050505] dark:bg-[#00ff41] text-white dark:text-[#050505] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold">
              <FolderOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{settings.bundleName}/</span>
            </div>
            <span className="text-[11px] tabular-nums">{manifest.entries.length} модулей</span>
          </div>

          <div className="p-2 space-y-0.5 text-xs overflow-y-auto max-h-[580px]">
            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'portal' })}
              className={nodeBtnClass(selectedNode.type === 'portal')}
            >
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ОТКРЫТЬ_АРХИВ.html</span>
              <span className="opacity-65 ml-auto text-[11px]">портал</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'manifest' })}
              className={nodeBtnClass(selectedNode.type === 'manifest')}
            >
              <FileCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>manifest.json</span>
              <span className="opacity-65 ml-auto text-[11px]">SHA-256</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'restore' })}
              className={nodeBtnClass(selectedNode.type === 'restore')}
            >
              <FileCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>restore_migration.py</span>
              <span className="opacity-65 ml-auto text-[11px]">восстановление</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'readme' })}
              className={nodeBtnClass(selectedNode.type === 'readme')}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>README_ПЕРЕНОС.txt</span>
              <span className="opacity-65 ml-auto text-[11px]">памятка</span>
            </button>

            <div className="my-2 border-t border-[#c9c9c9] dark:border-[#1a3d24]" />

            {groupedFolders.map(([topDir, entries]) => (
              <div key={topDir} className="space-y-0.5 pt-1">
                <div className="flex items-center gap-2 px-3 py-1.5 text-[#050505] dark:text-[#00ff41] font-bold">
                  <Folder className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{topDir}/</span>
                </div>
                <div className="pl-4 space-y-0.5">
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
                        className={nodeBtnClass(isActive)}
                      >
                        <span className="truncate">{subName}/</span>
                        <span className="opacity-65 truncate max-w-[130px] ml-auto text-[11px]">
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

        <div className="xl:col-span-7 bg-[#050505] border border-[#050505] dark:border-[#00ff41] flex flex-col">
          <div className="px-4 py-2.5 border-b border-[#3a3a3a] dark:border-[#1a3d24] flex items-center justify-between text-white dark:text-[#00ff41]">
            <span className="text-xs font-bold truncate">{previewTitle}</span>
            <span className="text-[11px] text-[#8e8e8e] dark:text-[#6b9e78] shrink-0">ПРЕДПРОСМОТР</span>
          </div>
          <pre className="p-4 text-xs text-[#e8e8e8] dark:text-[#b8f5c7] overflow-auto max-h-[580px] leading-relaxed">
            <code>{previewContent}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
