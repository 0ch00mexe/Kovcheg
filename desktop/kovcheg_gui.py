#!/usr/bin/env python3
"""
Ковчег — Универсальная оффлайн десктоп-утилита для сбора важных файлов, профилей браузеров,
ключей и настроек приложений в одну переносимую папку (Windows / macOS / Linux).

Автоматически определяет текущую ОС и подставляет реальные пути.
Работает 100% оффлайн без интернета и сторонних библиотек.
Запуск: python3 desktop/kovcheg_gui.py
"""

from __future__ import annotations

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
import sys
import threading
import webbrowser
import zipfile
from datetime import datetime, timezone
from pathlib import Path

try:
    import tkinter as tk
    from tkinter import filedialog, messagebox, scrolledtext, ttk
except ImportError:
    tk = None
    filedialog = None
    messagebox = None
    scrolledtext = None
    ttk = None

MAGIC_HEADER = b"KOVCHEG1"
HEAVY_EXCLUDES = [
    "node_modules",
    ".git/objects",
    "__pycache__",
    ".venv",
    "venv",
    "Cache",
    "Code Cache",
    "GPUCache",
    "ShaderCache",
    ".DS_Store",
    "Thumbs.db",
]

CATALOG = [
    {
        "id": "documents",
        "name": "Документы (Documents)",
        "bundle_path": "01_Personal/Documents",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Documents", "darwin": "~/Documents", "linux": "~/Documents"},
        "exclude": [],
    },
    {
        "id": "desktop",
        "name": "Рабочий стол (Desktop)",
        "bundle_path": "01_Personal/Desktop",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Desktop", "darwin": "~/Desktop", "linux": "~/Desktop"},
        "exclude": ["*.lnk"],
    },
    {
        "id": "downloads",
        "name": "Загрузки (Downloads)",
        "bundle_path": "01_Personal/Downloads",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Downloads", "darwin": "~/Downloads", "linux": "~/Downloads"},
        "exclude": ["*.crdownload", "*.part", "*.tmp"],
    },
    {
        "id": "pictures",
        "name": "Изображения и скриншоты",
        "bundle_path": "01_Personal/Pictures",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Pictures", "darwin": "~/Pictures", "linux": "~/Pictures"},
        "exclude": [],
    },
    {
        "id": "chrome",
        "name": "Google Chrome (закладки, история, профиль)",
        "bundle_path": "02_Browsers/Google_Chrome",
        "default": True,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Google\\Chrome\\User Data",
            "darwin": "~/Library/Application Support/Google/Chrome",
            "linux": "~/.config/google-chrome",
        },
        "exclude": ["Service Worker/CacheStorage", "Crashpad"],
    },
    {
        "id": "firefox",
        "name": "Mozilla Firefox (профиль + пароли key4.db)",
        "bundle_path": "02_Browsers/Firefox",
        "default": True,
        "paths": {
            "windows": "%APPDATA%\\Mozilla\\Firefox",
            "darwin": "~/Library/Application Support/Firefox",
            "linux": "~/.mozilla/firefox",
        },
        "exclude": ["cache2", "startupCache", "thumbnails", "minidumps"],
    },
    {
        "id": "brave",
        "name": "Brave Browser",
        "bundle_path": "02_Browsers/Brave",
        "default": False,
        "paths": {
            "windows": "%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\User Data",
            "darwin": "~/Library/Application Support/BraveSoftware/Brave-Browser",
            "linux": "~/.config/BraveSoftware/Brave-Browser",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "edge",
        "name": "Microsoft Edge",
        "bundle_path": "02_Browsers/Microsoft_Edge",
        "default": False,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Microsoft\\Edge\\User Data",
            "darwin": "~/Library/Application Support/Microsoft Edge",
            "linux": "~/.config/microsoft-edge",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "yandex",
        "name": "Яндекс Браузер",
        "bundle_path": "02_Browsers/YandexBrowser",
        "default": False,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Yandex\\YandexBrowser\\User Data",
            "darwin": "~/Library/Application Support/Yandex/YandexBrowser",
            "linux": "~/.config/yandex-browser",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "safari",
        "name": "Safari (macOS)",
        "bundle_path": "02_Browsers/Safari",
        "default": False,
        "paths": {"darwin": "~/Library/Safari"},
        "exclude": ["Favicon Cache", "Touch Icons Cache"],
    },
    {
        "id": "ssh",
        "name": "SSH-ключи и config (~/.ssh)",
        "bundle_path": "03_Keys_And_Shell/ssh",
        "default": True,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.ssh", "darwin": "~/.ssh", "linux": "~/.ssh"},
        "exclude": [],
    },
    {
        "id": "gnupg",
        "name": "GPG-ключи (~/.gnupg)",
        "bundle_path": "03_Keys_And_Shell/gnupg",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%APPDATA%\\gnupg", "darwin": "~/.gnupg", "linux": "~/.gnupg"},
        "exclude": ["S.gpg-agent*", "*.lock"],
    },
    {
        "id": "gitconfig",
        "name": "Git конфигурация (.gitconfig)",
        "bundle_path": "03_Keys_And_Shell/git",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\.gitconfig", "darwin": "~/.gitconfig", "linux": "~/.gitconfig"},
        "exclude": [],
    },
    {
        "id": "shell_rc",
        "name": "Профили терминала (.zshrc / .bashrc / WinTerminal)",
        "bundle_path": "03_Keys_And_Shell/terminal",
        "default": True,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Packages\\Microsoft.WindowsTerminal_8wekyb3d8bbwe\\LocalState\\settings.json",
            "darwin": "~/.zshrc",
            "linux": "~/.bashrc",
        },
        "exclude": [],
    },
    {
        "id": "vpn_configs",
        "name": "VPN-профили (OpenVPN)",
        "bundle_path": "03_Keys_And_Shell/vpn",
        "default": False,
        "preserve_permissions": True,
        "paths": {
            "windows": "%USERPROFILE%\\OpenVPN\\config",
            "darwin": "~/Library/Application Support/OpenVPN Connect",
            "linux": "~/.config/openvpn",
        },
        "exclude": [],
    },
    {
        "id": "hosts_file",
        "name": "Системный файл hosts",
        "bundle_path": "03_Keys_And_Shell/hosts",
        "default": False,
        "paths": {
            "windows": "C:\\Windows\\System32\\drivers\\etc\\hosts",
            "darwin": "/etc/hosts",
            "linux": "/etc/hosts",
        },
        "exclude": [],
    },
    {
        "id": "vscode",
        "name": "Visual Studio Code (настройки + расширения)",
        "bundle_path": "04_IDE_And_Tools/VSCode",
        "default": True,
        "paths": {
            "windows": "%APPDATA%\\Code\\User",
            "darwin": "~/Library/Application Support/Code/User",
            "linux": "~/.config/Code/User",
        },
        "exclude": ["workspaceStorage", "History"],
    },
    {
        "id": "cursor",
        "name": "Cursor IDE",
        "bundle_path": "04_IDE_And_Tools/Cursor",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\Cursor\\User",
            "darwin": "~/Library/Application Support/Cursor/User",
            "linux": "~/.config/Cursor/User",
        },
        "exclude": ["workspaceStorage", "History"],
    },
    {
        "id": "jetbrains",
        "name": "JetBrains IDEs (IntelliJ, PyCharm, WebStorm)",
        "bundle_path": "04_IDE_And_Tools/JetBrains",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\JetBrains",
            "darwin": "~/Library/Application Support/JetBrains",
            "linux": "~/.config/JetBrains",
        },
        "exclude": ["caches", "log"],
    },
    {
        "id": "obsidian",
        "name": "Obsidian (настройки)",
        "bundle_path": "04_IDE_And_Tools/Obsidian",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\obsidian",
            "darwin": "~/Library/Application Support/obsidian",
            "linux": "~/.config/obsidian",
        },
        "exclude": [],
    },
    {
        "id": "postman",
        "name": "Postman (коллекции)",
        "bundle_path": "04_IDE_And_Tools/Postman",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\Postman",
            "darwin": "~/Library/Application Support/Postman",
            "linux": "~/.config/Postman",
        },
        "exclude": ["logs"],
    },
    {
        "id": "telegram",
        "name": "Telegram Desktop (tdata — активная сессия)",
        "bundle_path": "05_Apps/Telegram",
        "default": True,
        "paths": {
            "windows": "%APPDATA%\\Telegram Desktop\\tdata",
            "darwin": "~/Library/Application Support/Telegram Desktop/tdata",
            "linux": "~/.local/share/TelegramDesktop/tdata",
        },
        "exclude": ["user_data", "user_data#*", "dumps", "temp"],
    },
    {
        "id": "discord",
        "name": "Discord (настройки и бинды)",
        "bundle_path": "05_Apps/Discord",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\discord",
            "darwin": "~/Library/Application Support/discord",
            "linux": "~/.config/discord",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "thunderbird",
        "name": "Mozilla Thunderbird (почта)",
        "bundle_path": "05_Apps/Thunderbird",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\Thunderbird",
            "darwin": "~/Library/Thunderbird",
            "linux": "~/.thunderbird",
        },
        "exclude": ["cache2", "startupCache"],
    },
    {
        "id": "obs",
        "name": "OBS Studio (сцены и профили)",
        "bundle_path": "05_Apps/OBS_Studio",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\obs-studio",
            "darwin": "~/Library/Application Support/obs-studio",
            "linux": "~/.config/obs-studio",
        },
        "exclude": ["logs", "crashes"],
    },
    {
        "id": "dbeaver",
        "name": "DBeaver (подключения к БД)",
        "bundle_path": "05_Apps/DBeaver",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\DBeaverData\\workspace6",
            "darwin": "~/Library/DBeaverData/workspace6",
            "linux": "~/.local/share/DBeaverData/workspace6",
        },
        "exclude": [],
    },
    {
        "id": "steam_userdata",
        "name": "Steam (сохранения игр userdata)",
        "bundle_path": "05_Apps/Steam_userdata",
        "default": False,
        "paths": {
            "windows": "C:\\Program Files (x86)\\Steam\\userdata",
            "darwin": "~/Library/Application Support/Steam/userdata",
            "linux": "~/.local/share/Steam/userdata",
        },
        "exclude": [],
    },
    {
        "id": "fonts",
        "name": "Пользовательские шрифты",
        "bundle_path": "05_Apps/Fonts",
        "default": True,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Microsoft\\Windows\\Fonts",
            "darwin": "~/Library/Fonts",
            "linux": "~/.local/share/fonts",
        },
        "exclude": [],
    },
    {
        "id": "aws_cli",
        "name": "AWS CLI (~/.aws)",
        "bundle_path": "03_Keys_And_Shell/aws",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.aws", "darwin": "~/.aws", "linux": "~/.aws"},
        "exclude": ["cli/cache"],
    },
    {
        "id": "wsl_config",
        "name": "WSL2 конфигурация (.wslconfig)",
        "bundle_path": "03_Keys_And_Shell/wsl",
        "default": False,
        "paths": {"windows": "%USERPROFILE%\\.wslconfig"},
        "exclude": [],
    },
    {
        "id": "cloud_cli",
        "name": "Kubernetes конфиги (~/.kube)",
        "bundle_path": "03_Keys_And_Shell/cloud_cli",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.kube", "darwin": "~/.kube", "linux": "~/.kube"},
        "exclude": ["cache", "http-cache"],
    },
    {
        "id": "docker_config",
        "name": "Docker CLI (~/.docker/config.json)",
        "bundle_path": "03_Keys_And_Shell/docker",
        "default": False,
        "paths": {
            "windows": "%USERPROFILE%\\.docker\\config.json",
            "darwin": "~/.docker/config.json",
            "linux": "~/.docker/config.json",
        },
        "exclude": [],
    },
    {
        "id": "npm_pip_rc",
        "name": "Конфиги реестров (.npmrc)",
        "bundle_path": "03_Keys_And_Shell/pkg_auth",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.npmrc", "darwin": "~/.npmrc", "linux": "~/.npmrc"},
        "exclude": [],
    },
    {
        "id": "nvim",
        "name": "Neovim / Vim конфигурация",
        "bundle_path": "04_IDE_And_Tools/nvim",
        "default": False,
        "paths": {
            "windows": "%LOCALAPPDATA%\\nvim",
            "darwin": "~/.config/nvim",
            "linux": "~/.config/nvim",
        },
        "exclude": [],
    },
]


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
    ciphertext = _xor_keystream(enc_key, nonce, src_path.read_bytes())
    mac = hmac.new(mac_key, MAGIC_HEADER + salt + nonce + ciphertext, hashlib.sha256).digest()
    dst_path.write_bytes(MAGIC_HEADER + salt + nonce + mac + ciphertext)


def decrypt_file_kovcheg(enc_path: Path, dst_path: Path, password: str) -> None:
    blob = enc_path.read_bytes()
    if len(blob) < 72 or blob[:8] != MAGIC_HEADER:
        raise ValueError("Файл не является корректным шифроархивом Ковчег (.kovcheg)")
    salt, nonce, expected_mac, ciphertext = blob[8:24], blob[24:40], blob[40:72], blob[72:]
    enc_key, mac_key = _derive_keys(password, salt)
    actual_mac = hmac.new(mac_key, MAGIC_HEADER + salt + nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(expected_mac, actual_mac):
        raise ValueError("Неверный пароль или повреждённый архив")
    dst_path.write_bytes(_xor_keystream(enc_key, nonce, ciphertext))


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
        expanded = os.path.expanduser(expanded.replace("\\", "/"))
    return Path(expanded)


def is_excluded(rel_path: str, patterns: list[str]) -> bool:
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


def _normalize_app_name(name: str) -> str:
    cleaned = name.lower().strip()
    cleaned = re.sub(r"\((?:x64|x86|64-bit|32-bit|arm64|user|machine)\)", "", cleaned)
    cleaned = re.sub(r"\b\d+(?:\.\d+)+\b", "", cleaned)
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
            apps_by_key[key] = {
                "name": clean_name,
                "version": (version or "").strip(),
                "publisher": (publisher or "").strip(),
                "source": source,
            }

    if sys_name == "windows":
        try:
            import winreg  # type: ignore

            roots = [
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
                (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
                (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
            ]
            skip_re = re.compile(r"^(KB\d+|Update for |Security Update|Hotfix for )", re.IGNORECASE)
            for hive, subkey in roots:
                try:
                    with winreg.OpenKey(hive, subkey) as key:
                        for i in range(winreg.QueryInfoKey(key)[0]):
                            try:
                                sname = winreg.EnumKey(key, i)
                                with winreg.OpenKey(key, sname) as item:
                                    def _val(field: str) -> str:
                                        try:
                                            v, _ = winreg.QueryValueEx(item, field)
                                            return str(v) if v is not None else ""
                                        except OSError:
                                            return ""

                                    if _val("SystemComponent") == "1" or _val("ParentKeyName"):
                                        continue
                                    dname = _val("DisplayName")
                                    if not dname or skip_re.match(dname):
                                        continue
                                    add_app(dname, _val("DisplayVersion"), _val("Publisher"), "Windows Registry")
                            except OSError:
                                continue
                except OSError:
                    continue
        except ImportError:
            pass

    elif sys_name == "darwin":
        app_roots = [Path("/Applications"), Path.home() / "Applications"]
        for root in app_roots:
            if not root.exists():
                continue
            candidates = list(root.glob("*.app")) + list(root.glob("Utilities/*.app"))
            for app_dir in candidates:
                app_name = app_dir.stem
                app_ver = ""
                plist_path = app_dir / "Contents" / "Info.plist"
                if plist_path.exists():
                    try:
                        with plist_path.open("rb") as pf:
                            info = plistlib.load(pf)
                        app_name = str(info.get("CFBundleDisplayName") or info.get("CFBundleName") or app_dir.stem)
                        app_ver = str(info.get("CFBundleShortVersionString") or "")
                    except Exception:
                        pass
                add_app(app_name, app_ver, "", "Applications")
        if shutil.which("brew"):
            for flag in ("--cask", "--formula"):
                res = subprocess.run(["brew", "list", flag], capture_output=True, text=True, check=False)
                for line in res.stdout.splitlines():
                    if line.strip():
                        add_app(line.strip(), "", "", f"Homebrew ({flag.lstrip('-')})")

    else:
        desktop_dirs = [
            Path("/usr/share/applications"),
            Path("/usr/local/share/applications"),
            Path("/var/lib/flatpak/exports/share/applications"),
            Path.home() / ".local/share/applications",
        ]
        for ddir in desktop_dirs:
            if not ddir.exists():
                continue
            for df in ddir.glob("*.desktop"):
                try:
                    raw = df.read_text(encoding="utf-8", errors="ignore")
                except OSError:
                    continue
                in_entry = False
                name_val = ""
                comment_val = ""
                no_display = False
                for line in raw.splitlines():
                    s = line.strip()
                    if s.startswith("["):
                        in_entry = (s == "[Desktop Entry]")
                        continue
                    if not in_entry or "=" not in s:
                        continue
                    k, v = s.split("=", 1)
                    if k == "NoDisplay" and v.lower() == "true":
                        no_display = True
                    elif k == "Hidden" and v.lower() == "true":
                        no_display = True
                    elif k == "Name" and not name_val:
                        name_val = v.strip()
                    elif k == "Comment" and not comment_val:
                        comment_val = v.strip()
                if name_val and not no_display:
                    add_app(name_val, "", comment_val, "Desktop App")

        if shutil.which("flatpak"):
            res = subprocess.run(["flatpak", "list", "--app", "--columns=name,version"], capture_output=True, text=True, check=False)
            for line in res.stdout.splitlines():
                parts = [p.strip() for p in line.split("\t") if p.strip()]
                if parts:
                    add_app(parts[0], parts[1] if len(parts) > 1 else "", "", "Flatpak")

        if shutil.which("snap"):
            res = subprocess.run(["snap", "list"], capture_output=True, text=True, check=False)
            for idx, line in enumerate(res.stdout.splitlines()):
                if idx == 0 or not line.strip():
                    continue
                cols = line.split()
                if cols:
                    add_app(cols[0], cols[1] if len(cols) > 1 else "", "", "Snap")

    return sorted(apps_by_key.values(), key=lambda x: x["name"].lower())


def export_human_apps_report(bundle_dir: Path) -> list[str]:
    pkg_dir = bundle_dir / "06_System_Packages"
    pkg_dir.mkdir(parents=True, exist_ok=True)
    apps = collect_human_apps()
    created_at = datetime.now().strftime("%Y-%m-%d %H:%M")
    host = socket.gethostname()
    os_label = f"{platform.system()} {platform.release()}"

    payload = {
        "schema_version": "1.0",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "hostname": host,
        "source_os": os_label,
        "total_apps": len(apps),
        "apps": apps,
    }
    json_path = pkg_dir / "installed_apps.json"
    json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        f"СПИСОК УСТАНОВЛЕННЫХ ПРОГРАММ — {host} ({os_label})",
        f"Дата сбора: {created_at} | Всего программ: {len(apps)}",
        "=" * 72,
        "",
    ]
    for idx, app in enumerate(apps, start=1):
        ver = f" v{app['version']}" if app.get("version") else ""
        pub = f" — {app['publisher']}" if app.get("publisher") else ""
        lines.append(f"{idx:>3}. {app['name']}{ver}{pub}")
    txt_path = pkg_dir / "МОИ_ПРОГРАММЫ.txt"
    txt_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    rows_html = []
    for idx, app in enumerate(apps, start=1):
        nm = html.escape(app["name"])
        vr = html.escape(app.get("version") or "—")
        pb = html.escape(app.get("publisher") or app.get("source") or "—")
        rows_html.append(
            f'<label class="row" data-name="{nm.lower()}"><input type="checkbox" data-idx="{idx}">'
            f'<span class="name">{nm}</span><span class="meta">{vr}</span><span class="pub">{pb}</span></label>'
        )
    html_doc = f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Мои программы — {html.escape(host)}</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; max-width: 900px; margin: 32px auto; padding: 0 16px; }}
  .head {{ background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 16px; }}
  h1 {{ margin: 0 0 6px; font-size: 20px; }}
  .sub {{ color: #475569; font-size: 13px; margin: 0 0 14px; }}
  .bar {{ display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }}
  input[type=search] {{ flex: 1; min-width: 220px; padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }}
  .stat {{ font-size: 13px; font-weight: 600; color: #2563eb; }}
  .list {{ background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; }}
  .row {{ display: grid; grid-template-columns: 24px 1fr 120px 200px; gap: 10px; align-items: center; padding: 10px 16px; border-bottom: 1px solid #f1f5f9; cursor: pointer; font-size: 13px; }}
  .row:hover {{ background: #f8fafc; }}
  .row.done .name {{ text-decoration: line-through; color: #94a3b8; }}
  .meta {{ font-family: monospace; color: #475569; font-size: 12px; text-align: right; }}
  .pub {{ color: #64748b; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
</style>
</head>
<body>
<div class="head">
  <h1>Чек-лист программ для переустановки ({html.escape(host)})</h1>
  <p class="sub">Собрано: {html.escape(created_at)} · ОС: {html.escape(os_label)} · 100% оффлайн-чек-лист (прогресс сохраняется в браузере)</p>
  <div class="bar">
    <input id="q" type="search" placeholder="Поиск программы...">
    <span class="stat" id="stat">Отмечено: 0 из {len(apps)}</span>
  </div>
</div>
<div class="list" id="list">{''.join(rows_html)}</div>
<script>
const key = 'kovcheg_apps_{html.escape(host)}_{len(apps)}';
const saved = JSON.parse(localStorage.getItem(key) || '{{}}');
const boxes = [...document.querySelectorAll('input[type=checkbox]')];
function update() {{
  let done = 0;
  boxes.forEach(b => {{
    const row = b.closest('.row');
    row.classList.toggle('done', b.checked);
    if (b.checked) done++;
  }});
  document.getElementById('stat').textContent = 'Отмечено: ' + done + ' из ' + boxes.length;
}}
boxes.forEach(b => {{
  b.checked = !!saved[b.dataset.idx];
  b.addEventListener('change', () => {{ saved[b.dataset.idx] = b.checked; localStorage.setItem(key, JSON.stringify(saved)); update(); }});
}});
document.getElementById('q').addEventListener('input', e => {{
  const v = e.target.value.trim().toLowerCase();
  document.querySelectorAll('.row').forEach(r => {{ r.style.display = !v || r.dataset.name.includes(v) ? 'grid' : 'none'; }});
}});
update();
</script>
</body>
</html>"""
    html_path = pkg_dir / "МОИ_ПРОГРАММЫ.html"
    html_path.write_text(html_doc, encoding="utf-8")

    return [
        "06_System_Packages/МОИ_ПРОГРАММЫ.txt",
        "06_System_Packages/МОИ_ПРОГРАММЫ.html",
        "06_System_Packages/installed_apps.json",
    ]


def compare_installed_apps(old_apps: list[dict]) -> tuple[list[dict], list[dict]]:
    current_apps = collect_human_apps()
    current_keys = {_normalize_app_name(a["name"]) for a in current_apps if _normalize_app_name(a["name"])}
    current_raw = {a["name"].lower().strip() for a in current_apps}

    missing: list[dict] = []
    installed: list[dict] = []
    for app in old_apps:
        raw = (app.get("name") or "").lower().strip()
        norm = _normalize_app_name(app.get("name") or "")
        if raw in current_raw or (norm and norm in current_keys):
            installed.append(app)
        else:
            missing.append(app)
    return missing, installed


def _run_quiet(cmd: list[str]) -> subprocess.CompletedProcess:
    kwargs: dict = {
        "capture_output": True,
        "text": True,
        "encoding": "utf-8",
        "errors": "ignore",
        "check": False,
    }
    if platform.system().lower() == "windows":
        kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
    return subprocess.run(cmd, **kwargs)


def export_it_snapshots(bundle_dir: Path) -> list[str]:
    pkg_dir = bundle_dir / "06_System_Packages"
    pkg_dir.mkdir(parents=True, exist_ok=True)
    snaps: list[str] = export_human_apps_report(bundle_dir)

    commands: list[tuple[str, list[str], Path]] = [
        ("brew", ["brew", "bundle", "dump", f"--file={pkg_dir / 'Brewfile'}", "--force"], pkg_dir / "Brewfile"),
        ("winget", ["winget", "export", "-o", str(pkg_dir / "installed_packages.json"), "--accept-source-agreements"], pkg_dir / "installed_packages.json"),
    ]
    for bin_name, cmd, out_path in commands:
        if shutil.which(bin_name):
            _run_quiet(cmd)
            if out_path.exists():
                snaps.append(str(out_path.relative_to(bundle_dir)).replace("\\", "/"))

    stdout_dumps: list[tuple[str, list[str], Path]] = [
        ("dpkg", ["dpkg", "--get-selections"], pkg_dir / "apt_packages.txt"),
        ("pacman", ["pacman", "-Qqe"], pkg_dir / "pacman_packages.txt"),
        ("flatpak", ["flatpak", "list", "--app", "--columns=application"], pkg_dir / "flatpak_apps.txt"),
        ("pip3", ["pip3", "list", "--format=freeze"], pkg_dir / "pip_packages.txt"),
        ("npm", ["npm", "list", "-g", "--depth=0"], pkg_dir / "npm_global.txt"),
        ("crontab", ["crontab", "-l"], pkg_dir / "crontab.txt"),
        ("code", ["code", "--list-extensions"], bundle_dir / "04_IDE_And_Tools" / "vscode_extensions.txt"),
    ]
    for bin_name, cmd, out_path in stdout_dumps:
        if shutil.which(bin_name):
            res = _run_quiet(cmd)
            if res.stdout and res.stdout.strip():
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_text(res.stdout, encoding="utf-8")
                snaps.append(str(out_path.relative_to(bundle_dir)).replace("\\", "/"))

    return snaps


class KovchegDesktopApp(tk.Tk if tk is not None else object):
    def __init__(self, classic: bool = False) -> None:
        if platform.system().lower() == "windows":
            try:
                import ctypes
                ctypes.windll.shcore.SetProcessDpiAwareness(1)
            except Exception:
                pass
        super().__init__()
        self.classic = classic
        self.sys_key = platform.system().lower()
        if self.sys_key not in ("windows", "darwin", "linux"):
            self.sys_key = "linux"

        title_prefix = "Ковчег (Classic)" if self.classic else "Ковчег"
        self.title(f"{title_prefix} — Оффлайн перенос системы ({platform.system()})")
        self.geometry("920x700" if self.classic else "980x740")
        self.minsize(800, 600)
        if not self.classic:
            self.configure(bg="#f1f5f9")
            self._set_app_icon()

        self.active_catalog = [item for item in CATALOG if self.sys_key in item["paths"]]
        self.custom_entries: list[dict] = []
        self.item_vars: dict[str, tk.BooleanVar] = {}

        self.dest_dir_var = tk.StringVar(value=str(Path.home() / "Kovcheg_Backups"))
        self.bundle_name_var = tk.StringVar(value="PC_Migration")
        self.max_mb_var = tk.StringVar(value="500")
        self.excludes_var = tk.StringVar(value="*.iso, *.dmg")
        self.make_zip_var = tk.BooleanVar(value=False)
        self.encrypt_var = tk.BooleanVar(value=False)
        self.password_var = tk.StringVar(value="")

        self.restore_source_var = tk.StringVar(value="")
        self.restore_dry_var = tk.BooleanVar(value=True)
        self.restore_pwd_var = tk.StringVar(value="")

        self.diff_source_var = tk.StringVar(value="")

        if not self.classic:
            self._setup_styles()
        self._build_ui()

    def _set_app_icon(self) -> None:
        try:
            icon = tk.PhotoImage(width=32, height=32)
            icon.put("#2563eb", to=(2, 2, 30, 30))
            icon.put("#1d4ed8", to=(0, 0, 32, 2))
            icon.put("#ffffff", to=(14, 8, 18, 12))
            icon.put("#ffffff", to=(10, 12, 22, 16))
            icon.put("#ffffff", to=(8, 16, 24, 24))
            icon.put("#2563eb", to=(11, 18, 21, 24))
            self.iconphoto(True, icon)
            self._icon_ref = icon
        except Exception:
            pass

    def _setup_styles(self) -> None:
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except Exception:
            pass
        ui_font = ("Segoe UI", 9) if self.sys_key == "windows" else ("SF Pro Text", 12) if self.sys_key == "darwin" else ("DejaVu Sans", 9)
        bold_font = (ui_font[0], ui_font[1], "bold")
        style.configure(".", font=ui_font, background="#f1f5f9", foreground="#0f172a")
        style.configure("TFrame", background="#f1f5f9")
        style.configure("Card.TFrame", background="#ffffff")
        style.configure("TLabelframe", background="#ffffff", bordercolor="#cbd5e1", relief="solid", borderwidth=1)
        style.configure("TLabelframe.Label", background="#ffffff", foreground="#1e293b", font=bold_font)
        style.configure("Card.TLabel", background="#ffffff", foreground="#1e293b")
        style.configure("Muted.TLabel", background="#ffffff", foreground="#64748b")
        style.configure("Card.TCheckbutton", background="#ffffff", foreground="#0f172a")
        style.map("Card.TCheckbutton", background=[("active", "#f8fafc")])
        style.configure("TNotebook", background="#f1f5f9", borderwidth=0)
        style.configure("TNotebook.Tab", background="#e2e8f0", foreground="#475569", padding=(14, 7), font=bold_font)
        style.map("TNotebook.Tab", background=[("selected", "#ffffff")], foreground=[("selected", "#0f172a")])
        style.configure("TButton", background="#e2e8f0", foreground="#0f172a", padding=(10, 5), borderwidth=1, bordercolor="#cbd5e1")
        style.map("TButton", background=[("active", "#cbd5e1")])
        style.configure("Accent.TButton", background="#2563eb", foreground="#ffffff", font=bold_font, padding=(14, 7), borderwidth=0)
        style.map("Accent.TButton", background=[("active", "#1d4ed8"), ("disabled", "#93c5fd")])
        style.configure("Preset.TButton", background="#eff6ff", foreground="#1d4ed8", padding=(10, 4), bordercolor="#bfdbfe")
        style.map("Preset.TButton", background=[("active", "#dbeafe")])
        style.configure("TEntry", fieldbackground="#ffffff", bordercolor="#94a3b8", padding=4)
        style.configure("Horizontal.TProgressbar", troughcolor="#e2e8f0", background="#16a34a", thickness=14, borderwidth=0)

    def _build_ui(self) -> None:
        card_frame_style = "TFrame" if self.classic else "Card.TFrame"
        card_label_style = "TLabel" if self.classic else "Card.TLabel"
        muted_label_style = "TLabel" if self.classic else "Muted.TLabel"
        card_check_style = "TCheckbutton" if self.classic else "Card.TCheckbutton"
        accent_btn_style = "TButton" if self.classic else "Accent.TButton"
        preset_btn_style = "TButton" if self.classic else "Preset.TButton"
        self._card_frame_style = card_frame_style
        self._card_check_style = card_check_style
        self._muted_label_style = muted_label_style

        mono_font = ("Consolas", 9) if self.sys_key == "windows" else ("Menlo", 11) if self.sys_key == "darwin" else ("DejaVu Sans Mono", 9)

        if not self.classic:
            header = tk.Frame(self, bg="#ffffff", height=54, highlightbackground="#e2e8f0", highlightthickness=1)
            header.pack(fill="x")
            header.pack_propagate(False)
            tk.Label(header, text="Ковчег", bg="#ffffff", fg="#0f172a", font=("Segoe UI", 13, "bold") if self.sys_key == "windows" else ("DejaVu Sans", 13, "bold")).pack(side="left", padx=(16, 8))
            tk.Label(header, text="100% оффлайн перенос файлов, браузеров, ключей и программ", bg="#ffffff", fg="#64748b").pack(side="left")

        notebook = ttk.Notebook(self)
        notebook.pack(fill="both", expand=True, padx=10 if self.classic else 14, pady=10 if self.classic else 12)

        collect_tab = ttk.Frame(notebook, padding=10)
        restore_tab = ttk.Frame(notebook, padding=10)
        diff_tab = ttk.Frame(notebook, padding=10)
        notebook.add(collect_tab, text="1. Собрать с этого ПК")
        notebook.add(restore_tab, text="2. Восстановить на новом ПК")
        notebook.add(diff_tab, text="3. Сверить программы")

        top_cfg = ttk.LabelFrame(collect_tab, text="Настройки сборки (полностью оффлайн)" if self.classic else "Настройки сборки (без интернета)", padding=10)
        top_cfg.pack(fill="x", pady=(0, 8))

        row1 = ttk.Frame(top_cfg, style=card_frame_style)
        row1.pack(fill="x", pady=3)
        ttk.Label(row1, text="Куда сохранить:", width=17, style=card_label_style).pack(side="left")
        ttk.Entry(row1, textvariable=self.dest_dir_var).pack(side="left", fill="x", expand=True, padx=6)
        ttk.Button(row1, text="Выбрать...", command=self._choose_dest_dir).pack(side="left")

        row2 = ttk.Frame(top_cfg, style=card_frame_style)
        row2.pack(fill="x", pady=4)
        ttk.Label(row2, text="Имя папки:", width=17, style=card_label_style).pack(side="left")
        ttk.Entry(row2, textvariable=self.bundle_name_var, width=20).pack(side="left", padx=(6, 14))
        ttk.Label(row2, text="Лимит файла (МБ, 0=без):", style=card_label_style).pack(side="left")
        ttk.Entry(row2, textvariable=self.max_mb_var, width=7).pack(side="left", padx=(6, 14))
        ttk.Label(row2, text="Исключения:" if not self.classic else "Маски исключений:", style=card_label_style).pack(side="left")
        ttk.Entry(row2, textvariable=self.excludes_var, width=18).pack(side="left", padx=6)

        row3 = ttk.Frame(top_cfg, style=card_frame_style)
        row3.pack(fill="x", pady=4)
        cb_zip = ttk.Checkbutton(row3, text="Упаковать в .zip", variable=self.make_zip_var, style=card_check_style)
        cb_zip.state(["!alternate"])
        cb_zip.pack(side="left", padx=(0, 14))
        cb_enc = ttk.Checkbutton(row3, text="Зашифровать паролем (.kovcheg)", variable=self.encrypt_var, style=card_check_style)
        cb_enc.state(["!alternate"])
        cb_enc.pack(side="left", padx=(0, 8))
        ttk.Entry(row3, textvariable=self.password_var, show="*", width=22).pack(side="left")
        ttk.Button(row3, text="+ Добавить свою папку", command=self._add_custom_folder).pack(side="right")

        items_frame = ttk.LabelFrame(collect_tab, text="Что собрать в одну папку", padding=8)
        items_frame.pack(fill="both", expand=True, pady=(0, 8))

        if not self.classic:
            preset_bar = ttk.Frame(items_frame, style=card_frame_style)
            preset_bar.pack(fill="x", pady=(0, 6))
            ttk.Label(preset_bar, text="Быстрый выбор:", style=muted_label_style).pack(side="left", padx=(2, 8))
            ttk.Button(preset_bar, text="Дом и работа", style=preset_btn_style, command=lambda: self._apply_preset("home")).pack(side="left", padx=(0, 6))
            ttk.Button(preset_bar, text="Разработчик и DevOps", style=preset_btn_style, command=lambda: self._apply_preset("dev")).pack(side="left", padx=(0, 6))
            ttk.Button(preset_bar, text="Выбрать все", command=lambda: self._apply_preset("all")).pack(side="left", padx=(0, 6))
            ttk.Button(preset_bar, text="Снять все", command=lambda: self._apply_preset("none")).pack(side="left")

        canvas = tk.Canvas(items_frame, highlightthickness=0, **({} if self.classic else {"bg": "#ffffff"}))
        scrollbar = ttk.Scrollbar(items_frame, orient="vertical", command=canvas.yview)
        self.list_inner = ttk.Frame(canvas, style=card_frame_style)
        self.list_inner.bind("<Configure>", lambda e: canvas.configure(scrollregion=canvas.bbox("all")))
        canvas.create_window((0, 0), window=self.list_inner, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")

        def _on_wheel(event: tk.Event) -> None:
            if event.delta:
                canvas.yview_scroll(int(-1 * (event.delta / 120)) if abs(event.delta) >= 120 else (-1 if event.delta > 0 else 1), "units")
            elif getattr(event, "num", None) == 4:
                canvas.yview_scroll(-2, "units")
            elif getattr(event, "num", None) == 5:
                canvas.yview_scroll(2, "units")

        items_frame.bind("<Enter>", lambda _e: (canvas.bind_all("<MouseWheel>", _on_wheel), canvas.bind_all("<Button-4>", _on_wheel), canvas.bind_all("<Button-5>", _on_wheel)))
        items_frame.bind("<Leave>", lambda _e: (canvas.unbind_all("<MouseWheel>"), canvas.unbind_all("<Button-4>"), canvas.unbind_all("<Button-5>")))

        for item in self.active_catalog:
            var = tk.BooleanVar(value=bool(item["default"]))
            self.item_vars[item["id"]] = var
            src_path = item["paths"][self.sys_key]
            row = ttk.Frame(self.list_inner, style=card_frame_style)
            row.pack(fill="x", pady=2, padx=2)
            cb = ttk.Checkbutton(row, text=f"{item['name']}", variable=var, style=card_check_style)
            cb.state(["!alternate"])
            cb.pack(side="left", anchor="w")
            ttk.Label(row, text=f"  {src_path}", style=muted_label_style).pack(side="left", anchor="w")

        actions_row = ttk.Frame(collect_tab)
        actions_row.pack(fill="x", pady=(0, 8))
        self.collect_btn = ttk.Button(actions_row, text="Собрать всё в одну папку", style=accent_btn_style, command=self._start_collect)
        self.collect_btn.pack(side="left")
        pb_kwargs = {"mode": "determinate"} if self.classic else {"mode": "determinate", "style": "Horizontal.TProgressbar"}
        self.progress = ttk.Progressbar(actions_row, **pb_kwargs)
        self.progress.pack(side="left", fill="x", expand=True, padx=(12, 0))

        log_kwargs = {"height": 8, "state": "disabled", "font": mono_font}
        if not self.classic:
            log_kwargs.update({"bg": "#0f172a", "fg": "#e2e8f0", "insertbackground": "#e2e8f0", "relief": "flat", "padx": 8, "pady": 6})
        self.log_box = scrolledtext.ScrolledText(collect_tab, **log_kwargs)
        self.log_box.pack(fill="x")

        # --- TAB 2: RESTORE ---
        res_cfg = ttk.LabelFrame(restore_tab, text="Папка переноса (с manifest.json) или шифроархив .kovcheg", padding=10)
        res_cfg.pack(fill="x", pady=(0, 10))

        r1 = ttk.Frame(res_cfg, style=card_frame_style)
        r1.pack(fill="x", pady=3)
        ttk.Entry(r1, textvariable=self.restore_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(r1, text="Выбрать папку...", command=self._choose_restore_dir).pack(side="left", padx=(0, 4))
        ttk.Button(r1, text="Файл .kovcheg...", command=self._choose_restore_file).pack(side="left")

        r2 = ttk.Frame(res_cfg, style=card_frame_style)
        r2.pack(fill="x", pady=4)
        cb_dry = ttk.Checkbutton(r2, text="Только предпросмотр без записи (--dry-run)", variable=self.restore_dry_var, style=card_check_style)
        cb_dry.state(["!alternate"])
        cb_dry.pack(side="left", padx=(0, 14))
        ttk.Label(r2, text="Пароль (если .kovcheg):", style=card_label_style).pack(side="left")
        ttk.Entry(r2, textvariable=self.restore_pwd_var, show="*", width=20).pack(side="left", padx=6)

        ttk.Button(restore_tab, text="Запустить восстановление", style=accent_btn_style, command=self._start_restore).pack(anchor="w", pady=(0, 8))
        restore_kwargs = {"height": 20, "state": "disabled", "font": mono_font}
        if not self.classic:
            restore_kwargs.update({"bg": "#0f172a", "fg": "#e2e8f0", "relief": "flat", "padx": 8, "pady": 6})
        self.restore_log = scrolledtext.ScrolledText(restore_tab, **restore_kwargs)
        self.restore_log.pack(fill="both", expand=True)

        # --- TAB 3: COMPARE PROGRAMS ---
        diff_cfg = ttk.LabelFrame(diff_tab, text="Сверка: какие программы были на старом ПК и чего не хватает сейчас", padding=10)
        diff_cfg.pack(fill="x", pady=(0, 10))

        d1 = ttk.Frame(diff_cfg, style=card_frame_style)
        d1.pack(fill="x", pady=3)
        ttk.Entry(d1, textvariable=self.diff_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(d1, text="Выбрать папку переноса...", command=self._choose_diff_dir).pack(side="left", padx=(0, 4))
        ttk.Button(d1, text="Файл installed_apps.json...", command=self._choose_diff_json).pack(side="left")

        d2 = ttk.Frame(diff_tab)
        d2.pack(fill="x", pady=(0, 8))
        ttk.Button(d2, text="Сверить со старым ПК", style=accent_btn_style, command=self._run_diff_apps).pack(side="left", padx=(0, 10))
        ttk.Button(d2, text="Открыть чек-лист (МОИ_ПРОГРАММЫ.html)", style=preset_btn_style, command=self._open_html_checklist).pack(side="left")

        diff_kwargs = {"height": 22, "state": "disabled", "font": mono_font}
        if not self.classic:
            diff_kwargs.update({"bg": "#0f172a", "fg": "#e2e8f0", "relief": "flat", "padx": 8, "pady": 6})
        self.diff_log = scrolledtext.ScrolledText(diff_tab, **diff_kwargs)
        self.diff_log.pack(fill="both", expand=True)

    def _apply_preset(self, mode: str) -> None:
        home_ids = {"documents", "desktop", "downloads", "pictures", "chrome", "firefox", "telegram", "discord", "fonts"}
        dev_ids = {"documents", "desktop", "downloads", "chrome", "firefox", "ssh", "gnupg", "gitconfig", "shell_rc", "cloud_cli", "docker_config", "vpn_configs", "hosts_file", "npm_pip_rc", "aws_cli", "wsl_config", "vscode", "cursor", "jetbrains", "nvim", "postman", "telegram", "dbeaver", "fonts"}
        for item_id, var in self.item_vars.items():
            if mode == "all":
                var.set(True)
            elif mode == "none":
                var.set(False)
            elif mode == "home":
                var.set(item_id in home_ids)
            elif mode == "dev":
                var.set(item_id in dev_ids or item_id.startswith("custom_"))

    def _log(self, box: scrolledtext.ScrolledText, msg: str) -> None:
        def append() -> None:
            box.configure(state="normal")
            box.insert("end", msg + "\n")
            box.see("end")
            box.configure(state="disabled")
        self.after(0, append)

    def _choose_dest_dir(self) -> None:
        picked = filedialog.askdirectory(initialdir=self.dest_dir_var.get())
        if picked:
            self.dest_dir_var.set(picked)

    def _add_custom_folder(self) -> None:
        picked = filedialog.askdirectory(title="Выберите дополнительную папку для переноса")
        if not picked:
            return
        folder_name = Path(picked).name or "CustomFolder"
        cid = f"custom_{len(self.custom_entries) + 1}"
        entry = {
            "id": cid,
            "name": f"Своя папка: {folder_name}",
            "bundle_path": f"07_Custom/{folder_name}",
            "source_path": picked,
            "exclude": [],
            "preserve_permissions": False,
        }
        self.custom_entries.append(entry)
        var = tk.BooleanVar(value=True)
        self.item_vars[cid] = var
        row = ttk.Frame(self.list_inner, style=self._card_frame_style)
        row.pack(fill="x", pady=2, padx=2)
        cb = ttk.Checkbutton(row, text=f"{entry['name']}", variable=var, style=self._card_check_style)
        cb.state(["!alternate"])
        cb.pack(side="left", anchor="w")
        ttk.Label(row, text=f"  {picked}", style=self._muted_label_style).pack(side="left", anchor="w")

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
        extra_excludes = [s.strip() for s in self.excludes_var.get().split(",") if s.strip()]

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

        queue: list[dict] = []
        for item in self.active_catalog:
            if self.item_vars.get(item["id"], tk.BooleanVar(value=False)).get():
                queue.append({
                    "id": item["id"],
                    "name": item["name"],
                    "bundle_path": item["bundle_path"],
                    "source_path": item["paths"][self.sys_key],
                    "target_restore_path": item["paths"].get(self.sys_key),
                    "exclude": list(set(HEAVY_EXCLUDES + item.get("exclude", []) + extra_excludes)),
                    "preserve_permissions": bool(item.get("preserve_permissions", False)),
                })
        for custom in self.custom_entries:
            if self.item_vars.get(custom["id"], tk.BooleanVar(value=False)).get():
                queue.append({
                    **custom,
                    "target_restore_path": custom["source_path"],
                    "exclude": list(set(HEAVY_EXCLUDES + extra_excludes)),
                })

        total_steps = max(1, len(queue))
        manifest_entries = []
        total_files = 0
        total_bytes = 0

        for idx, entry in enumerate(queue, start=1):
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
                excludes = entry["exclude"]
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
                        rel_str = "" if str(rel_root) == "." else str(rel_root).replace("\\", "/")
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
                self._log(self.log_box, f"   -> Скопировано: {fc} файлов ({bc / (1024 * 1024):.2f} МБ)")
                manifest_entries.append({
                    **entry,
                    "status": "collected",
                    "files_copied": fc,
                    "bytes_copied": bc,
                    "sha256_sample": sha_samples,
                })

            self.after(0, lambda v=(idx / total_steps) * 100: self.progress.configure(value=v))

        self._log(self.log_box, "Сохранение списка программ и пакетов (06_System_Packages)...")
        snaps = export_it_snapshots(bundle_dir)
        if snaps:
            self._log(self.log_box, f"   -> Готово: {len(snaps)} файлов (в т.ч. МОИ_ПРОГРАММЫ.txt и .html)")

        manifest = {
            "schema_version": "1.1",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "hostname": socket.gethostname(),
            "source_os": f"{platform.system()} {platform.release()}",
            "bundle_name": bname,
            "total_files": total_files,
            "total_size_bytes": total_bytes,
            "entries": manifest_entries,
            "system_snapshots": snaps,
        }
        (bundle_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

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

    def _resolve_apps_json(self, raw_src: str) -> Path | None:
        p = Path(raw_src.strip())
        if not raw_src.strip() or not p.exists():
            return None
        if p.is_file():
            return p
        c1 = p / "06_System_Packages" / "installed_apps.json"
        if c1.exists():
            return c1
        c2 = p / "installed_apps.json"
        return c2 if c2.exists() else None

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
        json_path = self._resolve_apps_json(self.diff_source_var.get())
        if not json_path:
            messagebox.showwarning("Список программ", "Не найден installed_apps.json. Укажите папку переноса или сам файл.")
            return
        try:
            data = json.loads(json_path.read_text(encoding="utf-8"))
            old_apps = data.get("apps", [])
            missing, installed = compare_installed_apps(old_apps)
            self.diff_log.configure(state="normal")
            self.diff_log.delete("1.0", "end")
            self.diff_log.insert(
                "end",
                f"Старый ПК: {data.get('hostname')} ({data.get('source_os')})\n"
                f"Всего было: {len(old_apps)} | Уже установлено: {len(installed)} | Осталось поставить: {len(missing)}\n"
                + "=" * 70 + "\n\n"
                f"[-] ЕЩЁ НЕ УСТАНОВЛЕНО НА ЭТОМ ПК ({len(missing)}):\n"
            )
            for idx, app in enumerate(missing, start=1):
                ver = f" ({app['version']})" if app.get("version") else ""
                self.diff_log.insert("end", f"  {idx:>3}. {app['name']}{ver}\n")
            self.diff_log.insert("end", f"\n[+] УЖЕ УСТАНОВЛЕНО ({len(installed)}):\n")
            for idx, app in enumerate(installed, start=1):
                self.diff_log.insert("end", f"  {idx:>3}. {app['name']}\n")
            self.diff_log.configure(state="disabled")
        except Exception as exc:
            messagebox.showerror("Ошибка сверки", str(exc))


def main(classic: bool = False) -> None:
    if tk is None:
        print("Для графического окна требуется tkinter (на Debian/Ubuntu: sudo apt install python3-tk).", file=sys.stderr)
        print("Для работы без GUI используйте консоль: python3 desktop/kovcheg_cli.py --help", file=sys.stderr)
        sys.exit(1)
    app = KovchegDesktopApp(classic=classic)
    app.mainloop()


if __name__ == "__main__":
    main(classic="--classic" in sys.argv[1:])

