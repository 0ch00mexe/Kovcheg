export type TargetOS = 'windows' | 'macos' | 'linux';

export type CategoryId =
  | 'personal'
  | 'browsers'
  | 'ai'
  | 'keys'
  | 'devtools'
  | 'apps'
  | 'system';

export type ScriptEngine = 'gui' | 'python' | 'powershell' | 'bash' | 'restore';

export type WorkspaceView = 'catalog' | 'structure' | 'scripts' | 'inspector';

export interface OSPaths {
  windows?: string;
  macos?: string;
  linux?: string;
}

export interface MigrationItem {
  id: string;
  name: string;
  category: CategoryId;
  description: string;
  targetSubdir: string;
  paths: OSPaths;
  preserves: string[];
  warningNote?: string;
  preservePermissions?: boolean;
  excludePatterns?: string[];
  extraCommand?: OSPaths;
  defaultSelected?: boolean;
  estimatedNote: string;
  crossOsNote?: string;
}

export interface CustomPathItem {
  id: string;
  name: string;
  sourcePath: string;
  targetSubdir: string;
  preservePermissions: boolean;
  notes?: string;
}

export interface BundleSettings {
  bundleName: string;
  archiveFormat: 'folder' | 'zip' | 'tar.gz';
  encryptArchive: boolean;
  excludeHeavyCaches: boolean;
  maxFileSizeMb: number;
  customExcludes: string;
  includeSystemPackages: boolean;
  includeChecksumManifest: boolean;
  closeBrowsersPrompt: boolean;
  exportReadableBrowsers: boolean;
  exportHiddenSystemSecrets: boolean;
  buildTimeCapsuleHtml: boolean;
  autoScanProjects: boolean;
}

export interface MigrationPreset {
  id: string;
  name: string;
  description: string;
  itemIds: string[];
  recommendedSourceOS?: TargetOS;
  recommendedTargetOS?: TargetOS;
}

export interface ManifestEntryPreview {
  id: string;
  name: string;
  category: CategoryId;
  source_path: string;
  bundle_path: string;
  target_restore_path: string;
  preserve_permissions: boolean;
  preserves: string[];
  exclude: string[];
  extra_command?: string;
}

export interface DiscoveredProjectSummary {
  name: string;
  path: string;
  markers: string[];
  has_env?: boolean;
  git_dirty?: boolean;
  size_bytes?: number;
}

export interface ParsedManifestFile {
  schema_version?: string;
  created_at?: string;
  hostname?: string;
  source_os?: string;
  target_os_hint?: string;
  bundle_name?: string;
  total_files?: number;
  total_size_bytes?: number;
  entries?: Array<{
    id: string;
    name: string;
    category?: string;
    source_path: string;
    bundle_path: string;
    target_restore_path?: string;
    files_copied?: number;
    bytes_copied?: number;
    preserve_permissions?: boolean;
    status?: string;
    sha256_sample?: Record<string, string>;
    error?: string;
  }>;
  system_snapshots?: string[];
  browser_exports?: string[];
  hidden_exports?: string[];
  discovered_projects?: DiscoveredProjectSummary[];
}
