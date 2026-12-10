import { MIGRATION_ITEMS } from '../data/catalog';
import {
  BundleSettings,
  CustomPathItem,
  ManifestEntryPreview,
  MigrationItem,
  TargetOS,
} from '../types/migration';

const HEAVY_CACHE_EXCLUDES = [
  'node_modules',
  '.git/objects',
  '__pycache__',
  '.venv',
  'venv',
  'Cache',
  'Code Cache',
  'GPUCache',
  'ShaderCache',
  '.DS_Store',
  'Thumbs.db',
];

function parseCustomExcludes(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function resolveSelectedItems(selectedIds: string[], sourceOS: TargetOS): MigrationItem[] {
  const idSet = new Set(selectedIds);
  return MIGRATION_ITEMS.filter((item) => idSet.has(item.id) && Boolean(item.paths[sourceOS]));
}

export function buildManifestPreview(
  sourceOS: TargetOS,
  targetOS: TargetOS,
  selectedIds: string[],
  customPaths: CustomPathItem[],
  settings: BundleSettings
) {
  const items = resolveSelectedItems(selectedIds, sourceOS);
  const extraExcludes = parseCustomExcludes(settings.customExcludes);

  const entries: ManifestEntryPreview[] = items.map((item) => {
    const srcPath = item.paths[sourceOS] || '';
    const dstPath = item.paths[targetOS] || item.paths[sourceOS] || `~/${item.targetSubdir}`;
    const excludes = [
      ...(item.excludePatterns || []),
      ...(settings.excludeHeavyCaches ? HEAVY_CACHE_EXCLUDES : []),
      ...extraExcludes,
    ];

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      source_path: srcPath,
      bundle_path: item.targetSubdir,
      target_restore_path: dstPath,
      preserve_permissions: Boolean(item.preservePermissions),
      preserves: item.preserves,
      exclude: Array.from(new Set(excludes)),
      ...(item.extraCommand?.[sourceOS] ? { extra_command: item.extraCommand[sourceOS] } : {}),
    };
  });

  for (const custom of customPaths) {
    entries.push({
      id: custom.id,
      name: custom.name,
      category: 'personal',
      source_path: custom.sourcePath,
      bundle_path: custom.targetSubdir || `07_Custom/${custom.name.replace(/\s+/g, '_')}`,
      target_restore_path: custom.sourcePath,
      preserve_permissions: custom.preservePermissions,
      preserves: ['Пользовательские файлы', 'Временные метки'],
      exclude: Array.from(
        new Set([
          ...(settings.excludeHeavyCaches ? HEAVY_CACHE_EXCLUDES : []),
          ...extraExcludes,
        ])
      ),
    });
  }

  return {
    schema_version: '3.0.0',
    generator: 'Ковчег 3.0 — Оффлайн переезд и архив систем',
    bundle_name: settings.bundleName,
    source_os: sourceOS,
    target_os_hint: targetOS,
    archive_format: settings.archiveFormat,
    encrypted: settings.encryptArchive,
    max_file_size_mb: settings.maxFileSizeMb,
    include_checksums: settings.includeChecksumManifest,
    include_system_packages: settings.includeSystemPackages,
    export_readable_browsers: settings.exportReadableBrowsers,
    export_hidden_system_secrets: settings.exportHiddenSystemSecrets,
    build_time_capsule_html: settings.buildTimeCapsuleHtml,
    auto_scan_projects: settings.autoScanProjects,
    entries,
  };
}

const PYTHON_CRYPTO_BLOCK = `
MAGIC_HEADER = b"KOVCHEG1"

def _derive_keys(password: str, salt: bytes) -> tuple[bytes, bytes]:
    master = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 200_000, dklen=64)
    return master[:32], master[32:]

def _xor_keystream(enc_key: bytes, nonce: bytes, data: bytes) -> bytes:
    out = bytearray(len(data))
    counter = 0
    offset = 0
    while offset < len(data):
        block = hashlib.sha256(enc_key + nonce + counter.to_bytes(8, "big")).digest()
        chunk_len = min(32, len(data) - offset)
        for i in range(chunk_len):
            out[offset + i] = data[offset + i] ^ block[i]
        offset += chunk_len
        counter += 1
    return bytes(out)

def encrypt_file_kovcheg(src_path: Path, dst_path: Path, password: str) -> None:
    salt = os.urandom(16)
    nonce = os.urandom(16)
    enc_key, mac_key = _derive_keys(password, salt)
    plaintext = src_path.read_bytes()
    ciphertext = _xor_keystream(enc_key, nonce, plaintext)
    mac = hmac.new(mac_key, MAGIC_HEADER + salt + nonce + ciphertext, hashlib.sha256).digest()
    dst_path.write_bytes(MAGIC_HEADER + salt + nonce + mac + ciphertext)

def decrypt_file_kovcheg(enc_path: Path, dst_path: Path, password: str) -> None:
    blob = enc_path.read_bytes()
    if len(blob) < 72 or blob[:8] != MAGIC_HEADER:
        raise ValueError("Файл не является корректным шифроархивом Ковчег (.kovcheg)")
    salt = blob[8:24]
    nonce = blob[24:40]
    expected_mac = blob[40:72]
    ciphertext = blob[72:]
    enc_key, mac_key = _derive_keys(password, salt)
    actual_mac = hmac.new(mac_key, MAGIC_HEADER + salt + nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(expected_mac, actual_mac):
        raise ValueError("Неверный пароль или повреждённый архив")
    dst_path.write_bytes(_xor_keystream(enc_key, nonce, ciphertext))
`;

const PYTHON_APP_INVENTORY_BLOCK = `
def _normalize_app_name(name: str) -> str:
    cleaned = name.lower().strip()
    cleaned = re.sub(r"\\((?:x64|x86|64-bit|32-bit|arm64|user|machine)\\)", "", cleaned)
    cleaned = re.sub(r"\\b\\d+(?:\\.\\d+)+\\b", "", cleaned)
    cleaned = re.sub(r"[^a-zа-яё0-9]+", " ", cleaned)
    return cleaned.strip()

def collect_human_apps() -> list[dict]:
    sys_name = platform.system().lower()
    apps_by_key: dict[str, dict] = {}
    def add_app(name: str, version: str = "", publisher: str = "", source: str = "") -> None:
        clean_name = (name or "").strip()
        if not clean_name:
            return
        key = _normalize_app_name(clean_name) or clean_name.lower()
        existing = apps_by_key.get(key)
        if not existing or (version and not existing.get("version")):
            apps_by_key[key] = {"name": clean_name, "version": (version or "").strip(), "publisher": (publisher or "").strip(), "source": source}

    if sys_name == "windows":
        try:
            import winreg
            roots = [
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
                (winreg.HKEY_CURRENT_USER, r"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall"),
            ]
            skip_re = re.compile(r"^(KB\\d+|Update for |Security Update|Hotfix for )", re.IGNORECASE)
            for hive, subkey in roots:
                try:
                    with winreg.OpenKey(hive, subkey) as key:
                        for i in range(winreg.QueryInfoKey(key)[0]):
                            try:
                                sname = winreg.EnumKey(key, i)
                                with winreg.OpenKey(key, sname) as item:
                                    def _v(f: str) -> str:
                                        try:
                                            val, _ = winreg.QueryValueEx(item, f)
                                            return str(val) if val is not None else ""
                                        except OSError:
                                            return ""
                                    if _v("SystemComponent") == "1" or _v("ParentKeyName"):
                                        continue
                                    dn = _v("DisplayName")
                                    if dn and not skip_re.match(dn):
                                        add_app(dn, _v("DisplayVersion"), _v("Publisher"), "Windows Registry")
                            except OSError:
                                continue
                except OSError:
                    continue
        except ImportError:
            pass
    elif sys_name == "darwin":
        for root in [Path("/Applications"), Path.home() / "Applications"]:
            if root.exists():
                for app_dir in list(root.glob("*.app")) + list(root.glob("Utilities/*.app")):
                    aname, aver = app_dir.stem, ""
                    pp = app_dir / "Contents" / "Info.plist"
                    if pp.exists():
                        try:
                            with pp.open("rb") as pf:
                                info = plistlib.load(pf)
                            aname = str(info.get("CFBundleDisplayName") or info.get("CFBundleName") or app_dir.stem)
                            aver = str(info.get("CFBundleShortVersionString") or "")
                        except Exception:
                            pass
                    add_app(aname, aver, "", "Applications")
    else:
        for ddir in [Path("/usr/share/applications"), Path("/usr/local/share/applications"), Path("/var/lib/flatpak/exports/share/applications"), Path.home() / ".local/share/applications"]:
            if not ddir.exists():
                continue
            for df in ddir.glob("*.desktop"):
                try:
                    raw = df.read_text(encoding="utf-8", errors="ignore")
                except OSError:
                    continue
                in_e, nval, cval, hide = False, "", "", False
                for line in raw.splitlines():
                    s = line.strip()
                    if s.startswith("["):
                        in_e = (s == "[Desktop Entry]")
                        continue
                    if not in_e or "=" not in s:
                        continue
                    k, v = s.split("=", 1)
                    if k in ("NoDisplay", "Hidden") and v.lower() == "true":
                        hide = True
                    elif k == "Name" and not nval:
                        nval = v.strip()
                    elif k == "Comment" and not cval:
                        cval = v.strip()
                if nval and not hide:
                    add_app(nval, "", cval, "Desktop App")
    return sorted(apps_by_key.values(), key=lambda x: x["name"].lower())

def export_human_apps_report(bundle_dir: Path) -> list[str]:
    pkg_dir = bundle_dir / "06_System_Packages"
    pkg_dir.mkdir(parents=True, exist_ok=True)
    apps = collect_human_apps()
    host = socket.gethostname()
    os_label = f"{platform.system()} {platform.release()}"
    created = datetime.now().strftime("%Y-%m-%d %H:%M")
    (pkg_dir / "installed_apps.json").write_text(
        json.dumps({"schema_version": "1.0", "created_at": datetime.now(timezone.utc).isoformat(), "hostname": host, "source_os": os_label, "total_apps": len(apps), "apps": apps}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    lines = [f"СПИСОК УСТАНОВЛЕННЫХ ПРОГРАММ — {host} ({os_label})", f"Дата: {created} | Всего: {len(apps)}", "=" * 70, ""]
    for idx, app in enumerate(apps, start=1):
        ver = f" v{app['version']}" if app.get("version") else ""
        pub = f" — {app['publisher']}" if app.get("publisher") else ""
        lines.append(f"{idx:>3}. {app['name']}{ver}{pub}")
    (pkg_dir / "МОИ_ПРОГРАММЫ.txt").write_text("\\n".join(lines) + "\\n", encoding="utf-8")
    rows = "".join(
        f'<label class="row" data-name="{html.escape(a["name"].lower())}"><input type="checkbox" data-idx="{i}"><span class="name">{html.escape(a["name"])}</span><span class="meta">{html.escape(a.get("version") or "—")}</span></label>'
        for i, a in enumerate(apps, start=1)
    )
    html_doc = (
        '<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Мои программы — Ковчег 3.0</title>'
        '<style>:root{--bg:#ffffff;--el:#f2f2f2;--ink:#050505;--txt:#171717;--mut:#696969;--bd:#c9c9c9}[data-theme="dark"]{--bg:#050505;--el:#0a110b;--ink:#00ff41;--txt:#e5f5e9;--mut:#6b9e78;--bd:#1a3d24}'
        '*{box-sizing:border-box}body{font-family:ui-monospace,"SFMono-Regular",Menlo,Monaco,Consolas,monospace;background:var(--bg);color:var(--txt);max-width:900px;margin:28px auto;padding:0 16px;'
        'background-image:linear-gradient(to right,color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px),linear-gradient(to bottom,color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px);background-size:32px 32px}'
        '.head,.list{background:var(--bg);border:1px solid var(--ink)}.head{padding:18px;margin-bottom:14px}.top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px}'
        'h2{margin:0;font-size:16px;text-transform:uppercase;letter-spacing:-0.02em;color:var(--ink)}.btn{border:1px solid var(--ink);background:var(--bg);color:var(--ink);padding:6px 10px;font:inherit;font-size:12px;font-weight:700;cursor:pointer}'
        '.btn:hover{background:var(--ink);color:var(--bg)}.row{display:grid;grid-template-columns:24px 1fr 140px;gap:10px;padding:9px 14px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer}'
        '.row:hover{background:var(--el)}.row.done .name{text-decoration:line-through;color:var(--mut)}input[type=search]{padding:7px 10px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);font:inherit;font-size:12px;width:280px}</style></head><body>'
        f'<div class="head"><div class="top"><h2>Чек-лист программ · {html.escape(host)} · {html.escape(created)}</h2><button class="btn" id="th" type="button">◑ Матрица</button></div>'
        f'<input id="q" type="search" placeholder="Поиск программы..."> <span id="st" style="font-size:12px;color:var(--mut);margin-left:10px">0 / {len(apps)}</span></div>'
        f'<div class="list">{rows}</div><script>'
        'var tk="kov_theme",rt=document.documentElement,tb=document.getElementById("th");function st(){var d=rt.getAttribute("data-theme")==="dark";tb.textContent=d?"◐ Светлая":"◑ Матрица";}'
        'if(localStorage.getItem(tk)==="dark")rt.setAttribute("data-theme","dark");st();'
        'tb.addEventListener("click",function(){var n=rt.getAttribute("data-theme")==="dark"?"light":"dark";rt.setAttribute("data-theme",n);localStorage.setItem(tk,n);st();});'
        'var k="kov_apps_' + html.escape(host) + '",s=JSON.parse(localStorage.getItem(k)||"{}"),bs=[].slice.call(document.querySelectorAll("input[type=checkbox]"));'
        'function u(){var d=0;bs.forEach(function(b){b.closest(".row").classList.toggle("done",b.checked);if(b.checked)d++;});document.getElementById("st").textContent="Отмечено: "+d+" из "+bs.length;}'
        'bs.forEach(function(b){b.checked=!!s[b.dataset.idx];b.addEventListener("change",function(){s[b.dataset.idx]=b.checked;localStorage.setItem(k,JSON.stringify(s));u();});});'
        'document.getElementById("q").addEventListener("input",function(e){var v=e.target.value.trim().toLowerCase();document.querySelectorAll(".row").forEach(function(r){r.style.display=!v||r.dataset.name.indexOf(v)!==-1?"grid":"none";});});u();'
        '</script></body></html>'
    )
    (pkg_dir / "МОИ_ПРОГРАММЫ.html").write_text(html_doc, encoding="utf-8")
    return ["06_System_Packages/МОИ_ПРОГРАММЫ.txt", "06_System_Packages/МОИ_ПРОГРАММЫ.html", "06_System_Packages/installed_apps.json"]

def compare_installed_apps(old_apps: list[dict]) -> tuple[list[dict], list[dict]]:
    cur = collect_human_apps()
    cur_keys = {_normalize_app_name(a["name"]) for a in cur if _normalize_app_name(a["name"])}
    cur_raw = {a["name"].lower().strip() for a in cur}
    missing, installed = [], []
    for app in old_apps:
        raw = (app.get("name") or "").lower().strip()
        norm = _normalize_app_name(app.get("name") or "")
        (installed if (raw in cur_raw or (norm and norm in cur_keys)) else missing).append(app)
    return missing, installed
`;

export function generateRestoreScript(
  _sourceOS: TargetOS,
  targetOS: TargetOS,
  settings: BundleSettings
): string {
  return `#!/usr/bin/env python3
"""
Автономный скрипт восстановления из пакета «${settings.bundleName}» (100% оффлайн).
Запуск:
  python3 restore_migration.py --dry-run   (предпросмотр без записи)
  python3 restore_migration.py             (восстановление файлов, настроек и прав)
Если пакет зашифрован в .kovcheg, передайте --decrypt <путь к .kovcheg>.
"""

import argparse
import getpass
import hashlib
import hmac
import json
import os
import platform
import shutil
import sys
import zipfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
MANIFEST_PATH = BASE_DIR / "manifest.json"
${PYTHON_CRYPTO_BLOCK}

def expand_target_path(raw_path: str) -> Path:
    if not raw_path:
        return Path.home()
    sys_name = platform.system().lower()
    expanded = raw_path
    if sys_name == "windows":
        expanded = os.path.expandvars(expanded)
        if expanded.startswith("~/") or expanded == "~":
            expanded = str(Path.home() / expanded[2:])
    else:
        home = str(Path.home())
        expanded = expanded.replace("%USERPROFILE%", home)
        if sys_name == "darwin":
            expanded = expanded.replace("%APPDATA%", f"{home}/Library/Application Support")
            expanded = expanded.replace("%LOCALAPPDATA%", f"{home}/Library/Application Support")
        else:
            expanded = expanded.replace("%APPDATA%", f"{home}/.config")
            expanded = expanded.replace("%LOCALAPPDATA%", f"{home}/.local/share")
        expanded = expanded.replace("\\\\", "/")
        expanded = os.path.expanduser(expanded)
    return Path(expanded)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_checksums(base_dir: Path, manifest: dict) -> int:
    mismatches = 0
    for entry in manifest.get("entries", []):
        samples = entry.get("sha256_sample") or {}
        for rel_file, expected_hash in samples.items():
            target = base_dir / entry["bundle_path"] / rel_file
            if target.exists() and target.is_file():
                actual = sha256_file(target)
                if actual != expected_hash:
                    print(f"[ОШИБКА ХЭША] {target}: ожидалось {expected_hash[:12]}, получено {actual[:12]}")
                    mismatches += 1
    return mismatches


def fix_unix_permissions(target_path: Path, entry_id: str) -> None:
    if platform.system().lower() == "windows":
        return
    if entry_id in ("ssh", "gnupg", "vpn_configs", "npm_pip_rc"):
        try:
            if target_path.is_dir():
                os.chmod(target_path, 0o700)
                for root, dirs, files in os.walk(target_path):
                    for d in dirs:
                        os.chmod(Path(root) / d, 0o700)
                    for fname in files:
                        fpath = Path(root) / fname
                        if fname.endswith(".pub") or fname in ("known_hosts", "config"):
                            os.chmod(fpath, 0o644)
                        else:
                            os.chmod(fpath, 0o600)
            else:
                os.chmod(target_path, 0o600)
            print(f"  [Права] Восстановлены chmod 700/600 для {target_path}")
        except OSError as exc:
            print(f"  [Предупреждение] Не удалось выставить chmod для {target_path}: {exc}")


def copy_with_backup(src: Path, dst: Path, dry_run: bool, overwrite: bool) -> int:
    copied = 0
    try:
        if src.is_file():
            if dry_run:
                print(f"  [DRY-RUN] Файл {src} -> {dst}")
                return 1
            dst.parent.mkdir(parents=True, exist_ok=True)
            if dst.exists() and not overwrite:
                backup = dst.with_name(dst.name + ".bak_before_restore")
                shutil.copy2(dst, backup)
            shutil.copy2(src, dst)
            return 1

        for root, _, files in os.walk(src):
            rel_root = Path(root).relative_to(src)
            target_dir = dst / rel_root
            if not dry_run:
                target_dir.mkdir(parents=True, exist_ok=True)
            for file_name in files:
                src_file = Path(root) / file_name
                dst_file = target_dir / file_name
                if dry_run:
                    copied += 1
                    continue
                if dst_file.exists() and not overwrite:
                    backup = dst_file.with_name(dst_file.name + ".bak")
                    if not backup.exists():
                        shutil.copy2(dst_file, backup)
                shutil.copy2(src_file, dst_file)
                copied += 1
        if dry_run:
            print(f"  [DRY-RUN] Папка {src} -> {dst} (файлов: {copied})")
    except PermissionError as exc:
        print(f"  [Нужны права администратора] Пропущено {dst}: {exc}")
    return copied


def main() -> None:
    parser = argparse.ArgumentParser(description="Восстановление данных из архива Ковчег")
    parser.add_argument("--dry-run", action="store_true", help="Показать план без записи на диск")
    parser.add_argument("--overwrite", action="store_true", help="Перезаписывать файлы без создания .bak")
    parser.add_argument("--skip-verify", action="store_true", help="Пропустить проверку SHA-256")
    parser.add_argument("--decrypt", type=str, help="Путь к зашифрованному файлу .kovcheg")
    args = parser.parse_args()

    work_dir = BASE_DIR
    if args.decrypt:
        enc_path = Path(args.decrypt).resolve()
        pwd = getpass.getpass("Введите пароль от архива .kovcheg: ")
        zip_out = enc_path.with_suffix(".zip")
        decrypt_file_kovcheg(enc_path, zip_out, pwd)
        extract_dir = enc_path.parent / enc_path.stem.replace(".zip", "")
        with zipfile.ZipFile(zip_out, "r") as zf:
            zf.extractall(enc_path.parent)
        zip_out.unlink(missing_ok=True)
        work_dir = extract_dir if extract_dir.exists() else enc_path.parent

    manifest_file = work_dir / "manifest.json"
    if not manifest_file.exists():
        print(f"Файл manifest.json не найден в {work_dir}")
        sys.exit(1)

    manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
    print("=" * 64)
    print(f"Восстановление: {manifest.get('bundle_name', 'Migration Bundle')}")
    print(f"Собрано на:     {manifest.get('source_os')} ({manifest.get('hostname')})")
    print(f"Текущая ОС:     {platform.system()} (план под ${targetOS})")
    print("=" * 64)

    if not args.skip_verify:
        print("\\n[1/3] Проверка контрольных сумм SHA-256...")
        errors = verify_checksums(work_dir, manifest)
        if errors > 0:
            print(f"Обнаружено несовпадений: {errors}. Прервано.")
            sys.exit(2)
        print("  Целостность подтверждена.")

    print("\\n[2/3] Восстановление файлов и настроек...")
    total_restored = 0
    for entry in manifest.get("entries", []):
        if entry.get("id") == "packages_snapshot":
            continue
        bundle_src = work_dir / entry["bundle_path"]
        if not bundle_src.exists():
            print(f"  [Пропуск] {entry['name']} — отсутствует в папке переноса")
            continue

        target_raw = entry.get("target_restore_path") or entry.get("source_path")
        dst = expand_target_path(target_raw)
        print(f"-> {entry['name']} => {dst}")
        count = copy_with_backup(bundle_src, dst, args.dry_run, args.overwrite)
        total_restored += count
        if not args.dry_run and entry.get("preserve_permissions"):
            fix_unix_permissions(dst, entry["id"])

    print(f"\\n[3/3] Итог: обработано файлов: {total_restored}")
    pkg_dir = work_dir / "06_System_Packages"
    if pkg_dir.exists():
        print("\\nСнимки программ находятся в 06_System_Packages/:")
        print("  Windows: winget import -i 06_System_Packages/installed_packages.json")
        print("  macOS:   brew bundle --file=06_System_Packages/Brewfile")
        print("  VS Code: xargs -n 1 code --install-extension < 04_IDE_And_Tools/vscode_extensions.txt")


if __name__ == "__main__":
    main()
`;
}

export function generatePythonCollector(
  sourceOS: TargetOS,
  targetOS: TargetOS,
  selectedIds: string[],
  customPaths: CustomPathItem[],
  settings: BundleSettings
): string {
  const manifest = buildManifestPreview(sourceOS, targetOS, selectedIds, customPaths, settings);
  const configJson = JSON.stringify(manifest.entries, null, 2);
  const restoreScript = generateRestoreScript(sourceOS, targetOS, settings);
  const safeRestore = restoreScript.replace(/"""/g, '\\"\\"\\"');

  return `#!/usr/bin/env python3
"""
Ковчег — Кроссплатформенный оффлайн-сборщик важных файлов, браузеров, ключей и метаданных.
Поддерживает: Windows 10/11, macOS, Linux (Python 3.8+, без сторонних библиотек и интернета).
Запуск: python3 collect_migration.py
"""

import fnmatch
import getpass
import hashlib
import hmac
import html
import json
import os
import platform
import plistlib
import re
import shutil
import socket
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

BUNDLE_NAME = ${JSON.stringify(settings.bundleName)}
SOURCE_OS_TARGET = ${JSON.stringify(sourceOS)}
TARGET_OS_HINT = ${JSON.stringify(targetOS)}
ARCHIVE_FORMAT = ${JSON.stringify(settings.archiveFormat)}
ENCRYPT_ARCHIVE = ${settings.encryptArchive ? 'True' : 'False'}
MAX_FILE_SIZE_BYTES = ${settings.maxFileSizeMb > 0 ? settings.maxFileSizeMb * 1024 * 1024 : 0}
INCLUDE_CHECKSUMS = ${settings.includeChecksumManifest ? 'True' : 'False'}
INCLUDE_PACKAGES = ${settings.includeSystemPackages ? 'True' : 'False'}
CLOSE_BROWSERS_PROMPT = ${settings.closeBrowsersPrompt ? 'True' : 'False'}

ENTRIES_CONFIG = json.loads(r'''${configJson}''')

RESTORE_SCRIPT_BODY = """${safeRestore}"""
${PYTHON_CRYPTO_BLOCK}
${PYTHON_APP_INVENTORY_BLOCK}

def expand_path(raw: str) -> Path:
    expanded = os.path.expandvars(raw)
    expanded = os.path.expanduser(expanded)
    return Path(expanded)


def is_excluded(rel_path: str, patterns: list) -> bool:
    parts = Path(rel_path).parts
    name = Path(rel_path).name
    for pat in patterns:
        if fnmatch.fnmatch(name, pat) or fnmatch.fnmatch(rel_path, pat) or any(fnmatch.fnmatch(p, pat) for p in parts):
            return True
    return False


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def is_kovcheg_bundle_dir(path: Path) -> bool:
    manifest_file = path / "manifest.json"
    if not manifest_file.is_file():
        return False
    try:
        head = manifest_file.read_text(encoding="utf-8", errors="ignore")[:512]
        return '"schema_version"' in head and '"bundle_name"' in head
    except OSError:
        return False


def copy_entry(src: Path, dst: Path, excludes: list, bundle_resolved: Path) -> tuple[int, int, int, dict]:
    files_copied = 0
    bytes_copied = 0
    skipped_large = 0
    sha_samples = {}

    if not src.exists():
        return 0, 0, 0, {}

    src_resolved = src.resolve()
    if src_resolved == bundle_resolved or bundle_resolved in src_resolved.parents:
        print("    [Пропуск: папка назначения внутри пути сбора]")
        return 0, 0, 0, {}

    if src.is_file():
        size = src.stat().st_size
        if MAX_FILE_SIZE_BYTES > 0 and size > MAX_FILE_SIZE_BYTES:
            return 0, 0, 1, {}
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        if INCLUDE_CHECKSUMS and size < 25 * 1024 * 1024:
            sha_samples[src.name] = file_sha256(dst)
        return 1, size, 0, sha_samples

    for root, dirs, files in os.walk(src, followlinks=False):
        rel_root = Path(root).relative_to(src)
        rel_str = "" if str(rel_root) == "." else str(rel_root).replace("\\\\", "/")

        kept_dirs = []
        for d in dirs:
            dp = Path(root) / d
            try:
                if dp.resolve() == bundle_resolved:
                    continue
            except OSError:
                pass
            if is_kovcheg_bundle_dir(dp):
                continue
            if not is_excluded(f"{rel_str}/{d}".lstrip("/"), excludes):
                kept_dirs.append(d)
        dirs[:] = kept_dirs

        target_dir = dst / rel_root
        target_dir.mkdir(parents=True, exist_ok=True)

        for fname in files:
            rel_file = f"{rel_str}/{fname}".lstrip("/")
            if is_excluded(rel_file, excludes):
                continue
            src_file = Path(root) / fname
            dst_file = target_dir / fname
            try:
                src_size = src_file.stat().st_size
                if MAX_FILE_SIZE_BYTES > 0 and src_size > MAX_FILE_SIZE_BYTES:
                    skipped_large += 1
                    continue
                shutil.copy2(src_file, dst_file)
                fsize = dst_file.stat().st_size
                files_copied += 1
                bytes_copied += fsize
                if INCLUDE_CHECKSUMS and len(sha_samples) < 50 and fsize < 15 * 1024 * 1024:
                    sha_samples[rel_file] = file_sha256(dst_file)
            except (OSError, PermissionError) as err:
                print(f"  [Пропуск заблокированного файла] {src_file}: {err}")

    return files_copied, bytes_copied, skipped_large, sha_samples


def export_system_snapshots(bundle_root: Path) -> list[str]:
    snapshots = export_human_apps_report(bundle_root)
    pkg_dir = bundle_root / "06_System_Packages"
    pkg_dir.mkdir(parents=True, exist_ok=True)
    sys_name = platform.system().lower()

    if sys_name == "windows" and shutil.which("winget"):
        out_file = pkg_dir / "installed_packages.json"
        subprocess.run(["winget", "export", "-o", str(out_file), "--accept-source-agreements"], check=False)
        if out_file.exists():
            snapshots.append("06_System_Packages/installed_packages.json")

    if sys_name == "darwin" and shutil.which("brew"):
        out_file = pkg_dir / "Brewfile"
        subprocess.run(["brew", "bundle", "dump", f"--file={out_file}", "--force"], check=False)
        if out_file.exists():
            snapshots.append("06_System_Packages/Brewfile")

    if sys_name == "linux":
        if shutil.which("dpkg"):
            res = subprocess.run(["dpkg", "--get-selections"], capture_output=True, text=True, check=False)
            if res.stdout:
                (pkg_dir / "apt_packages.txt").write_text(res.stdout, encoding="utf-8")
                snapshots.append("06_System_Packages/apt_packages.txt")
        if shutil.which("pacman"):
            res = subprocess.run(["pacman", "-Qqe"], capture_output=True, text=True, check=False)
            if res.stdout:
                (pkg_dir / "pacman_packages.txt").write_text(res.stdout, encoding="utf-8")
                snapshots.append("06_System_Packages/pacman_packages.txt")
        if shutil.which("flatpak"):
            res = subprocess.run(["flatpak", "list", "--app", "--columns=application"], capture_output=True, text=True, check=False)
            if res.stdout:
                (pkg_dir / "flatpak_apps.txt").write_text(res.stdout, encoding="utf-8")
                snapshots.append("06_System_Packages/flatpak_apps.txt")

    if shutil.which("code"):
        res = subprocess.run(["code", "--list-extensions"], capture_output=True, text=True, check=False)
        if res.stdout:
            ide_dir = bundle_root / "04_IDE_And_Tools"
            ide_dir.mkdir(parents=True, exist_ok=True)
            (ide_dir / "vscode_extensions.txt").write_text(res.stdout, encoding="utf-8")
            snapshots.append("04_IDE_And_Tools/vscode_extensions.txt")

    return snapshots


def main() -> None:
    timestamp = datetime.now().strftime("%Y-%m-%d_%H%M")
    bundle_dir = (Path.cwd() / f"{BUNDLE_NAME}_{timestamp}").resolve()
    bundle_dir.mkdir(parents=True, exist_ok=True)
    (bundle_dir / "manifest.json").write_text(
        json.dumps({"schema_version": "3.0.0", "bundle_name": BUNDLE_NAME, "status": "in_progress"}, ensure_ascii=False),
        encoding="utf-8",
    )

    print("=" * 64)
    print(f"Ковчег (Оффлайн): сбор данных в {bundle_dir}")
    print(f"ОС: {platform.system()} {platform.release()} | Хост: {socket.gethostname()}")
    if MAX_FILE_SIZE_BYTES > 0:
        print(f"Лимит на 1 файл: {MAX_FILE_SIZE_BYTES // (1024 * 1024)} МБ")
    print("=" * 64)

    if CLOSE_BROWSERS_PROMPT:
        print("\\nСовет: закройте браузеры (Chrome/Firefox/Edge) и Telegram перед началом,")
        print("чтобы базы истории и сессий скопировались целиком без блокировки.")
        input("Нажмите Enter для старта сборки...")

    enc_password = ""
    if ENCRYPT_ARCHIVE:
        while True:
            p1 = getpass.getpass("Придумайте пароль для шифрования архива (.kovcheg): ")
            p2 = getpass.getpass("Повторите пароль: ")
            if p1 and p1 == p2:
                enc_password = p1
                break
            print("Пароли пустые или не совпадают, попробуйте снова.")

    manifest_entries = []
    total_files = 0
    total_bytes = 0

    for entry in ENTRIES_CONFIG:
        if entry["id"] == "packages_snapshot":
            continue
        src = expand_path(entry["source_path"])
        dst = bundle_dir / entry["bundle_path"]
        print(f"\\n[+] {entry['name']}")
        print(f"    Источник: {src}")

        if not src.exists():
            print("    [Не найдено на этом ПК — пропуск]")
            manifest_entries.append({**entry, "status": "not_found", "files_copied": 0, "bytes_copied": 0})
            continue

        fc, bc, skipped_big, sha_samples = copy_entry(src, dst, entry.get("exclude", []), bundle_dir)
        total_files += fc
        total_bytes += bc
        extra = f", пропущено крупных: {skipped_big}" if skipped_big else ""
        print(f"    Скопировано файлов: {fc} ({bc / (1024 * 1024):.2f} МБ{extra})")

        manifest_entries.append({
            **entry,
            "status": "collected",
            "files_copied": fc,
            "bytes_copied": bc,
            "sha256_sample": sha_samples,
        })

    snapshots = export_system_snapshots(bundle_dir) if INCLUDE_PACKAGES else []

    manifest = {
        "schema_version": "3.0.0",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "hostname": socket.gethostname(),
        "source_os": f"{platform.system()} {platform.release()}",
        "target_os_hint": TARGET_OS_HINT,
        "bundle_name": BUNDLE_NAME,
        "total_files": total_files,
        "total_size_bytes": total_bytes,
        "entries": manifest_entries,
        "system_snapshots": snapshots,
    }

    (bundle_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    restore_path = bundle_dir / "restore_migration.py"
    restore_path.write_text(RESTORE_SCRIPT_BODY, encoding="utf-8")
    if platform.system().lower() != "windows":
        os.chmod(restore_path, 0o755)

    print("\\n" + "=" * 64)
    print(f"Готово! Собрано файлов: {total_files} ({total_bytes / (1024 * 1024):.2f} МБ)")
    print(f"Папка переноса: {bundle_dir}")

    if ARCHIVE_FORMAT in ("zip", "tar.gz") or ENCRYPT_ARCHIVE:
        fmt = "gztar" if (ARCHIVE_FORMAT == "tar.gz" and not ENCRYPT_ARCHIVE) else "zip"
        print(f"Упаковка архива ({fmt})...")
        archive_path = Path(shutil.make_archive(str(bundle_dir), fmt, root_dir=bundle_dir.parent, base_dir=bundle_dir.name))
        print(f"Создан архив: {archive_path}")
        if ENCRYPT_ARCHIVE:
            enc_path = archive_path.with_suffix(".zip.kovcheg")
            print(f"Шифрование (PBKDF2-SHA256 + HMAC) -> {enc_path.name}...")
            encrypt_file_kovcheg(archive_path, enc_path, enc_password)
            archive_path.unlink(missing_ok=True)
            print(f"Готов зашифрованный пакет: {enc_path}")
            print(f"На новом ПК расшифруйте его командой: python3 restore_migration.py --decrypt {enc_path.name}")
            return

    print("На новом ПК откройте собранную папку и выполните: python3 restore_migration.py")


if __name__ == "__main__":
    main()
`;
}

export function generateDesktopGuiApp(
  sourceOS: TargetOS,
  targetOS: TargetOS,
  selectedIds: string[],
  customPaths: CustomPathItem[],
  settings: BundleSettings
): string {
  const manifest = buildManifestPreview(sourceOS, targetOS, selectedIds, customPaths, settings);
  const configJson = JSON.stringify(manifest.entries, null, 2);
  const restoreScript = generateRestoreScript(sourceOS, targetOS, settings);
  const safeRestore = restoreScript.replace(/"""/g, '\\"\\"\\"');

  return `#!/usr/bin/env python3
"""
Ковчег — Полностью оффлайн десктоп-утилита с графическим окном (Windows / macOS / Linux).
Работает автономно без браузера, интернета и сторонних библиотек (встроенный tkinter).
Запуск: python3 kovcheg_gui.py
"""

import fnmatch
import hashlib
import hmac
import html
import json
import os
import platform
import plistlib
import re
import shutil
import socket
import subprocess
import threading
import webbrowser
import zipfile
from datetime import datetime, timezone
from pathlib import Path
import tkinter as tk
from tkinter import filedialog, messagebox, scrolledtext, ttk

DEFAULT_BUNDLE_NAME = ${JSON.stringify(settings.bundleName)}
TARGET_OS_HINT = ${JSON.stringify(targetOS)}
DEFAULT_MAX_MB = ${settings.maxFileSizeMb}
DEFAULT_ENTRIES = json.loads(r'''${configJson}''')
RESTORE_SCRIPT_BODY = """${safeRestore}"""
${PYTHON_CRYPTO_BLOCK}
${PYTHON_APP_INVENTORY_BLOCK}

def expand_src(raw: str) -> Path:
    return Path(os.path.expanduser(os.path.expandvars(raw)))

def expand_dst(raw: str) -> Path:
    sys_name = platform.system().lower()
    expanded = raw
    if sys_name == "windows":
        expanded = os.path.expandvars(expanded)
        if expanded.startswith("~/") or expanded == "~":
            expanded = str(Path.home() / expanded[2:])
    else:
        home = str(Path.home())
        expanded = expanded.replace("%USERPROFILE%", home)
        if sys_name == "darwin":
            expanded = expanded.replace("%APPDATA%", f"{home}/Library/Application Support")
            expanded = expanded.replace("%LOCALAPPDATA%", f"{home}/Library/Application Support")
        else:
            expanded = expanded.replace("%APPDATA%", f"{home}/.config")
            expanded = expanded.replace("%LOCALAPPDATA%", f"{home}/.local/share")
        expanded = os.path.expanduser(expanded.replace("\\\\", "/"))
    return Path(expanded)

def is_excluded(rel_path: str, patterns: list) -> bool:
    parts = Path(rel_path).parts
    name = Path(rel_path).name
    for pat in patterns:
        if fnmatch.fnmatch(name, pat) or fnmatch.fnmatch(rel_path, pat) or any(fnmatch.fnmatch(p, pat) for p in parts):
            return True
    return False

def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def is_kovcheg_bundle_dir(path: Path) -> bool:
    manifest_file = path / "manifest.json"
    if not manifest_file.is_file():
        return False
    try:
        head = manifest_file.read_text(encoding="utf-8", errors="ignore")[:512]
        return '"schema_version"' in head and '"bundle_name"' in head
    except OSError:
        return False


class KovchegDesktopApp(tk.Tk):
    def __init__(self) -> None:
        super().__init__()
        self.title("Ковчег — Оффлайн перенос системы")
        self.geometry("880x680")
        self.minsize(780, 580)

        self.item_vars: dict[str, tk.BooleanVar] = {}
        self.dest_dir_var = tk.StringVar(value=str(Path.home() / "Kovcheg_Backups"))
        self.bundle_name_var = tk.StringVar(value=DEFAULT_BUNDLE_NAME)
        self.max_mb_var = tk.StringVar(value=str(DEFAULT_MAX_MB))
        self.make_zip_var = tk.BooleanVar(value=${settings.archiveFormat !== 'folder' ? 'True' : 'False'})
        self.encrypt_var = tk.BooleanVar(value=${settings.encryptArchive ? 'True' : 'False'})
        self.password_var = tk.StringVar(value="")

        self.restore_source_var = tk.StringVar(value="")
        self.restore_dry_var = tk.BooleanVar(value=True)
        self.restore_pwd_var = tk.StringVar(value="")
        self.diff_source_var = tk.StringVar(value="")

        self._build_ui()

    def _build_ui(self) -> None:
        notebook = ttk.Notebook(self)
        notebook.pack(fill="both", expand=True, padx=12, pady=12)

        collect_tab = ttk.Frame(notebook, padding=12)
        restore_tab = ttk.Frame(notebook, padding=12)
        diff_tab = ttk.Frame(notebook, padding=12)
        notebook.add(collect_tab, text="1. Собрать с этого ПК")
        notebook.add(restore_tab, text="2. Восстановить на новом ПК")
        notebook.add(diff_tab, text="3. Сверить программы")

        # --- TAB 1: COLLECT ---
        top_cfg = ttk.LabelFrame(collect_tab, text="Куда и как сохранять", padding=10)
        top_cfg.pack(fill="x", pady=(0, 10))

        row1 = ttk.Frame(top_cfg)
        row1.pack(fill="x", pady=2)
        ttk.Label(row1, text="Папка назначения:", width=18).pack(side="left")
        ttk.Entry(row1, textvariable=self.dest_dir_var).pack(side="left", fill="x", expand=True, padx=6)
        ttk.Button(row1, text="Выбрать...", command=self._choose_dest_dir).pack(side="left")

        row2 = ttk.Frame(top_cfg)
        row2.pack(fill="x", pady=4)
        ttk.Label(row2, text="Имя папки:", width=18).pack(side="left")
        ttk.Entry(row2, textvariable=self.bundle_name_var, width=22).pack(side="left", padx=(6, 14))
        ttk.Label(row2, text="Лимит файла (МБ, 0=без):").pack(side="left")
        ttk.Entry(row2, textvariable=self.max_mb_var, width=8).pack(side="left", padx=6)

        row3 = ttk.Frame(top_cfg)
        row3.pack(fill="x", pady=4)
        ttk.Checkbutton(row3, text="Упаковать в .zip", variable=self.make_zip_var).pack(side="left", padx=(0, 14))
        ttk.Checkbutton(row3, text="Зашифровать паролем (.kovcheg)", variable=self.encrypt_var).pack(side="left", padx=(0, 8))
        ttk.Entry(row3, textvariable=self.password_var, show="*", width=22).pack(side="left")

        # Items list with canvas scroll
        items_frame = ttk.LabelFrame(collect_tab, text="Что собрать в единую папку", padding=8)
        items_frame.pack(fill="both", expand=True, pady=(0, 10))

        canvas = tk.Canvas(items_frame, highlightthickness=0)
        scrollbar = ttk.Scrollbar(items_frame, orient="vertical", command=canvas.yview)
        list_inner = ttk.Frame(canvas)
        list_inner.bind("<Configure>", lambda e: canvas.configure(scrollregion=canvas.bbox("all")))
        canvas.create_window((0, 0), window=list_inner, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")

        for entry in DEFAULT_ENTRIES:
            if entry["id"] == "packages_snapshot":
                continue
            var = tk.BooleanVar(value=True)
            self.item_vars[entry["id"]] = var
            row = ttk.Frame(list_inner)
            row.pack(fill="x", pady=2)
            ttk.Checkbutton(row, text=f"{entry['name']}  ({entry['source_path']})", variable=var).pack(side="left", anchor="w")

        actions_row = ttk.Frame(collect_tab)
        actions_row.pack(fill="x", pady=(0, 8))
        self.collect_btn = ttk.Button(actions_row, text="Собрать всё в одну папку", command=self._start_collect)
        self.collect_btn.pack(side="left")
        self.progress = ttk.Progressbar(actions_row, mode="determinate")
        self.progress.pack(side="left", fill="x", expand=True, padx=10)

        self.log_box = scrolledtext.ScrolledText(collect_tab, height=8, state="disabled", font=("Courier", 9))
        self.log_box.pack(fill="x")

        # --- TAB 2: RESTORE ---
        res_cfg = ttk.LabelFrame(restore_tab, text="Источник переноса (папка с manifest.json или файл .kovcheg)", padding=10)
        res_cfg.pack(fill="x", pady=(0, 10))

        r1 = ttk.Frame(res_cfg)
        r1.pack(fill="x", pady=3)
        ttk.Entry(r1, textvariable=self.restore_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(r1, text="Выбрать папку...", command=self._choose_restore_dir).pack(side="left", padx=(0, 4))
        ttk.Button(r1, text="Файл .kovcheg...", command=self._choose_restore_file).pack(side="left")

        r2 = ttk.Frame(res_cfg)
        r2.pack(fill="x", pady=4)
        ttk.Checkbutton(r2, text="Только предпросмотр без записи (--dry-run)", variable=self.restore_dry_var).pack(side="left", padx=(0, 14))
        ttk.Label(r2, text="Пароль (если зашифрован):").pack(side="left")
        ttk.Entry(r2, textvariable=self.restore_pwd_var, show="*", width=20).pack(side="left", padx=6)

        ttk.Button(restore_tab, text="Запустить восстановление", command=self._start_restore).pack(anchor="w", pady=(0, 8))
        self.restore_log = scrolledtext.ScrolledText(restore_tab, height=20, state="disabled", font=("Courier", 9))
        self.restore_log.pack(fill="both", expand=True)

        diff_cfg = ttk.LabelFrame(diff_tab, text="Сверка: какие программы были на старом ПК и чего не хватает сейчас", padding=10)
        diff_cfg.pack(fill="x", pady=(0, 10))
        d1 = ttk.Frame(diff_cfg)
        d1.pack(fill="x", pady=3)
        ttk.Entry(d1, textvariable=self.diff_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(d1, text="Выбрать папку переноса...", command=self._choose_diff_dir).pack(side="left", padx=(0, 4))
        ttk.Button(d1, text="Файл installed_apps.json...", command=self._choose_diff_json).pack(side="left")
        d2 = ttk.Frame(diff_tab)
        d2.pack(fill="x", pady=(0, 8))
        ttk.Button(d2, text="Сверить со старым ПК", command=self._run_diff_apps).pack(side="left", padx=(0, 8))
        ttk.Button(d2, text="Открыть чек-лист (HTML)", command=self._open_html_checklist).pack(side="left")
        self.diff_log = scrolledtext.ScrolledText(diff_tab, height=22, state="disabled", font=("Courier", 9))
        self.diff_log.pack(fill="both", expand=True)

    def _log(self, box: scrolledtext.ScrolledText, msg: str) -> None:
        def append() -> None:
            box.configure(state="normal")
            box.insert("end", msg + "\\n")
            box.see("end")
            box.configure(state="disabled")
        self.after(0, append)

    def _choose_dest_dir(self) -> None:
        picked = filedialog.askdirectory(initialdir=self.dest_dir_var.get())
        if picked:
            self.dest_dir_var.set(picked)

    def _choose_restore_dir(self) -> None:
        picked = filedialog.askdirectory()
        if picked:
            self.restore_source_var.set(picked)

    def _choose_restore_file(self) -> None:
        picked = filedialog.askopenfilename(filetypes=[("Kovcheg Encrypted", "*.kovcheg"), ("All", "*.*")])
        if picked:
            self.restore_source_var.set(picked)

    def _start_collect(self) -> None:
        if self.encrypt_var.get() and not self.password_var.get():
            messagebox.showwarning("Пароль", "Укажите пароль для шифрования архива .kovcheg.")
            return
        self.collect_btn.configure(state="disabled")
        threading.Thread(target=self._run_collect_worker, daemon=True).start()

    def _run_collect_worker(self) -> None:
        try:
            max_mb = int(self.max_mb_var.get() or "0")
        except ValueError:
            max_mb = 0
        max_bytes = max_mb * 1024 * 1024

        ts = datetime.now().strftime("%Y-%m-%d_%H%M")
        bname = self.bundle_name_var.get().strip() or "PC_Migration"
        bundle_dir = Path(self.dest_dir_var.get()).expanduser().resolve() / f"{bname}_{ts}"
        bundle_dir.mkdir(parents=True, exist_ok=True)
        bundle_resolved = bundle_dir.resolve()
        (bundle_dir / "manifest.json").write_text(
            json.dumps({"schema_version": "1.1", "bundle_name": bname, "status": "in_progress"}, ensure_ascii=False),
            encoding="utf-8",
        )
        self._log(self.log_box, f"Старт оффлайн-сбора в: {bundle_dir}")

        active_entries = [e for e in DEFAULT_ENTRIES if e["id"] != "packages_snapshot" and self.item_vars.get(e["id"], tk.BooleanVar(value=False)).get()]
        total_steps = max(1, len(active_entries))
        manifest_entries = []
        total_files = 0
        total_bytes = 0

        for idx, entry in enumerate(active_entries, start=1):
            src = expand_src(entry["source_path"])
            dst = bundle_dir / entry["bundle_path"]
            self._log(self.log_box, f"[{idx}/{total_steps}] {entry['name']} ({src})")

            if not src.exists():
                self._log(self.log_box, "   -> Не найдено, пропуск")
                manifest_entries.append({**entry, "status": "not_found", "files_copied": 0, "bytes_copied": 0})
            else:
                src_resolved = src.resolve()
                if src_resolved == bundle_resolved or bundle_resolved in src_resolved.parents:
                    self._log(self.log_box, "   -> Пропуск: папка назначения не может копировать саму себя")
                    manifest_entries.append({**entry, "status": "skipped_self", "files_copied": 0, "bytes_copied": 0})
                    self.after(0, lambda v=(idx / total_steps) * 100: self.progress.configure(value=v))
                    continue

                fc, bc = 0, 0
                sha_samples = {}
                excludes = entry.get("exclude", [])
                if src.is_file():
                    sz = src.stat().st_size
                    if max_bytes == 0 or sz <= max_bytes:
                        dst.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(src, dst)
                        fc, bc = 1, sz
                        if sz < 20 * 1024 * 1024:
                            sha_samples[src.name] = file_sha256(dst)
                else:
                    for root, dirs, files in os.walk(src, followlinks=False):
                        rel_root = Path(root).relative_to(src)
                        rel_str = "" if str(rel_root) == "." else str(rel_root).replace("\\\\", "/")
                        kept_dirs = []
                        for d in dirs:
                            dp = Path(root) / d
                            try:
                                if dp.resolve() == bundle_resolved:
                                    continue
                            except OSError:
                                pass
                            if is_kovcheg_bundle_dir(dp):
                                continue
                            if not is_excluded(f"{rel_str}/{d}".lstrip("/"), excludes):
                                kept_dirs.append(d)
                        dirs[:] = kept_dirs
                        (dst / rel_root).mkdir(parents=True, exist_ok=True)
                        for fname in files:
                            rel_file = f"{rel_str}/{fname}".lstrip("/")
                            if is_excluded(rel_file, excludes):
                                continue
                            sf = Path(root) / fname
                            df = dst / rel_root / fname
                            try:
                                sz = sf.stat().st_size
                                if max_bytes > 0 and sz > max_bytes:
                                    continue
                                shutil.copy2(sf, df)
                                fc += 1
                                bc += sz
                                if len(sha_samples) < 40 and sz < 15 * 1024 * 1024:
                                    sha_samples[rel_file] = file_sha256(df)
                            except OSError:
                                pass
                total_files += fc
                total_bytes += bc
                self._log(self.log_box, f"   -> Скопировано: {fc} файлов ({bc / (1024*1024):.2f} МБ)")
                manifest_entries.append({**entry, "status": "collected", "files_copied": fc, "bytes_copied": bc, "sha256_sample": sha_samples})

            self.after(0, lambda v=(idx / total_steps) * 100: self.progress.configure(value=v))

        # System packages snapshot
        pkg_dir = bundle_dir / "06_System_Packages"
        pkg_dir.mkdir(parents=True, exist_ok=True)
        self._log(self.log_box, "Сохранение списка программ и пакетов (06_System_Packages)...")
        snaps = export_human_apps_report(bundle_dir)
        run_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000) if platform.system().lower() == "windows" else 0
        if shutil.which("winget"):
            subprocess.run(["winget", "export", "-o", str(pkg_dir / "installed_packages.json"), "--accept-source-agreements"], capture_output=True, text=True, encoding="utf-8", errors="ignore", creationflags=run_flags, check=False)
            if (pkg_dir / "installed_packages.json").exists():
                snaps.append("06_System_Packages/installed_packages.json")
        if shutil.which("brew"):
            subprocess.run(["brew", "bundle", "dump", f"--file={pkg_dir / 'Brewfile'}", "--force"], capture_output=True, text=True, check=False)
            if (pkg_dir / "Brewfile").exists():
                snaps.append("06_System_Packages/Brewfile")
        if shutil.which("code"):
            res = subprocess.run(["code", "--list-extensions"], capture_output=True, text=True, encoding="utf-8", errors="ignore", creationflags=run_flags, check=False)
            if res.stdout:
                (bundle_dir / "04_IDE_And_Tools").mkdir(parents=True, exist_ok=True)
                (bundle_dir / "04_IDE_And_Tools" / "vscode_extensions.txt").write_text(res.stdout, encoding="utf-8")
                snaps.append("04_IDE_And_Tools/vscode_extensions.txt")

        manifest = {
            "schema_version": "1.1",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "hostname": socket.gethostname(),
            "source_os": f"{platform.system()} {platform.release()}",
            "target_os_hint": TARGET_OS_HINT,
            "bundle_name": bname,
            "total_files": total_files,
            "total_size_bytes": total_bytes,
            "entries": manifest_entries,
            "system_snapshots": snaps,
        }
        (bundle_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        (bundle_dir / "restore_migration.py").write_text(RESTORE_SCRIPT_BODY, encoding="utf-8")

        if self.make_zip_var.get() or self.encrypt_var.get():
            self._log(self.log_box, "Упаковка в ZIP...")
            zpath = Path(shutil.make_archive(str(bundle_dir), "zip", root_dir=bundle_dir.parent, base_dir=bundle_dir.name))
            if self.encrypt_var.get():
                epath = zpath.with_suffix(".zip.kovcheg")
                encrypt_file_kovcheg(zpath, epath, self.password_var.get())
                zpath.unlink(missing_ok=True)
                self._log(self.log_box, f"Готово! Зашифрованный файл: {epath}")
            else:
                self._log(self.log_box, f"Готово! ZIP-архив: {zpath}")
        else:
            self._log(self.log_box, f"Готово! Собрано {total_files} файлов в {bundle_dir}")

        self.after(0, lambda: self.collect_btn.configure(state="normal"))

    def _start_restore(self) -> None:
        src = self.restore_source_var.get().strip()
        if not src:
            messagebox.showwarning("Источник", "Укажите собранную папку или файл .kovcheg.")
            return
        threading.Thread(target=self._run_restore_worker, args=(Path(src),), daemon=True).start()

    def _run_restore_worker(self, src: Path) -> None:
        try:
            work_dir = src
            if src.is_file() and src.suffix == ".kovcheg":
                pwd = self.restore_pwd_var.get()
                if not pwd:
                    self._log(self.restore_log, "[Ошибка] Введите пароль для расшифровки .kovcheg")
                    return
                tmp_zip = src.with_suffix(".zip")
                self._log(self.restore_log, f"Расшифровка {src.name}...")
                decrypt_file_kovcheg(src, tmp_zip, pwd)
                with zipfile.ZipFile(tmp_zip, "r") as zf:
                    zf.extractall(src.parent)
                tmp_zip.unlink(missing_ok=True)
                candidate = src.parent / src.stem.replace(".zip", "")
                work_dir = candidate if candidate.exists() else src.parent

            mfile = work_dir / "manifest.json"
            if not mfile.exists():
                self._log(self.restore_log, f"[Ошибка] Не найден manifest.json в {work_dir}")
                return

            manifest = json.loads(mfile.read_text(encoding="utf-8"))
            dry = self.restore_dry_var.get()
            self._log(self.restore_log, f"План восстановления ({'DRY-RUN' if dry else 'ЗАПИСЬ'}): {manifest.get('bundle_name')}")

            for entry in manifest.get("entries", []):
                bsrc = work_dir / entry["bundle_path"]
                if not bsrc.exists():
                    continue
                dst = expand_dst(entry.get("target_restore_path") or entry["source_path"])
                self._log(self.restore_log, f"-> {entry['name']} => {dst}")
                if not dry:
                    if bsrc.is_file():
                        dst.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copy2(bsrc, dst)
                    else:
                        for r, _, files in os.walk(bsrc):
                            rel = Path(r).relative_to(bsrc)
                            (dst / rel).mkdir(parents=True, exist_ok=True)
                            for fn in files:
                                shutil.copy2(Path(r) / fn, dst / rel / fn)
                    if entry.get("preserve_permissions") and platform.system().lower() != "windows":
                        try:
                            os.chmod(dst, 0o700 if dst.is_dir() else 0o600)
                        except OSError:
                            pass
            self._log(self.restore_log, "Завершено.")
        except Exception as exc:
            self._log(self.restore_log, f"[Ошибка] {exc}")

    def _choose_diff_dir(self) -> None:
        picked = filedialog.askdirectory(title="Выберите папку переноса (с 06_System_Packages)")
        if picked:
            self.diff_source_var.set(picked)

    def _choose_diff_json(self) -> None:
        picked = filedialog.askopenfilename(filetypes=[("Installed Apps JSON", "*.json"), ("All", "*.*")])
        if picked:
            self.diff_source_var.set(picked)

    def _open_html_checklist(self) -> None:
        raw = self.diff_source_var.get().strip()
        if not raw:
            messagebox.showwarning("Источник", "Сначала выберите папку переноса.")
            return
        p = Path(raw)
        base = p.parent if p.is_file() else p
        for cand in (base / "06_System_Packages" / "МОИ_ПРОГРАММЫ.html", base / "МОИ_ПРОГРАММЫ.html"):
            if cand.exists():
                webbrowser.open(cand.resolve().as_uri())
                return
        messagebox.showinfo("Чек-лист", "Файл МОИ_ПРОГРАММЫ.html не найден в выбранной папке.")

    def _run_diff_apps(self) -> None:
        p = Path(self.diff_source_var.get().strip())
        json_path = p if p.is_file() else (p / "06_System_Packages" / "installed_apps.json")
        if not json_path.exists():
            json_path = p / "installed_apps.json"
        if not self.diff_source_var.get().strip() or not json_path.exists():
            messagebox.showwarning("Список программ", "Не найден installed_apps.json. Укажите папку переноса или сам файл.")
            return
        data = json.loads(json_path.read_text(encoding="utf-8"))
        old_apps = data.get("apps", [])
        missing, installed = compare_installed_apps(old_apps)
        self.diff_log.configure(state="normal")
        self.diff_log.delete("1.0", "end")
        self.diff_log.insert("end", f"Старый ПК: {data.get('hostname')} ({data.get('source_os')})\\nВсего было: {len(old_apps)} | Уже установлено: {len(installed)} | Осталось поставить: {len(missing)}\\n" + "=" * 68 + "\\n\\n[-] ЕЩЁ НЕ УСТАНОВЛЕНО ({len(missing)}):\\n")
        for idx, app in enumerate(missing, start=1):
            self.diff_log.insert("end", f"  {idx:>3}. {app['name']}\\n")
        self.diff_log.insert("end", f"\\n[+] УЖЕ УСТАНОВЛЕНО ({len(installed)}):\\n")
        for idx, app in enumerate(installed, start=1):
            self.diff_log.insert("end", f"  {idx:>3}. {app['name']}\\n")
        self.diff_log.configure(state="disabled")


if __name__ == "__main__":
    app = KovchegDesktopApp()
    app.mainloop()
`;
}

export function generatePowerShellCollector(
  sourceOS: TargetOS,
  targetOS: TargetOS,
  selectedIds: string[],
  customPaths: CustomPathItem[],
  settings: BundleSettings
): string {
  const manifest = buildManifestPreview(sourceOS, targetOS, selectedIds, customPaths, settings);
  const winEntries = manifest.entries.filter((e) => e.id !== 'packages_snapshot');
  const maxBytes = settings.maxFileSizeMb > 0 ? settings.maxFileSizeMb * 1048576 : 0;

  const copyBlocks = winEntries
    .map((entry) => {
      const winPath = entry.source_path.replace(/%([A-Za-z0-9_]+)%/g, '$env:$1');
      const excludeList = entry.exclude.map((ex) => `"${ex}"`).join(', ');
      return `
# ${entry.name}
Copy-MigrationItem -Name "${entry.name}" -Source "${winPath}" -DestRel "${entry.bundle_path}" -Excludes @(${excludeList}) -Id "${entry.id}" -TargetRestore "${entry.target_restore_path}"`;
    })
    .join('\n');

  return `#Requires -Version 5.1
<#
  Ковчег — Нативный оффлайн-сборщик для Windows 10/11 (PowerShell)
  Запуск: powershell -ExecutionPolicy Bypass -File .\\collect_windows.ps1
#>

$ErrorActionPreference = "Continue"
$Timestamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$BundleName = "${settings.bundleName}_$Timestamp"
$BundleRoot = Join-Path (Get-Location) $BundleName
$MaxFileSizeBytes = ${maxBytes}
New-Item -ItemType Directory -Path $BundleRoot -Force | Out-Null

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "Ковчег (Оффлайн): сбор важных данных в $BundleRoot" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan

${
  settings.closeBrowsersPrompt
    ? `Write-Host "Совет: закройте Chrome, Firefox, Edge и Telegram перед продолжением." -ForegroundColor Yellow
Read-Host "Нажмите Enter, чтобы начать сбор"`
    : ''
}

$ManifestEntries = @()
$TotalFiles = 0
$TotalBytes = 0

function Copy-MigrationItem {
    param(
        [string]$Id,
        [string]$Name,
        [string]$Source,
        [string]$DestRel,
        [string[]]$Excludes,
        [string]$TargetRestore
    )

    Write-Host "\`n[+] $Name" -ForegroundColor Green
    Write-Host "    Источник: $Source"

    if (-not (Test-Path -LiteralPath $Source)) {
        Write-Host "    [Не найдено — пропуск]" -ForegroundColor DarkGray
        $script:ManifestEntries += [PSCustomObject]@{
            id = $Id; name = $Name; source_path = $Source; bundle_path = $DestRel;
            target_restore_path = $TargetRestore; status = "not_found"; files_copied = 0; bytes_copied = 0
        }
        return
    }

    $DestPath = Join-Path $BundleRoot $DestRel
    $Item = Get-Item -LiteralPath $Source -Force

    if (-not $Item.PSIsContainer) {
        if ($MaxFileSizeBytes -gt 0 -and $Item.Length -gt $MaxFileSizeBytes) {
            Write-Host "    [Пропуск по лимиту размера]" -ForegroundColor DarkGray
            return
        }
        $ParentDir = Split-Path -Parent $DestPath
        New-Item -ItemType Directory -Path $ParentDir -Force | Out-Null
        Copy-Item -LiteralPath $Source -Destination $DestPath -Force
        $script:TotalFiles += 1
        $script:TotalBytes += $Item.Length
        $script:ManifestEntries += [PSCustomObject]@{
            id = $Id; name = $Name; source_path = $Source; bundle_path = $DestRel;
            target_restore_path = $TargetRestore; status = "collected"; files_copied = 1; bytes_copied = $Item.Length
        }
        return
    }

    New-Item -ItemType Directory -Path $DestPath -Force | Out-Null
    $BundleDirName = Split-Path -Leaf $BundleRoot
    $RobocopyArgs = @($Source, $DestPath, "/E", "/COPY:DAT", "/R:1", "/W:1", "/NFL", "/NDL", "/NJH", "/NJS")
    if ($MaxFileSizeBytes -gt 0) {
        $RobocopyArgs += "/MAX:$MaxFileSizeBytes"
    }
    $RobocopyArgs += "/XD"
    $RobocopyArgs += $BundleDirName
    if ($Excludes.Count -gt 0) {
        $RobocopyArgs += $Excludes
    }
    & robocopy @RobocopyArgs | Out-Null

    $Stats = Get-ChildItem -LiteralPath $DestPath -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum
    $Count = if ($Stats.Count) { $Stats.Count } else { 0 }
    $Bytes = if ($Stats.Sum) { $Stats.Sum } else { 0 }
    $script:TotalFiles += $Count
    $script:TotalBytes += $Bytes
    Write-Host ("    Скопировано файлов: {0} ({1:N2} МБ)" -f $Count, ($Bytes / 1MB))

    $script:ManifestEntries += [PSCustomObject]@{
        id = $Id; name = $Name; source_path = $Source; bundle_path = $DestRel;
        target_restore_path = $TargetRestore; status = "collected"; files_copied = $Count; bytes_copied = $Bytes
    }
}
${copyBlocks}

${
  settings.includeSystemPackages
    ? `
$PkgDir = Join-Path $BundleRoot "06_System_Packages"
New-Item -ItemType Directory -Path $PkgDir -Force | Out-Null
Write-Host "\`n[+] Составляю читаемый список установленных программ..." -ForegroundColor Green
$RegPaths = @(
    "HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*",
    "HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*",
    "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*"
)
$AppsList = Get-ItemProperty $RegPaths -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -and -not $_.SystemComponent -and -not $_.ParentKeyName } |
    Select-Object DisplayName, DisplayVersion, Publisher -Unique |
    Sort-Object DisplayName
$AppsList | ForEach-Object { "$($_.DisplayName) $($_.DisplayVersion) — $($_.Publisher)" } |
    Out-File -FilePath (Join-Path $PkgDir "МОИ_ПРОГРАММЫ.txt") -Encoding utf8
if (Get-Command winget -ErrorAction SilentlyContinue) {
    Write-Host "\`n[+] Экспорт списка программ (winget)..." -ForegroundColor Green
    winget export -o (Join-Path $PkgDir "installed_packages.json") --accept-source-agreements
}
if (Get-Command code -ErrorAction SilentlyContinue) {
    $IdeDir = Join-Path $BundleRoot "04_IDE_And_Tools"
    New-Item -ItemType Directory -Path $IdeDir -Force | Out-Null
    code --list-extensions | Out-File -FilePath (Join-Path $IdeDir "vscode_extensions.txt") -Encoding utf8
}`
    : ''
}

$ManifestObj = [PSCustomObject]@{
    schema_version = "1.1"
    created_at = (Get-Date).ToUniversalTime().ToString("o")
    hostname = $env:COMPUTERNAME
    source_os = "Windows $([System.Environment]::OSVersion.Version)"
    target_os_hint = "${targetOS}"
    bundle_name = "${settings.bundleName}"
    total_files = $TotalFiles
    total_size_bytes = $TotalBytes
    entries = $ManifestEntries
}

$ManifestObj | ConvertTo-Json -Depth 6 | Out-File -FilePath (Join-Path $BundleRoot "manifest.json") -Encoding utf8

${
  settings.archiveFormat === 'zip'
    ? `
$ZipPath = "$BundleRoot.zip"
Write-Host "\`nУпаковка в ZIP: $ZipPath..." -ForegroundColor Cyan
Compress-Archive -Path $BundleRoot -DestinationPath $ZipPath -Force
Write-Host "Готово: $ZipPath" -ForegroundColor Green`
    : `Write-Host "\`nГотово! Все данные собраны в папку: $BundleRoot" -ForegroundColor Green`
}
`;
}

export function generateBashCollector(
  sourceOS: TargetOS,
  targetOS: TargetOS,
  selectedIds: string[],
  customPaths: CustomPathItem[],
  settings: BundleSettings
): string {
  const manifest = buildManifestPreview(sourceOS, targetOS, selectedIds, customPaths, settings);
  const unixEntries = manifest.entries.filter((e) => e.id !== 'packages_snapshot');
  const maxMb = settings.maxFileSizeMb;

  const copySteps = unixEntries
    .map((entry) => {
      const safePath = entry.source_path.startsWith('~/')
        ? `"$HOME/${entry.source_path.slice(2)}"`
        : `"${entry.source_path}"`;
      const excludes = entry.exclude.map((ex) => `--exclude='${ex}'`).join(' ');
      return `
# ${entry.name}
collect_item "${entry.id}" "${entry.name}" ${safePath} "${entry.bundle_path}" "${entry.target_restore_path}" "${entry.preserve_permissions ? 'true' : 'false'}" ${excludes}`;
    })
    .join('\n');

  return `#!/usr/bin/env bash
# Ковчег — Нативный оффлайн-сборщик для Linux и macOS (сохраняет права chmod, симлинки и метаданные)
# Запуск: chmod +x collect_unix.sh && ./collect_unix.sh

set -u
TIMESTAMP="$(date +%Y-%m-%d_%H%M)"
BUNDLE_NAME="${settings.bundleName}_\${TIMESTAMP}"
BUNDLE_ROOT="$(pwd)/\${BUNDLE_NAME}"
MAX_SIZE_MB=${maxMb}
mkdir -p "$BUNDLE_ROOT"

echo "================================================================"
echo "Ковчег (Оффлайн): сбор важных данных в $BUNDLE_ROOT"
echo "ОС: $(uname -s) $(uname -r) | Хост: $(hostname)"
echo "================================================================"

${
  settings.closeBrowsersPrompt
    ? `echo "Совет: закройте браузеры и Telegram перед копированием профилей."
read -r -p "Нажмите Enter для продолжения..."`
    : ''
}

ENTRIES_JSON=""

collect_item() {
  local id="$1"
  local name="$2"
  local src="$3"
  local dest_rel="$4"
  local target_restore="$5"
  local preserve_perm="$6"
  shift 6

  echo ""
  echo "[+] $name"
  echo "    Источник: $src"

  if [ ! -e "$src" ]; then
    echo "    [Не найдено — пропуск]"
    return
  fi

  local dest="$BUNDLE_ROOT/$dest_rel"
  if [ -f "$src" ]; then
    mkdir -p "$(dirname "$dest")"
    cp -p "$src" "$dest"
  else
    mkdir -p "$dest"
    if command -v rsync >/dev/null 2>&1; then
      if [ "$MAX_SIZE_MB" -gt 0 ]; then
        rsync -a --max-size="\${MAX_SIZE_MB}m" --info=stats1 --exclude="$BUNDLE_NAME" "$@" "$src/" "$dest/"
      else
        rsync -a --info=stats1 --exclude="$BUNDLE_NAME" "$@" "$src/" "$dest/"
      fi
    else
      cp -a "$src/." "$dest/"
    fi
  fi

  local count
  count="$(find "$dest" -type f 2>/dev/null | wc -l | tr -d ' ')"
  local size_bytes
  size_bytes="$(du -sk "$dest" 2>/dev/null | awk '{print $1 * 1024}')"
  echo "    Скопировано файлов: $count"

  local entry_obj
  entry_obj="{\\"id\\":\\"$id\\",\\"name\\":\\"$name\\",\\"source_path\\":\\"$src\\",\\"bundle_path\\":\\"$dest_rel\\",\\"target_restore_path\\":\\"$target_restore\\",\\"preserve_permissions\\":$preserve_perm,\\"status\\":\\"collected\\",\\"files_copied\\":$count,\\"bytes_copied\\":\${size_bytes:-0}}"
  if [ -z "$ENTRIES_JSON" ]; then
    ENTRIES_JSON="$entry_obj"
  else
    ENTRIES_JSON="$ENTRIES_JSON,$entry_obj"
  fi
}

${copySteps}

${
  settings.includeSystemPackages
    ? `
mkdir -p "$BUNDLE_ROOT/06_System_Packages"
if [ "$(uname -s)" = "Darwin" ]; then
  ls -1 /Applications ~/Applications 2>/dev/null | grep '\\.app$' | sed 's/\\.app$//' | sort -u > "$BUNDLE_ROOT/06_System_Packages/МОИ_ПРОГРАММЫ.txt" || true
else
  grep -h '^Name=' /usr/share/applications/*.desktop "$HOME/.local/share/applications/"*.desktop 2>/dev/null | cut -d= -f2- | sort -u > "$BUNDLE_ROOT/06_System_Packages/МОИ_ПРОГРАММЫ.txt" || true
fi
if command -v brew >/dev/null 2>&1; then
  brew bundle dump --file="$BUNDLE_ROOT/06_System_Packages/Brewfile" --force || true
fi
if command -v dpkg >/dev/null 2>&1; then
  dpkg --get-selections > "$BUNDLE_ROOT/06_System_Packages/apt_packages.txt" || true
fi
if command -v pacman >/dev/null 2>&1; then
  pacman -Qqe > "$BUNDLE_ROOT/06_System_Packages/pacman_packages.txt" || true
fi
if command -v flatpak >/dev/null 2>&1; then
  flatpak list --app --columns=application > "$BUNDLE_ROOT/06_System_Packages/flatpak_apps.txt" || true
fi
if command -v code >/dev/null 2>&1; then
  mkdir -p "$BUNDLE_ROOT/04_IDE_And_Tools"
  code --list-extensions > "$BUNDLE_ROOT/04_IDE_And_Tools/vscode_extensions.txt" || true
fi`
    : ''
}

cat > "$BUNDLE_ROOT/manifest.json" <<EOF
{
  "schema_version": "3.0.0",
  "created_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "hostname": "$(hostname)",
  "source_os": "$(uname -s) $(uname -r)",
  "target_os_hint": "${targetOS}",
  "bundle_name": "${settings.bundleName}",
  "entries": [$ENTRIES_JSON]
}
EOF

${
  settings.archiveFormat === 'tar.gz' || settings.archiveFormat === 'zip'
    ? settings.archiveFormat === 'tar.gz'
      ? `
tar -czf "\${BUNDLE_ROOT}.tar.gz" -C "$(dirname "$BUNDLE_ROOT")" "$(basename "$BUNDLE_ROOT")"
echo "Архив создан: \${BUNDLE_ROOT}.tar.gz"
${
  settings.encryptArchive
    ? `
if command -v openssl >/dev/null 2>&1; then
  echo "Шифрование архива (AES-256-CBC)..."
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "\${BUNDLE_ROOT}.tar.gz" -out "\${BUNDLE_ROOT}.tar.gz.enc"
  echo "Зашифрованный файл: \${BUNDLE_ROOT}.tar.gz.enc"
fi`
    : ''
}`
      : `
if command -v zip >/dev/null 2>&1; then
  (cd "$(dirname "$BUNDLE_ROOT")" && zip -r "\${BUNDLE_NAME}.zip" "$BUNDLE_NAME" >/dev/null)
  echo "ZIP архив создан: \${BUNDLE_ROOT}.zip"
fi`
    : ''
}

echo ""
echo "Готово! Все данные собраны в: $BUNDLE_ROOT"
`;
}

export function generateWindowsLauncherBat(): string {
  return `@echo off
chcp 65001 >nul
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel%==0 (
  python kovcheg_gui.py
  exit /b
)
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 kovcheg_gui.py
  exit /b
)
echo Python не найден — запуск встроенного PowerShell-сборщика...
powershell -ExecutionPolicy Bypass -File "%~dp0collect_windows.ps1"
pause
`;
}

export function generateUnixLauncherSh(): string {
  return `#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null 2>&1; then
  python3 kovcheg_gui.py || ./collect_unix.sh
else
  chmod +x collect_unix.sh
  ./collect_unix.sh
fi
`;
}

export function generateReadmeText(
  sourceOS: TargetOS,
  targetOS: TargetOS,
  selectedIds: string[],
  customPaths: CustomPathItem[],
  settings: BundleSettings
): string {
  const items = resolveSelectedItems(selectedIds, sourceOS);
  return `КОВЧЕГ 3.0 — ОФФЛАЙН ПЕРЕЕЗД WINDOWS → LINUX И АРХИВ СТАРЫХ СИСТЕМ
==================================================================
Утилита работает 100% оффлайн на вашем компьютере. Никаких серверов,
облаков и сетевых запросов.

Исходная ОС: ${sourceOS}
Целевая ОС:  ${targetOS}
Папка сбора: ${settings.bundleName}_<дата>
Лимит файла: ${settings.maxFileSizeMb > 0 ? `${settings.maxFileSizeMb} МБ` : 'Без ограничений'}
Шифрование:  ${settings.encryptArchive ? 'Да (.kovcheg PBKDF2-SHA256 + HMAC)' : 'Нет'}
Закладки и история HTML: ${settings.exportReadableBrowsers ? 'Да (ВСЕ_ЗАКЛАДКИ.html + ИСТОРИЯ_И_САЙТЫ.html)' : 'Нет'}
Скрытые данные ОС:       ${settings.exportHiddenSystemSecrets ? 'Да (Wi-Fi, ENV, Sticky Notes, /etc)' : 'Нет'}
Портал «Капсула времени»: ${settings.buildTimeCapsuleHtml ? 'Да (ОТКРЫТЬ_АРХИВ.html)' : 'Нет'}
Радар проектов (Cursor/VS Code/Codex): ${settings.autoScanProjects ? 'Включён' : 'Выключен'}

СОСТАВ НАБОРА:
1. Запустить_Ковчег_Windows.bat         — запуск двойным кликом на Windows.
2. Запустить_Ковчег_Mac_Linux.command   — запуск на macOS и Linux.
3. kovcheg_gui.py                       — десктоп-программа с окном и кнопками.
4. collect_migration.py                 — консольный сборщик на Python 3.
5. collect_windows.ps1 / collect_unix.sh — нативные скрипты (работают даже без Python).
6. restore_migration.py                 — автономный скрипт восстановления (кладётся в папку).
7. migration_config.json                — сохранённый план переноса 3.0.

ВАЖНО ПРИ ПЕРЕЕЗДЕ WINDOWS → LINUX:
- Закладки и история браузеров извлекаются в универсальный HTML (импортируется в любой браузер Linux).
- Пароли в Chrome/Edge/Brave/Яндекс на Windows привязаны к ключу Windows DPAPI:
  перед сносом Windows откройте chrome://password-manager/settings и нажмите «Экспорт паролей» в CSV.
- Пароли Firefox (key4.db + logins.json) переносятся на Linux автоматически.

ВЫБРАННЫЕ КАТЕГОРИИ (${items.length + customPaths.length}):
${items.map((i) => `- ${i.name} (${i.paths[sourceOS]} -> ${i.targetSubdir})`).join('\n')}
${customPaths.map((c) => `- [Свой путь] ${c.name} (${c.sourcePath} -> ${c.targetSubdir})`).join('\n')}
`;
}
