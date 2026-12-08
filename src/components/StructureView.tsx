import React, { useMemo, useState } from 'react';
import { FileCode, FileText, Folder, FolderOpen } from 'lucide-react';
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
    return Array.from(groups.entries());
  }, [manifest.entries]);

  const previewTitle = useMemo(() => {
    if (selectedNode.type === 'manifest') return 'manifest.json (схема метаданных)';
    if (selectedNode.type === 'restore') return 'restore_migration.py (скрипт восстановления)';
    if (selectedNode.type === 'readme') return 'README_ПЕРЕНОС.txt';
    const found = manifest.entries.find((e) => e.id === selectedNode.id);
    return found ? `${found.bundle_path} — ${found.name}` : 'Просмотр';
  }, [selectedNode, manifest.entries]);

  const previewContent = useMemo(() => {
    if (selectedNode.type === 'manifest') {
      return JSON.stringify(manifest, null, 2);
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
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-1.5">
        <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
          Устройство единой папки переноса
        </h1>
        <p className="text-sm text-slate-600">
          Все данные аккуратно раскладываются внутри одной директории{' '}
          <span className="font-mono text-slate-900">{settings.bundleName}_YYYY-MM-DD/</span> вместе с
          файлом метаданных <span className="font-mono text-slate-900">manifest.json</span> и
          автономным скриптом восстановления под {OS_LABELS[targetOS]}.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 font-mono">
              <FolderOpen className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span>{settings.bundleName}/</span>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {manifest.entries.length} объектов
            </span>
          </div>

          <div className="p-3 space-y-1 text-xs overflow-y-auto max-h-[560px]">
            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'manifest' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                selectedNode.type === 'manifest'
                  ? 'bg-blue-50 text-blue-900 font-medium'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileCode className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span className="font-mono">manifest.json</span>
              <span className="text-slate-400 ml-auto">метаданные и SHA-256</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'restore' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                selectedNode.type === 'restore'
                  ? 'bg-blue-50 text-blue-900 font-medium'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileCode className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span className="font-mono">restore_migration.py</span>
              <span className="text-slate-400 ml-auto">восстановление</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedNode({ type: 'readme' })}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors ${
                selectedNode.type === 'readme'
                  ? 'bg-blue-50 text-blue-900 font-medium'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              <span className="font-mono">README_ПЕРЕНОС.txt</span>
              <span className="text-slate-400 ml-auto">памятка</span>
            </button>

            <div className="my-2 border-t border-slate-100" />

            {groupedFolders.map(([topDir, entries]) => (
              <div key={topDir} className="space-y-0.5 pt-1">
                <div className="flex items-center gap-2 px-3 py-1.5 text-slate-800 font-medium font-mono">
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
                            ? 'bg-blue-50 text-blue-900 font-medium'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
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

        <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <span className="font-mono text-xs text-slate-200 truncate">{previewTitle}</span>
            <span className="text-xs text-slate-400 shrink-0">Только предпросмотр</span>
          </div>
          <pre className="p-4 text-xs font-mono text-slate-200 overflow-auto max-h-[560px] leading-relaxed">
            <code>{previewContent}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
