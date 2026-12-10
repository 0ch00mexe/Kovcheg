import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSearch,
  FolderSearch,
  Search,
  Trash2,
} from 'lucide-react';
import { DiscoveredProjectSummary, ParsedManifestFile } from '../types/migration';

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

interface LoadedArchive {
  id: string;
  label: string;
  manifest: ParsedManifestFile;
  apps: InstalledAppEntry[];
  diskFilesCount?: number;
  diskTotalBytes?: number;
}

export const InspectorView: React.FC = () => {
  const [archives, setArchives] = useState<LoadedArchive[]>([]);
  const [activeArchiveId, setActiveArchiveId] = useState<string>('all');
  const [globalQuery, setGlobalQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);

  const addOrReplaceArchive = (incoming: LoadedArchive) => {
    setArchives((prev) => {
      const exists = prev.findIndex((a) => a.id === incoming.id);
      if (exists >= 0) {
        const copy = [...prev];
        copy[exists] = incoming;
        return copy;
      }
      return [...prev, incoming];
    });
  };

  const handleManifestUpload = async (files: FileList) => {
    setError(null);
    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as ParsedManifestFile & { apps?: InstalledAppEntry[] };
        if (Array.isArray(parsed.apps)) {
          addOrReplaceArchive({
            id: `apps_${file.name}_${parsed.apps.length}`,
            label: `${parsed.hostname || file.name} (список программ)`,
            manifest: {
              hostname: parsed.hostname || file.name,
              source_os: parsed.source_os || 'Не указана',
              created_at: parsed.created_at,
              entries: [],
            },
            apps: parsed.apps,
          });
          continue;
        }
        if (!parsed.entries || !Array.isArray(parsed.entries)) {
          setError(`Файл ${file.name} не похож на manifest.json или installed_apps.json Ковчега.`);
          continue;
        }
        const label = `${parsed.hostname || 'ПК'} · ${parsed.source_os || 'ОС'}`;
        addOrReplaceArchive({
          id: `${parsed.hostname || file.name}_${parsed.created_at || file.size}`,
          label,
          manifest: parsed,
          apps: [],
        });
      } catch {
        setError(`Не удалось разобрать JSON из ${file.name}.`);
      }
    }
  };

  const handleFolderPick = async (files: FileList) => {
    setError(null);
    const list = Array.from(files);
    if (list.length === 0) return;

    // Support both a single backup folder OR a parent "Old Life Vault" folder containing multiple backups!
    const manifests = list.filter((f) => f.name === 'manifest.json');
    if (manifests.length === 0) {
      const firstRel = (list[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const folderName = firstRel.split('/')[0] || 'Выбранная папка';
      setError(
        `В папке «${folderName}» (${list.length} файлов) не найдено ни одного manifest.json Ковчега.`
      );
      return;
    }

    let added = 0;
    for (const mf of manifests) {
      try {
        const rel = (mf as File & { webkitRelativePath?: string }).webkitRelativePath || '';
        const prefix = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/') + 1) : '';
        const parsed = JSON.parse(await mf.text()) as ParsedManifestFile;
        if (!Array.isArray(parsed.entries)) continue;

        let apps: InstalledAppEntry[] = [];
        const appsCandidate = list.find((f) => {
          const fRel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
          return (
            f.name === 'installed_apps.json' &&
            (fRel === `${prefix}06_System_Packages/installed_apps.json` || fRel === `${prefix}installed_apps.json`)
          );
        });
        if (appsCandidate) {
          try {
            const parsedApps = JSON.parse(await appsCandidate.text()) as { apps?: InstalledAppEntry[] };
            if (Array.isArray(parsedApps.apps)) apps = parsedApps.apps;
          } catch {
            // Ignore malformed apps JSON
          }
        }

        const ownedFiles = list.filter((f) => {
          const fRel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
          return !prefix || fRel.startsWith(prefix);
        });
        const diskBytes = ownedFiles.reduce((acc, f) => acc + f.size, 0);
        const folderLabel = prefix ? prefix.replace(/\/$/, '').split('/').pop() || 'Архив' : 'Архив';

        addOrReplaceArchive({
          id: `${parsed.hostname || folderLabel}_${parsed.created_at || mf.size}`,
          label: `${parsed.hostname || folderLabel} · ${parsed.source_os || 'ОС'}`,
          manifest: parsed,
          apps,
          diskFilesCount: ownedFiles.length,
          diskTotalBytes: diskBytes,
        });
        added += 1;
      } catch {
        // Skip invalid manifest
      }
    }

    if (added === 0) {
      setError('Найденные manifest.json не содержат валидных данных Ковчега.');
    }
  };

  const loadSampleVault = () => {
    setError(null);
    setActiveArchiveId('all');
    setArchives([
      {
        id: 'demo_win11',
        label: 'DESKTOP-MAIN · Windows 11',
        manifest: {
          schema_version: '2.0',
          created_at: new Date().toISOString(),
          hostname: 'DESKTOP-MAIN',
          source_os: 'Windows 11',
          target_os_hint: 'linux',
          bundle_name: 'Old_Windows_Life',
          total_files: 4820,
          total_size_bytes: 17_420_000_000,
          entries: [
            {
              id: 'chrome',
              name: 'Google Chrome',
              source_path: '%LOCALAPPDATA%\\Google\\Chrome\\User Data',
              bundle_path: '02_Browsers/Google_Chrome',
              target_restore_path: '~/.config/google-chrome',
              files_copied: 1240,
              bytes_copied: 780_000_000,
              status: 'collected',
            },
            {
              id: 'codex_cli',
              name: 'OpenAI Codex (чаты, сессии и AGENTS.md)',
              source_path: '%USERPROFILE%\\.codex',
              bundle_path: '08_AI_And_Agents/OpenAI_Codex',
              target_restore_path: '~/.codex',
              files_copied: 84,
              bytes_copied: 18_400_000,
              status: 'collected',
            },
            {
              id: 'cursor_ai',
              name: 'Cursor IDE (чаты Composer/Agent, правила, MCP)',
              source_path: '%APPDATA%\\Cursor\\User',
              bundle_path: '08_AI_And_Agents/Cursor_User',
              target_restore_path: '~/.config/Cursor/User',
              files_copied: 312,
              bytes_copied: 145_000_000,
              status: 'collected',
            },
            {
              id: 'sticky_notes',
              name: 'Записки Windows (Sticky Notes)',
              source_path: '%LOCALAPPDATA%\\Packages\\Microsoft.MicrosoftStickyNotes\\LocalState',
              bundle_path: '05_Apps/Windows_Sticky_Notes',
              target_restore_path: '05_Apps/Windows_Sticky_Notes',
              files_copied: 7,
              bytes_copied: 4_200_000,
              status: 'collected',
            },
          ],
          system_snapshots: [
            'ОТКРЫТЬ_АРХИВ.html',
            '02_Browsers/ВСЕ_ЗАКЛАДКИ.html',
            '03_Keys_And_Shell/WIFI_ПАРОЛИ.txt',
            '03_Keys_And_Shell/ПЕРЕМЕННЫЕ_СРЕДЫ.txt',
            '05_Apps/ЗАПИСКИ_WINDOWS.txt',
            '06_System_Packages/МОИ_ПРОГРАММЫ.html',
          ],
          discovered_projects: [
            {
              name: 'trading-bot-ai',
              path: 'D:\\Projects\\trading-bot-ai',
              markers: ['.git', 'pyproject.toml', 'AGENTS.md'],
              has_env: true,
              git_dirty: true,
              size_bytes: 12_400_000,
            },
            {
              name: 'landing-studio',
              path: 'C:\\Users\\user\\Desktop\\landing-studio',
              markers: ['package.json', '.cursorrules'],
              has_env: true,
              git_dirty: false,
              size_bytes: 4_800_000,
            },
          ],
        },
        apps: [
          { name: 'Cursor', version: '0.49.6', publisher: 'Anysphere' },
          { name: 'Google Chrome', version: '134.0', publisher: 'Google LLC' },
          { name: 'LM Studio', version: '0.3.14', publisher: 'LM Studio' },
          { name: 'Telegram Desktop', version: '5.12.3', publisher: 'Telegram FZ-LLC' },
          { name: 'OBS Studio', version: '31.0.2', publisher: 'OBS Project' },
        ],
      },
      {
        id: 'demo_old_linux',
        label: 'thinkpad-ubuntu · Linux 6.8',
        manifest: {
          schema_version: '2.0',
          created_at: new Date(Date.now() - 86400 * 1000 * 12).toISOString(),
          hostname: 'thinkpad-ubuntu',
          source_os: 'Linux 6.8.0-generic',
          target_os_hint: 'linux',
          bundle_name: 'Old_Ubuntu_Archive',
          total_files: 1960,
          total_size_bytes: 4_120_000_000,
          entries: [
            {
              id: 'ssh',
              name: 'SSH-ключи и config (~/.ssh)',
              source_path: '~/.ssh',
              bundle_path: '03_Keys_And_Shell/ssh',
              target_restore_path: '~/.ssh',
              files_copied: 8,
              bytes_copied: 19_200,
              preserve_permissions: true,
              status: 'collected',
            },
            {
              id: 'shell_history',
              name: 'История команд терминала (~/.bash_history)',
              source_path: '~/.bash_history',
              bundle_path: '03_Keys_And_Shell/shell_history',
              target_restore_path: '~/.bash_history',
              files_copied: 1,
              bytes_copied: 214_000,
              status: 'collected',
            },
            {
              id: 'linux_local_bin',
              name: 'Личные скрипты Linux (~/.local/bin)',
              source_path: '~/.local/bin',
              bundle_path: '03_Keys_And_Shell/local_bin',
              target_restore_path: '~/.local/bin',
              files_copied: 23,
              bytes_copied: 3_400_000,
              preserve_permissions: true,
              status: 'collected',
            },
          ],
          system_snapshots: [
            'ОТКРЫТЬ_АРХИВ.html',
            '06_System_Packages/apt_packages.txt',
            '06_System_Packages/linux_etc_snapshot.txt',
          ],
          discovered_projects: [
            {
              name: 'homelab-docker',
              path: '~/homelab-docker',
              markers: ['.git', 'docker-compose.yml'],
              has_env: true,
              git_dirty: false,
              size_bytes: 1_900_000,
            },
          ],
        },
        apps: [
          { name: 'Firefox', version: '135.0', publisher: 'Mozilla' },
          { name: 'Docker Engine', version: '27.5', publisher: 'Docker' },
          { name: 'Neovim', version: '0.10.4', publisher: 'Neovim' },
        ],
      },
    ]);
  };

  const visibleArchives = useMemo(
    () =>
      activeArchiveId === 'all'
        ? archives
        : archives.filter((a) => a.id === activeArchiveId),
    [archives, activeArchiveId]
  );

  const q = globalQuery.trim().toLowerCase();

  const aggregated = useMemo(() => {
    let totalFiles = 0;
    let totalBytes = 0;
    const entries: Array<{
      machine: string;
      entry: NonNullable<ParsedManifestFile['entries']>[number];
    }> = [];
    const projects: Array<{ machine: string; project: DiscoveredProjectSummary }> = [];
    const apps: Array<{ machine: string; app: InstalledAppEntry }> = [];
    const snapshots: Array<{ machine: string; path: string }> = [];

    for (const arch of visibleArchives) {
      totalFiles += arch.manifest.total_files || arch.diskFilesCount || 0;
      totalBytes += arch.manifest.total_size_bytes || arch.diskTotalBytes || 0;
      const host = arch.manifest.hostname || arch.label;

      for (const e of arch.manifest.entries || []) {
        if (
          !q ||
          e.name.toLowerCase().includes(q) ||
          e.bundle_path.toLowerCase().includes(q) ||
          e.source_path.toLowerCase().includes(q) ||
          host.toLowerCase().includes(q)
        ) {
          entries.push({ machine: host, entry: e });
        }
      }
      for (const p of arch.manifest.discovered_projects || []) {
        if (
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.path.toLowerCase().includes(q) ||
          p.markers.some((m) => m.toLowerCase().includes(q)) ||
          host.toLowerCase().includes(q)
        ) {
          projects.push({ machine: host, project: p });
        }
      }
      for (const a of arch.apps) {
        if (
          !q ||
          a.name.toLowerCase().includes(q) ||
          (a.publisher || '').toLowerCase().includes(q) ||
          host.toLowerCase().includes(q)
        ) {
          apps.push({ machine: host, app: a });
        }
      }
      for (const s of arch.manifest.system_snapshots || []) {
        if (!q || s.toLowerCase().includes(q) || host.toLowerCase().includes(q)) {
          snapshots.push({ machine: host, path: s });
        }
      }
    }

    return { totalFiles, totalBytes, entries, projects, apps, snapshots };
  }, [visibleArchives, q]);

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-slate-950 dark:text-white tracking-tight">
            Архив прошлой жизни и проверка сборок
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Укажите одну собранную папку или целую папку-хранилище с архивами сразу от нескольких старых систем (Windows + старые Linux) — можно искать по проектам, программам и файлам локально без отправки в сеть.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleManifestUpload(e.target.files);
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
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white dark:text-slate-950 bg-blue-600 dark:bg-blue-500 rounded-lg hover:bg-blue-700 dark:hover:bg-blue-400 transition-colors"
          >
            <FolderSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Открыть папку архива (или хранилище)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <FileSearch className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Добавить manifest.json</span>
          </button>

          <button
            type="button"
            onClick={loadSampleVault}
            className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white underline underline-offset-4"
          >
            Показать пример хранилища (Windows + старый Linux)
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-4 flex items-start gap-3 text-sm text-red-900 dark:text-red-200">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div>{error}</div>
        </div>
      )}

      {archives.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Хранилище пока пусто
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            Загрузите папку с внешнего диска, куда вы собрали старую Windows и старые Linux-системы. Вы сможете мгновенно находить нужные конфиги, старые проекты Cursor/Codex и программы со всех компьютеров сразу.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveArchiveId('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeArchiveId === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Все системы ({archives.length})
              </button>
              {archives.map((arch) => (
                <button
                  key={arch.id}
                  type="button"
                  onClick={() => setActiveArchiveId(arch.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeArchiveId === arch.id
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {arch.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex-1 sm:w-64">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Поиск по всем старым ПК..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setArchives([]);
                  setActiveArchiveId('all');
                }}
                aria-label="Очистить загруженные архивы"
                className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Систем в хранилище</div>
              <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                {visibleArchives.length}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Файлов в архиве</div>
              <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                {aggregated.totalFiles.toLocaleString('ru-RU')}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Общий объём</div>
              <div className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                {formatBytes(aggregated.totalBytes)}
              </div>
            </div>
            <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">Найдено проектов</div>
              <div className="font-display text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                {aggregated.projects.length}
              </div>
            </div>
          </div>

          {aggregated.projects.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200/90 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                  Найденные локальные проекты и репозитории ({aggregated.projects.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {aggregated.projects.map(({ machine, project }, i) => (
                  <div
                    key={`${machine}_${project.path}_${i}`}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-semibold text-slate-950 dark:text-slate-100">
                          {project.name}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">{machine}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                          {project.markers.join(' / ')}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {project.path}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] shrink-0">
                      {project.has_env && (
                        <span className="text-amber-700 dark:text-amber-400 font-medium">Есть .env</span>
                      )}
                      {project.git_dirty && (
                        <span className="text-red-700 dark:text-red-400 font-medium">
                          Есть незакоммиченные правки
                        </span>
                      )}
                      {project.size_bytes !== undefined && (
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {formatBytes(project.size_bytes)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200/90 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                Собранные разделы ({aggregated.entries.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-semibold">Система</th>
                    <th className="py-2.5 px-4 font-semibold">Модуль</th>
                    <th className="py-2.5 px-4 font-semibold">Папка в архиве</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Файлы</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Размер</th>
                    <th className="py-2.5 px-4 font-semibold">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {aggregated.entries.map(({ machine, entry }, i) => {
                    const collected = entry.status === 'collected';
                    return (
                      <tr
                        key={`${machine}_${entry.id}_${i}`}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {machine}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                          <div>{entry.name}</div>
                          {entry.preserve_permissions && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              Права chmod сохранены
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                          {entry.bundle_path}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-800 dark:text-slate-200">
                          {(entry.files_copied ?? 0).toLocaleString('ru-RU')}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-slate-800 dark:text-slate-200">
                          {formatBytes(entry.bytes_copied)}
                        </td>
                        <td className="py-3 px-4">
                          {collected ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Собран</span>
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">Не найден на ПК</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {aggregated.apps.length > 0 && (
              <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200/90 dark:border-slate-800">
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Программы со старых ПК ({aggregated.apps.length})
                  </h2>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {aggregated.apps.map(({ machine, app }, index) => (
                    <div
                      key={`${machine}_${app.name}_${index}`}
                      className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100">{app.name}</span>
                        <span className="text-slate-400 ml-2">{machine}</span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {app.version || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {aggregated.snapshots.length > 0 && (
              <div className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200/90 dark:border-slate-800">
                  <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
                    Экспорты, закладки, секреты и чек-листы ({aggregated.snapshots.length})
                  </h2>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {aggregated.snapshots.map(({ machine, path }, idx) => (
                    <div
                      key={`${machine}_${path}_${idx}`}
                      className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <span className="font-mono text-slate-700 dark:text-slate-300 truncate">{path}</span>
                      <span className="text-slate-400 shrink-0">{machine}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
