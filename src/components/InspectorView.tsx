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
            label: `${parsed.hostname || file.name} (программы)`,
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
            (fRel === `${prefix}06_System_Packages/installed_apps.json` ||
              fRel === `${prefix}installed_apps.json`)
          );
        });
        if (appsCandidate) {
          try {
            const parsedApps = JSON.parse(await appsCandidate.text()) as {
              apps?: InstalledAppEntry[];
            };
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
          schema_version: '3.0.0',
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
              name: 'coren33',
              path: 'D:\\Projects\\coren33',
              markers: ['.git', 'package.json', 'AGENTS.md'],
              has_env: true,
              git_dirty: true,
              size_bytes: 8_400_000,
            },
            {
              name: 'kovcheg-app',
              path: 'C:\\Users\\user\\Desktop\\kovcheg-app',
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
          schema_version: '3.0.0',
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
      activeArchiveId === 'all' ? archives : archives.filter((a) => a.id === activeArchiveId),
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
      <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] p-6 space-y-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tracking-[-0.05em]">
            Хранилище прошлой жизни и проверка архивов
          </h1>
          <p className="text-xs text-[#696969] dark:text-[#6b9e78] leading-relaxed">
            Укажите одну папку архива или родительскую папку-хранилище сразу от нескольких старых
            систем (Windows + старые Linux) — поиск идёт полностью локально в браузере.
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
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold border border-[#050505] dark:border-[#00ff41] bg-[#050505] text-white hover:bg-white hover:text-[#050505] dark:bg-[#00ff41] dark:text-[#050505] dark:hover:bg-[#050505] dark:hover:text-[#00ff41] transition-colors cursor-pointer"
          >
            <FolderSearch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Открыть папку архива (или хранилище)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-[#050505] dark:border-[#00ff41] bg-white dark:bg-[#050505] text-[#050505] dark:text-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors cursor-pointer"
          >
            <FileSearch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Добавить manifest.json</span>
          </button>

          <button
            type="button"
            onClick={loadSampleVault}
            className="px-2 py-2 text-xs font-semibold text-[#696969] dark:text-[#6b9e78] hover:text-[#050505] dark:hover:text-[#00ff41] underline underline-offset-4 cursor-pointer"
          >
            Показать пример (Windows + старый Linux)
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-[#f2f2f2] dark:bg-[#0a110b] border border-[#050505] dark:border-[#00ff41] p-4 flex items-start gap-3 text-xs text-[#050505] dark:text-[#00ff41]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong>Ошибка чтения:</strong> {error}
          </div>
        </div>
      )}

      {archives.length === 0 ? (
        <div className="bg-white dark:bg-[#050505] border border-dashed border-[#050505] dark:border-[#00ff41] p-12 text-center space-y-2">
          <p className="text-sm font-bold text-[#050505] dark:text-[#00ff41]">Хранилище пока пусто</p>
          <p className="text-xs text-[#696969] dark:text-[#6b9e78] max-w-lg mx-auto leading-relaxed">
            Загрузите папку с внешнего диска, куда вы собрали старую Windows и старые Linux-системы.
            Можно мгновенно искать конфиги, проекты Cursor/Codex и программы со всех компьютеров
            сразу.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveArchiveId('all')}
                className={`px-3 py-1.5 text-xs font-semibold border border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeArchiveId === 'all'
                    ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505]'
                    : 'bg-white text-[#171717] hover:bg-[#050505] hover:text-white dark:bg-[#050505] dark:text-[#e5f5e9] dark:hover:bg-[#00ff41] dark:hover:text-[#050505]'
                }`}
              >
                Все системы ({archives.length})
              </button>
              {archives.map((arch) => (
                <button
                  key={arch.id}
                  type="button"
                  onClick={() => setActiveArchiveId(arch.id)}
                  className={`px-3 py-1.5 text-xs font-semibold border border-[#050505] dark:border-[#00ff41] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeArchiveId === arch.id
                      ? 'bg-[#050505] text-white dark:bg-[#00ff41] dark:text-[#050505]'
                      : 'bg-white text-[#171717] hover:bg-[#050505] hover:text-white dark:bg-[#050505] dark:text-[#e5f5e9] dark:hover:bg-[#00ff41] dark:hover:text-[#050505]'
                  }`}
                >
                  {arch.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex-1 sm:w-64">
                <Search
                  className="w-3.5 h-3.5 text-[#696969] dark:text-[#6b9e78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="Поиск по всем старым ПК..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] focus:outline-none focus:bg-[#f2f2f2] dark:focus:bg-[#0a110b]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setArchives([]);
                  setActiveArchiveId('all');
                }}
                aria-label="Очистить загруженные архивы"
                className="p-2 border border-[#050505] dark:border-[#00ff41] text-[#050505] dark:text-[#00ff41] hover:bg-[#050505] hover:text-white dark:hover:bg-[#00ff41] dark:hover:text-[#050505] transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 border-t border-l border-[#050505] dark:border-[#00ff41] bg-white dark:bg-[#050505]">
            <div className="p-4 border-r border-b border-[#050505] dark:border-[#00ff41] space-y-1">
              <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Систем</div>
              <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
                {visibleArchives.length}
              </div>
            </div>
            <div className="p-4 border-r border-b border-[#050505] dark:border-[#00ff41] space-y-1">
              <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Файлов</div>
              <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
                {aggregated.totalFiles.toLocaleString('ru-RU')}
              </div>
            </div>
            <div className="p-4 border-r border-b border-[#050505] dark:border-[#00ff41] space-y-1">
              <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Общий объём</div>
              <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
                {formatBytes(aggregated.totalBytes)}
              </div>
            </div>
            <div className="p-4 border-r border-b border-[#050505] dark:border-[#00ff41] space-y-1">
              <div className="text-[11px] text-[#696969] dark:text-[#6b9e78]">Проектов</div>
              <div className="text-2xl font-extrabold text-[#050505] dark:text-[#00ff41] tabular-nums">
                {aggregated.projects.length}
              </div>
            </div>
          </div>

          {aggregated.projects.length > 0 && (
            <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
              <div className="px-5 py-3 border-b border-[#050505] dark:border-[#00ff41] bg-[#f2f2f2] dark:bg-[#0a110b]">
                <h2 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">
                  Найденные локальные проекты и репозитории ({aggregated.projects.length})
                </h2>
              </div>
              <div className="divide-y divide-[#c9c9c9] dark:divide-[#1a3d24]">
                {aggregated.projects.map(({ machine, project }, i) => (
                  <div
                    key={`${machine}_${project.path}_${i}`}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-[#f2f2f2] dark:hover:bg-[#0a110b]"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-bold text-[#050505] dark:text-[#00ff41]">
                          {project.name}
                        </span>
                        <span className="text-[#696969] dark:text-[#6b9e78]">{machine}</span>
                        <span className="text-[#696969]">·</span>
                        <span className="text-[11px] text-[#696969] dark:text-[#6b9e78]">
                          {project.markers.join(' / ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#696969] dark:text-[#6b9e78] truncate">
                        {project.path}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] shrink-0">
                      {project.has_env && (
                        <span className="font-bold text-[#050505] dark:text-[#00ff41]">Есть .env</span>
                      )}
                      {project.git_dirty && (
                        <span className="font-bold text-[#050505] dark:text-[#00ff41] underline underline-offset-4">
                          Незакоммичено
                        </span>
                      )}
                      {project.size_bytes !== undefined && (
                        <span className="tabular-nums text-[#696969] dark:text-[#6b9e78]">
                          {formatBytes(project.size_bytes)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
            <div className="px-5 py-3 border-b border-[#050505] dark:border-[#00ff41] bg-[#f2f2f2] dark:bg-[#0a110b]">
              <h2 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">
                Собранные разделы ({aggregated.entries.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#050505] dark:border-[#00ff41] text-[#696969] dark:text-[#6b9e78]">
                    <th className="py-2.5 px-4 font-bold">Система</th>
                    <th className="py-2.5 px-4 font-bold">Модуль</th>
                    <th className="py-2.5 px-4 font-bold">Папка в архиве</th>
                    <th className="py-2.5 px-4 font-bold text-right">Файлы</th>
                    <th className="py-2.5 px-4 font-bold text-right">Размер</th>
                    <th className="py-2.5 px-4 font-bold">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#c9c9c9] dark:divide-[#1a3d24]">
                  {aggregated.entries.map(({ machine, entry }, i) => {
                    const collected = entry.status === 'collected';
                    return (
                      <tr
                        key={`${machine}_${entry.id}_${i}`}
                        className="hover:bg-[#f2f2f2] dark:hover:bg-[#0a110b]"
                      >
                        <td className="py-3 px-4 text-[11px] text-[#696969] dark:text-[#6b9e78] whitespace-nowrap">
                          {machine}
                        </td>
                        <td className="py-3 px-4 font-bold text-[#050505] dark:text-[#00ff41]">
                          <div>{entry.name}</div>
                          {entry.preserve_permissions && (
                            <div className="text-[11px] font-normal text-[#696969] dark:text-[#6b9e78]">
                              Права chmod сохранены
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#171717] dark:text-[#e5f5e9]">
                          {entry.bundle_path}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-[#050505] dark:text-[#00ff41]">
                          {(entry.files_copied ?? 0).toLocaleString('ru-RU')}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-[#050505] dark:text-[#00ff41]">
                          {formatBytes(entry.bytes_copied)}
                        </td>
                        <td className="py-3 px-4">
                          {collected ? (
                            <span className="inline-flex items-center gap-1.5 text-[#050505] dark:text-[#00ff41] font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Собран</span>
                            </span>
                          ) : (
                            <span className="text-[#696969] dark:text-[#6b9e78]">Не найден</span>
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
              <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
                <div className="px-5 py-3 border-b border-[#050505] dark:border-[#00ff41] bg-[#f2f2f2] dark:bg-[#0a110b]">
                  <h2 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">
                    Программы со старых ПК ({aggregated.apps.length})
                  </h2>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#c9c9c9] dark:divide-[#1a3d24]">
                  {aggregated.apps.map(({ machine, app }, index) => (
                    <div
                      key={`${machine}_${app.name}_${index}`}
                      className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#050505] dark:text-[#00ff41]">{app.name}</span>
                        <span className="text-[#696969] dark:text-[#6b9e78] ml-2">{machine}</span>
                      </div>
                      <span className="tabular-nums text-[#696969] dark:text-[#6b9e78] shrink-0">
                        {app.version || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {aggregated.snapshots.length > 0 && (
              <div className="bg-white dark:bg-[#050505] border border-[#050505] dark:border-[#00ff41]">
                <div className="px-5 py-3 border-b border-[#050505] dark:border-[#00ff41] bg-[#f2f2f2] dark:bg-[#0a110b]">
                  <h2 className="text-xs font-bold text-[#050505] dark:text-[#00ff41]">
                    Экспорты, закладки, секреты и чек-листы ({aggregated.snapshots.length})
                  </h2>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-[#c9c9c9] dark:divide-[#1a3d24]">
                  {aggregated.snapshots.map(({ machine, path }, idx) => (
                    <div
                      key={`${machine}_${path}_${idx}`}
                      className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <span className="text-[#171717] dark:text-[#e5f5e9] truncate">{path}</span>
                      <span className="text-[#696969] dark:text-[#6b9e78] shrink-0">{machine}</span>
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
