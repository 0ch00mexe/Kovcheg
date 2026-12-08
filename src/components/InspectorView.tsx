import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSearch, FolderSearch } from 'lucide-react';
import { ParsedManifestFile } from '../types/migration';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 Б';
  const units = ['Б', 'КБ', 'МБ', 'ГБ'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`;
}

interface InstalledAppEntry {
  name: string;
  version?: string;
  publisher?: string;
  source?: string;
}

export const InspectorView: React.FC = () => {
  const [manifest, setManifest] = useState<ParsedManifestFile | null>(null);
  const [installedApps, setInstalledApps] = useState<InstalledAppEntry[]>([]);
  const [appQuery, setAppQuery] = useState('');
  const [localScanInfo, setLocalScanInfo] = useState<{
    folderName: string;
    diskFilesCount: number;
    diskTotalBytes: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);

  const handleManifestUpload = async (file: File) => {
    setError(null);
    setLocalScanInfo(null);
    setInstalledApps([]);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ParsedManifestFile & { apps?: InstalledAppEntry[] };
      if (Array.isArray(parsed.apps)) {
        setInstalledApps(parsed.apps);
        setManifest(null);
        return;
      }
      if (!parsed.entries || !Array.isArray(parsed.entries)) {
        setError('Выбранный JSON-файл не содержит список entries или apps из Ковчега.');
        return;
      }
      setManifest(parsed);
    } catch {
      setError('Не удалось прочитать JSON. Убедитесь, что выбран корректный файл manifest.json.');
    }
  };

  const handleFolderPick = async (files: FileList) => {
    setError(null);
    setInstalledApps([]);
    const list = Array.from(files);
    if (list.length === 0) return;

    const firstRel = (list[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const folderName = firstRel.split('/')[0] || 'Выбранная папка';
    const totalBytes = list.reduce((acc, f) => acc + f.size, 0);

    setLocalScanInfo({
      folderName,
      diskFilesCount: list.length,
      diskTotalBytes: totalBytes,
    });

    const appsFile = list.find((f) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      return f.name === 'installed_apps.json' && (rel.endsWith('/06_System_Packages/installed_apps.json') || rel.split('/').length <= 2);
    });
    if (appsFile) {
      try {
        const parsedApps = JSON.parse(await appsFile.text()) as { apps?: InstalledAppEntry[] };
        if (Array.isArray(parsedApps.apps)) {
          setInstalledApps(parsedApps.apps);
        }
      } catch {
        // Ignore malformed apps list
      }
    }

    const manifestFile = list.find(
      (f) =>
        f.name === 'manifest.json' &&
        (((f as File & { webkitRelativePath?: string }).webkitRelativePath || '').split('/').length <= 2)
    );

    if (manifestFile) {
      try {
        const parsed = JSON.parse(await manifestFile.text()) as ParsedManifestFile;
        setManifest(parsed);
      } catch {
        setError('В папке найден manifest.json, но не удалось разобрать его формат.');
      }
    } else {
      setManifest(null);
      setError(
        `Папка «${folderName}» просканирована (${list.length} файлов), но файл manifest.json в корне не найден.`
      );
    }
  };

  const loadSampleManifest = () => {
    setError(null);
    setLocalScanInfo(null);
    setInstalledApps([
      { name: 'Google Chrome', version: '131.0', publisher: 'Google LLC' },
      { name: 'Telegram Desktop', version: '5.8.3', publisher: 'Telegram FZ-LLC' },
      { name: 'Visual Studio Code', version: '1.95.3', publisher: 'Microsoft Corporation' },
      { name: '7-Zip', version: '24.08', publisher: 'Igor Pavlov' },
      { name: 'VLC media player', version: '3.0.21', publisher: 'VideoLAN' },
    ]);
    setManifest({
      schema_version: '1.1',
      created_at: new Date().toISOString(),
      hostname: 'workstation-demo',
      source_os: 'Linux 6.8.0-generic',
      target_os_hint: 'macos',
      bundle_name: 'PC_Migration',
      total_files: 1842,
      total_size_bytes: 1_482_940_416,
      entries: [
        {
          id: 'documents',
          name: 'Документы (Documents)',
          source_path: '~/Documents',
          bundle_path: '01_Personal/Documents',
          target_restore_path: '~/Documents',
          files_copied: 412,
          bytes_copied: 642_120_000,
          status: 'collected',
        },
        {
          id: 'chrome',
          name: 'Google Chrome',
          source_path: '~/.config/google-chrome',
          bundle_path: '02_Browsers/Google_Chrome',
          target_restore_path: '~/Library/Application Support/Google/Chrome',
          files_copied: 964,
          bytes_copied: 512_800_000,
          status: 'collected',
        },
        {
          id: 'ssh',
          name: 'SSH-ключи и config (~/.ssh)',
          source_path: '~/.ssh',
          bundle_path: '03_Keys_And_Shell/ssh',
          target_restore_path: '~/.ssh',
          files_copied: 6,
          bytes_copied: 14_200,
          preserve_permissions: true,
          status: 'collected',
        },
        {
          id: 'vscode',
          name: 'Visual Studio Code',
          source_path: '~/.config/Code/User',
          bundle_path: '04_IDE_And_Tools/VSCode',
          target_restore_path: '~/Library/Application Support/Code/User',
          files_copied: 48,
          bytes_copied: 18_420_000,
          status: 'collected',
        },
        {
          id: 'thunderbird',
          name: 'Mozilla Thunderbird (Почта)',
          source_path: '~/.thunderbird',
          bundle_path: '05_Apps/Thunderbird',
          target_restore_path: '~/Library/Thunderbird',
          files_copied: 0,
          bytes_copied: 0,
          status: 'not_found',
        },
      ],
      system_snapshots: [
        '06_System_Packages/МОИ_ПРОГРАММЫ.txt',
        '06_System_Packages/МОИ_ПРОГРАММЫ.html',
        '06_System_Packages/installed_apps.json',
        '06_System_Packages/apt_packages.txt',
        '04_IDE_And_Tools/vscode_extensions.txt',
      ],
    });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Проверка собранной папки и манифеста
          </h1>
          <p className="text-sm text-slate-600">
            Выберите готовый файл <span className="font-mono text-slate-900">manifest.json</span> или
            всю собранную папку на вашем диске. Проверка выполняется локально в браузере без отправки файлов в сеть.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleManifestUpload(file);
              e.target.value = '';
            }}
          />
          <input
            ref={dirInputRef}
            type="file"
            webkitdirectory=""
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleFolderPick(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => dirInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <FolderSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Выбрать собранную папку</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <FileSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Открыть manifest.json</span>
          </button>

          <button
            type="button"
            onClick={loadSampleManifest}
            className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4"
          >
            Показать пример отчёта
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-900">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>{error}</div>
        </div>
      )}

      {localScanInfo && (
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center gap-3 text-xs text-slate-700">
          <span className="font-semibold text-slate-900">Локальное сканирование диска:</span>
          <span className="font-mono">{localScanInfo.folderName}/</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Файлов на диске: {localScanInfo.diskFilesCount}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">Объём: {formatBytes(localScanInfo.diskTotalBytes)}</span>
        </div>
      )}

      {!manifest ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800">Манифест ещё не загружен</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            После запуска сборщика на компьютере укажите получившуюся папку или её файл{' '}
            <span className="font-mono">manifest.json</span>, чтобы убедиться, что все браузеры, ключи
            и настройки попали в архив.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">Исходная система</div>
              <div className="text-sm font-semibold text-slate-900 truncate">
                {manifest.source_os || 'Не указана'}
              </div>
              <div className="text-xs font-mono text-slate-500 truncate">
                {manifest.hostname || 'unknown'}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">Скопировано файлов</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {(manifest.total_files ?? 0).toLocaleString('ru-RU')}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">Общий размер</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {formatBytes(manifest.total_size_bytes)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500">Целевая ОС плана</div>
              <div className="text-sm font-semibold text-slate-900">
                {manifest.target_os_hint || 'Не указана'}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {manifest.created_at
                  ? new Date(manifest.created_at).toLocaleString('ru-RU')
                  : 'Дата не указана'}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Состав собранной папки ({manifest.entries?.length || 0})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="py-2.5 px-4 font-semibold">Модуль</th>
                    <th className="py-2.5 px-4 font-semibold">Папка в архиве</th>
                    <th className="py-2.5 px-4 font-semibold">Путь восстановления</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Файлы</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Размер</th>
                    <th className="py-2.5 px-4 font-semibold">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(manifest.entries || []).map((entry) => {
                    const collected = entry.status === 'collected';
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-medium text-slate-900">
                          <div>{entry.name}</div>
                          {entry.preserve_permissions && (
                            <div className="text-[11px] text-slate-500">Права chmod сохранены</div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">{entry.bundle_path}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">
                          {entry.target_restore_path || entry.source_path}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-800">
                          {(entry.files_copied ?? 0).toLocaleString('ru-RU')}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-800">
                          {formatBytes(entry.bytes_copied)}
                        </td>
                        <td className="py-3 px-4">
                          {collected ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Собран</span>
                            </span>
                          ) : (
                            <span className="text-slate-500">Не найден на ПК</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {manifest.system_snapshots && manifest.system_snapshots.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <h3 className="text-sm font-semibold text-slate-900">Сохранённые списки программ</h3>
              <ul className="space-y-1 text-xs font-mono text-slate-700">
                {manifest.system_snapshots.map((snap) => (
                  <li key={snap}>{snap}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {installedApps.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Программы со старого ПК ({installedApps.length})
            </h2>
            <input
              type="search"
              value={appQuery}
              onChange={(e) => setAppQuery(e.target.value)}
              placeholder="Фильтр по названию..."
              className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {installedApps
              .filter((app) => !appQuery.trim() || app.name.toLowerCase().includes(appQuery.trim().toLowerCase()))
              .map((app, index) => (
                <div key={`${app.name}_${index}`} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span className="font-medium text-slate-900">{app.name}</span>
                  <div className="flex items-center gap-4 text-slate-500 shrink-0">
                    {app.publisher && <span className="hidden sm:inline">{app.publisher}</span>}
                    {app.version && <span className="font-mono tabular-nums">{app.version}</span>}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
