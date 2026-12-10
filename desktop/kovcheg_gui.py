#!/usr/bin/env python3
"""
Ковчег 2.0 — Универсальная 100% оффлайн десктоп-утилита для переезда между ОС
(Windows -> Linux / macOS) и создания «Архива прошлой жизни» со старых компьютеров.

Что умеет v2.0:
- Собирает личные файлы, браузеры, нейросети и ИИ-агентов (Codex, Cursor с чатами,
  Claude Code/Desktop, Gemini CLI, Windsurf, LM Studio, Ollama, Cherry Studio),
  ключи SSH/GPG/VPN, историю терминала, Записки Windows, Wi-Fi и переменные ENV.
- Экспортирует читаемые ВСЕ_ЗАКЛАДКИ.html, ИСТОРИЯ_И_САЙТЫ.html, МОИ_ПРОГРАММЫ.html
  и интерактивный оффлайн-портал ОТКРЫТЬ_АРХИВ.html.
- Встроенный «Радар проектов» находит локальные проекты и Git-репозитории из Cursor,
  VS Code, Codex и дисков (C:, D:, ~/) с пометкой .env и незакоммиченных правок.
- Поддерживает поиск сразу по нескольким старым архивам (Windows + старые Linux).

Работает 100% оффлайн без интернета и сторонних библиотек (только стандартный Python 3).
Запуск:
  python3 desktop/kovcheg_gui.py            (обновлённый интерфейс 2.0)
  python3 desktop/kovcheg_gui.py --classic  (классический минимализм)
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
import sqlite3
import subprocess
import sys
import tempfile
import threading
import urllib.parse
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

APP_VERSION = "3.0.0"
MAGIC_HEADER = b"KOVCHEG1"

HEAVY_EXCLUDES = [
    "node_modules",
    ".git/objects",
    "__pycache__",
    ".venv",
    "venv",
    "target",
    ".next",
    ".nuxt",
    "Cache",
    "Code Cache",
    "GPUCache",
    "ShaderCache",
    "GrShaderCache",
    ".DS_Store",
    "Thumbs.db",
]

CATEGORY_LABELS = {
    "all": "Все",
    "ai": "Нейросети и ИИ",
    "browsers": "Браузеры",
    "personal": "Личные файлы",
    "keys": "Ключи и терминал",
    "devtools": "Редакторы и код",
    "apps": "Софт и заметки",
}

CATALOG = [
    # 1. Личные файлы
    {
        "id": "documents",
        "category": "personal",
        "name": "Документы (Documents)",
        "bundle_path": "01_Personal/Documents",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Documents", "darwin": "~/Documents", "linux": "~/Documents"},
        "exclude": ["desktop.ini"],
    },
    {
        "id": "desktop",
        "category": "personal",
        "name": "Рабочий стол (Desktop)",
        "bundle_path": "01_Personal/Desktop",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Desktop", "darwin": "~/Desktop", "linux": "~/Desktop"},
        "exclude": ["*.lnk", "desktop.ini"],
    },
    {
        "id": "downloads",
        "category": "personal",
        "name": "Загрузки (Downloads)",
        "bundle_path": "01_Personal/Downloads",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Downloads", "darwin": "~/Downloads", "linux": "~/Downloads"},
        "exclude": ["*.crdownload", "*.part", "*.tmp"],
    },
    {
        "id": "pictures",
        "category": "personal",
        "name": "Изображения и скриншоты",
        "bundle_path": "01_Personal/Pictures",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\Pictures", "darwin": "~/Pictures", "linux": "~/Pictures"},
        "exclude": [],
    },
    {
        "id": "saved_games",
        "category": "personal",
        "name": "Сохранения игр Windows (Saved Games)",
        "bundle_path": "01_Personal/Saved_Games",
        "default": False,
        "paths": {"windows": "%USERPROFILE%\\Saved Games"},
        "exclude": [],
    },
    # 2. Браузеры
    {
        "id": "chrome",
        "category": "browsers",
        "name": "Google Chrome (все профили, закладки, история)",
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
        "category": "browsers",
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
        "id": "yandex",
        "category": "browsers",
        "name": "Яндекс Браузер (табло, закладки, история)",
        "bundle_path": "02_Browsers/YandexBrowser",
        "default": True,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Yandex\\YandexBrowser\\User Data",
            "darwin": "~/Library/Application Support/Yandex/YandexBrowser",
            "linux": "~/.config/yandex-browser",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "edge",
        "category": "browsers",
        "name": "Microsoft Edge (профили и коллекции)",
        "bundle_path": "02_Browsers/Microsoft_Edge",
        "default": True,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Microsoft\\Edge\\User Data",
            "darwin": "~/Library/Application Support/Microsoft Edge",
            "linux": "~/.config/microsoft-edge",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "brave",
        "category": "browsers",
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
        "id": "opera",
        "category": "browsers",
        "name": "Opera / Opera GX",
        "bundle_path": "02_Browsers/Opera",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\Opera Software",
            "darwin": "~/Library/Application Support/com.operasoftware.Opera",
            "linux": "~/.config/opera",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "vivaldi",
        "category": "browsers",
        "name": "Vivaldi (закладки и заметки)",
        "bundle_path": "02_Browsers/Vivaldi",
        "default": False,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Vivaldi\\User Data",
            "darwin": "~/Library/Application Support/Vivaldi",
            "linux": "~/.config/vivaldi",
        },
        "exclude": ["Crashpad"],
    },
    {
        "id": "zen_browser",
        "category": "browsers",
        "name": "Zen Browser (пространства, закладки, пароли)",
        "bundle_path": "02_Browsers/Zen",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\zen",
            "darwin": "~/Library/Application Support/zen",
            "linux": "~/.zen",
        },
        "exclude": ["cache2", "startupCache", "thumbnails"],
    },
    {
        "id": "safari",
        "category": "browsers",
        "name": "Safari (macOS)",
        "bundle_path": "02_Browsers/Safari",
        "default": False,
        "paths": {"darwin": "~/Library/Safari"},
        "exclude": ["Favicon Cache", "Touch Icons Cache"],
    },
    # 3. Нейросети и ИИ-агенты
    {
        "id": "codex_cli",
        "category": "ai",
        "name": "OpenAI Codex (сессии, история, AGENTS.md)",
        "bundle_path": "08_AI_And_Agents/OpenAI_Codex",
        "default": True,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.codex", "darwin": "~/.codex", "linux": "~/.codex"},
        "exclude": ["tmp", "logs", "cache"],
    },
    {
        "id": "cursor_ai",
        "category": "ai",
        "name": "Cursor IDE (чаты Composer/Agent + настройки)",
        "bundle_path": "08_AI_And_Agents/Cursor_User",
        "default": True,
        "paths": {
            "windows": "%APPDATA%\\Cursor\\User",
            "darwin": "~/Library/Application Support/Cursor/User",
            "linux": "~/.config/Cursor/User",
        },
        "exclude": ["globalStorage/state.vscdb.backup", "History"],
    },
    {
        "id": "cursor_dotdir",
        "category": "ai",
        "name": "Cursor MCP и правила (~/.cursor)",
        "bundle_path": "08_AI_And_Agents/Cursor_DotDir",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\.cursor", "darwin": "~/.cursor", "linux": "~/.cursor"},
        "exclude": ["extensions/*.vsix", "cache"],
    },
    {
        "id": "claude_code",
        "category": "ai",
        "name": "Claude Code CLI (~/.claude)",
        "bundle_path": "08_AI_And_Agents/Claude_Code",
        "default": True,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.claude", "darwin": "~/.claude", "linux": "~/.claude"},
        "exclude": ["debug", "statsig", "todos"],
    },
    {
        "id": "claude_desktop",
        "category": "ai",
        "name": "Claude Desktop (MCP-серверы и настройки)",
        "bundle_path": "08_AI_And_Agents/Claude_Desktop",
        "default": True,
        "paths": {
            "windows": "%APPDATA%\\Claude",
            "darwin": "~/Library/Application Support/Claude",
            "linux": "~/.config/Claude",
        },
        "exclude": ["Crashpad", "logs"],
    },
    {
        "id": "gemini_cli",
        "category": "ai",
        "name": "Gemini CLI и агенты (~/.gemini)",
        "bundle_path": "08_AI_And_Agents/Gemini_CLI",
        "default": True,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.gemini", "darwin": "~/.gemini", "linux": "~/.gemini"},
        "exclude": ["cache"],
    },
    {
        "id": "windsurf_ai",
        "category": "ai",
        "name": "Windsurf / Codeium (~/.codeium)",
        "bundle_path": "08_AI_And_Agents/Codeium_Windsurf",
        "default": False,
        "paths": {"windows": "%USERPROFILE%\\.codeium", "darwin": "~/.codeium", "linux": "~/.codeium"},
        "exclude": ["database", "cache", "bin"],
    },
    {
        "id": "lm_studio",
        "category": "ai",
        "name": "LM Studio (чаты и промпты, без весов .gguf)",
        "bundle_path": "08_AI_And_Agents/LM_Studio",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\.lmstudio", "darwin": "~/.lmstudio", "linux": "~/.lmstudio"},
        "exclude": ["models", "*.gguf", "*.bin", "*.safetensors", "*.onnx", "extensions/backends"],
    },
    {
        "id": "ollama_meta",
        "category": "ai",
        "name": "Ollama (конфиги и список моделей, без blobs)",
        "bundle_path": "08_AI_And_Agents/Ollama",
        "default": False,
        "paths": {"windows": "%USERPROFILE%\\.ollama", "darwin": "~/.ollama", "linux": "~/.ollama"},
        "exclude": ["models/blobs", "blobs"],
    },
    {
        "id": "local_ai_clients",
        "category": "ai",
        "name": "Cherry Studio (локальные AI-чаты и ассистенты)",
        "bundle_path": "08_AI_And_Agents/CherryStudio",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\CherryStudio",
            "darwin": "~/Library/Application Support/CherryStudio",
            "linux": "~/.config/CherryStudio",
        },
        "exclude": ["logs"],
    },
    # 4. Ключи, сеть и терминал
    {
        "id": "ssh",
        "category": "keys",
        "name": "SSH-ключи и config (~/.ssh)",
        "bundle_path": "03_Keys_And_Shell/ssh",
        "default": True,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.ssh", "darwin": "~/.ssh", "linux": "~/.ssh"},
        "exclude": [],
    },
    {
        "id": "gnupg",
        "category": "keys",
        "name": "GPG / PGP ключи (~/.gnupg)",
        "bundle_path": "03_Keys_And_Shell/gnupg",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%APPDATA%\\gnupg", "darwin": "~/.gnupg", "linux": "~/.gnupg"},
        "exclude": ["S.gpg-agent*", "*.lock"],
    },
    {
        "id": "gitconfig",
        "category": "keys",
        "name": "Git конфигурация (.gitconfig)",
        "bundle_path": "03_Keys_And_Shell/git",
        "default": True,
        "paths": {"windows": "%USERPROFILE%\\.gitconfig", "darwin": "~/.gitconfig", "linux": "~/.gitconfig"},
        "exclude": [],
    },
    {
        "id": "shell_rc",
        "category": "keys",
        "name": "Профили оболочки и терминала",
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
        "id": "shell_history",
        "category": "keys",
        "name": "История команд терминала (PowerShell / Bash / Zsh)",
        "bundle_path": "03_Keys_And_Shell/shell_history",
        "default": True,
        "paths": {
            "windows": "%APPDATA%\\Microsoft\\Windows\\PowerShell\\PSReadLine\\ConsoleHost_history.txt",
            "darwin": "~/.zsh_history",
            "linux": "~/.bash_history",
        },
        "exclude": [],
    },
    {
        "id": "linux_local_bin",
        "category": "keys",
        "name": "Личные скрипты (~/.local/bin)",
        "bundle_path": "03_Keys_And_Shell/local_bin",
        "default": True,
        "preserve_permissions": True,
        "paths": {"darwin": "~/.local/bin", "linux": "~/.local/bin"},
        "exclude": [],
    },
    {
        "id": "vpn_configs",
        "category": "keys",
        "name": "VPN-профили (OpenVPN)",
        "bundle_path": "03_Keys_And_Shell/vpn",
        "default": True,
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
        "category": "keys",
        "name": "Системный файл hosts",
        "bundle_path": "03_Keys_And_Shell/hosts",
        "default": True,
        "paths": {
            "windows": "C:\\Windows\\System32\\drivers\\etc\\hosts",
            "darwin": "/etc/hosts",
            "linux": "/etc/hosts",
        },
        "exclude": [],
    },
    {
        "id": "cloud_cli",
        "category": "keys",
        "name": "Kubernetes конфиги (~/.kube)",
        "bundle_path": "03_Keys_And_Shell/cloud_cli",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.kube", "darwin": "~/.kube", "linux": "~/.kube"},
        "exclude": ["cache", "http-cache"],
    },
    {
        "id": "docker_config",
        "category": "keys",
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
        "id": "aws_cli",
        "category": "keys",
        "name": "AWS CLI (~/.aws)",
        "bundle_path": "03_Keys_And_Shell/aws",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.aws", "darwin": "~/.aws", "linux": "~/.aws"},
        "exclude": ["cli/cache"],
    },
    {
        "id": "wsl_config",
        "category": "keys",
        "name": "WSL2 конфигурация (.wslconfig)",
        "bundle_path": "03_Keys_And_Shell/wsl",
        "default": False,
        "paths": {"windows": "%USERPROFILE%\\.wslconfig"},
        "exclude": [],
    },
    {
        "id": "npm_pip_rc",
        "category": "keys",
        "name": "Конфиги реестров (.npmrc)",
        "bundle_path": "03_Keys_And_Shell/pkg_auth",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%USERPROFILE%\\.npmrc", "darwin": "~/.npmrc", "linux": "~/.npmrc"},
        "exclude": [],
    },
    {
        "id": "rclone_cfg",
        "category": "keys",
        "name": "Rclone (облачные диски и S3/WebDAV)",
        "bundle_path": "03_Keys_And_Shell/rclone",
        "default": False,
        "preserve_permissions": True,
        "paths": {"windows": "%APPDATA%\\rclone", "darwin": "~/.config/rclone", "linux": "~/.config/rclone"},
        "exclude": [],
    },
    # 5. Редакторы и IDE
    {
        "id": "vscode",
        "category": "devtools",
        "name": "Visual Studio Code (настройки и сниппеты)",
        "bundle_path": "04_IDE_And_Tools/VSCode",
        "default": True,
        "paths": {
            "windows": "%APPDATA%\\Code\\User",
            "darwin": "~/Library/Application Support/Code/User",
            "linux": "~/.config/Code/User",
        },
        "exclude": ["globalStorage/state.vscdb.backup", "workspaceStorage", "History"],
    },
    {
        "id": "jetbrains",
        "category": "devtools",
        "name": "JetBrains IDEs (IntelliJ, PyCharm, WebStorm)",
        "bundle_path": "04_IDE_And_Tools/JetBrains",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\JetBrains",
            "darwin": "~/Library/Application Support/JetBrains",
            "linux": "~/.config/JetBrains",
        },
        "exclude": ["caches", "log", "plugins/*.zip"],
    },
    {
        "id": "nvim",
        "category": "devtools",
        "name": "Neovim / Vim конфигурация",
        "bundle_path": "04_IDE_And_Tools/nvim",
        "default": False,
        "paths": {"windows": "%LOCALAPPDATA%\\nvim", "darwin": "~/.config/nvim", "linux": "~/.config/nvim"},
        "exclude": [],
    },
    {
        "id": "obsidian",
        "category": "devtools",
        "name": "Obsidian (настройки и список хранилищ)",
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
        "category": "devtools",
        "name": "Postman (коллекции и окружения)",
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
        "id": "termius",
        "category": "devtools",
        "name": "Termius (SSH-хосты и сниппеты)",
        "bundle_path": "04_IDE_And_Tools/Termius",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\Termius",
            "darwin": "~/Library/Application Support/Termius",
            "linux": "~/.config/Termius",
        },
        "exclude": [],
    },
    # 6. Мессенджеры, заметки и софт
    {
        "id": "sticky_notes",
        "category": "apps",
        "name": "Записки Windows (Sticky Notes + экспорт .txt)",
        "bundle_path": "05_Apps/Windows_Sticky_Notes",
        "default": True,
        "paths": {
            "windows": "%LOCALAPPDATA%\\Packages\\Microsoft.MicrosoftStickyNotes_8wekyb3d8bbwe\\LocalState",
        },
        "exclude": [],
    },
    {
        "id": "telegram",
        "category": "apps",
        "name": "Telegram Desktop (сессия tdata)",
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
        "category": "apps",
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
        "category": "apps",
        "name": "Mozilla Thunderbird (почта)",
        "bundle_path": "05_Apps/Thunderbird",
        "default": False,
        "paths": {"windows": "%APPDATA%\\Thunderbird", "darwin": "~/Library/Thunderbird", "linux": "~/.thunderbird"},
        "exclude": ["cache2", "startupCache"],
    },
    {
        "id": "obs",
        "category": "apps",
        "name": "OBS Studio (сцены и профили)",
        "bundle_path": "05_Apps/OBS_Studio",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\obs-studio",
            "darwin": "~/Library/Application Support/obs-studio",
            "linux": "~/.config/obs-studio",
        },
        "exclude": ["logs", "crashes", "profiler_data"],
    },
    {
        "id": "dbeaver",
        "category": "apps",
        "name": "DBeaver (подключения к БД)",
        "bundle_path": "05_Apps/DBeaver",
        "default": False,
        "paths": {
            "windows": "%APPDATA%\\DBeaverData\\workspace6",
            "darwin": "~/Library/DBeaverData/workspace6",
            "linux": "~/.local/share/DBeaverData/workspace6",
        },
        "exclude": [".metadata/.plugins/org.eclipse.core.resources/.history"],
    },
    {
        "id": "filezilla",
        "category": "apps",
        "name": "FileZilla (менеджер сайтов)",
        "bundle_path": "05_Apps/FileZilla",
        "default": False,
        "paths": {"windows": "%APPDATA%\\FileZilla", "darwin": "~/.config/filezilla", "linux": "~/.config/filezilla"},
        "exclude": [],
    },
    {
        "id": "steam_userdata",
        "category": "apps",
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
        "category": "apps",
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
]

CATALOG_BY_ID = {item["id"]: item for item in CATALOG}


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
        raise ValueError("Файл не является корректным архивом .kovcheg")
    salt = blob[8:24]
    nonce = blob[24:40]
    expected_mac = blob[40:72]
    ciphertext = blob[72:]
    enc_key, mac_key = _derive_keys(password, salt)
    actual_mac = hmac.new(mac_key, MAGIC_HEADER + salt + nonce + ciphertext, hashlib.sha256).digest()
    if not hmac.compare_digest(expected_mac, actual_mac):
        raise ValueError("Неверный пароль или повреждённый архив")
    dst_path.write_bytes(_xor_keystream(enc_key, nonce, ciphertext))


def expand_src(raw: str) -> Path:
    return Path(os.path.expanduser(os.path.expandvars(raw)))


def expand_dst(raw: str, entry_id: str | None = None) -> Path:
    sys_name = platform.system().lower()
    sys_key = sys_name if sys_name in ("windows", "darwin", "linux") else "linux"
    if entry_id and entry_id in CATALOG_BY_ID:
        native_path = CATALOG_BY_ID[entry_id]["paths"].get(sys_key)
        if native_path:
            return expand_src(native_path)
    expanded = raw
    if sys_key == "windows":
        expanded = os.path.expandvars(expanded)
        if expanded.startswith("~/") or expanded == "~":
            expanded = str(Path.home() / expanded[2:])
    else:
        home = str(Path.home())
        expanded = expanded.replace("%USERPROFILE%", home)
        if sys_key == "darwin":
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


def _run_quiet(cmd: list[str], timeout: int = 25) -> subprocess.CompletedProcess:
    kwargs: dict = {
        "capture_output": True,
        "text": True,
        "encoding": "utf-8",
        "errors": "ignore",
        "check": False,
        "timeout": timeout,
    }
    if platform.system().lower() == "windows":
        kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
    try:
        return subprocess.run(cmd, **kwargs)
    except Exception:
        return subprocess.CompletedProcess(cmd, returncode=1, stdout="", stderr="")


def _format_size(num_bytes: int) -> str:
    if num_bytes <= 0:
        return "0 Б"
    units = ("Б", "КБ", "МБ", "ГБ")
    val = float(num_bytes)
    idx = 0
    while val >= 1024.0 and idx < len(units) - 1:
        val /= 1024.0
        idx += 1
    return f"{val:.0f} {units[idx]}" if idx == 0 else f"{val:.1f} {units[idx]}"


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
        for root in (Path("/Applications"), Path.home() / "Applications"):
            if not root.exists():
                continue
            for app_dir in list(root.glob("*.app")) + list(root.glob("Utilities/*.app")):
                app_name, app_ver = app_dir.stem, ""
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
                res = _run_quiet(["brew", "list", flag])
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
                in_entry, name_val, comment_val, no_display = False, "", "", False
                for line in raw.splitlines():
                    s = line.strip()
                    if s.startswith("["):
                        in_entry = s == "[Desktop Entry]"
                        continue
                    if not in_entry or "=" not in s:
                        continue
                    k, v = s.split("=", 1)
                    if k in ("NoDisplay", "Hidden") and v.lower() == "true":
                        no_display = True
                    elif k == "Name" and not name_val:
                        name_val = v.strip()
                    elif k == "Comment" and not comment_val:
                        comment_val = v.strip()
                if name_val and not no_display:
                    add_app(name_val, "", comment_val, "Desktop App")
        if shutil.which("flatpak"):
            res = _run_quiet(["flatpak", "list", "--app", "--columns=name,version"])
            for line in res.stdout.splitlines():
                parts = [p.strip() for p in line.split("\t") if p.strip()]
                if parts:
                    add_app(parts[0], parts[1] if len(parts) > 1 else "", "", "Flatpak")
        if shutil.which("snap"):
            res = _run_quiet(["snap", "list"])
            for idx, line in enumerate(res.stdout.splitlines()):
                if idx == 0 or not line.strip():
                    continue
                cols = line.split()
                if cols:
                    add_app(cols[0], cols[1] if len(cols) > 1 else "", "", "Snap")

    return sorted(apps_by_key.values(), key=lambda x: x["name"].lower())


def export_human_apps_report(bundle_dir: Path) -> tuple[list[str], list[dict]]:
    pkg_dir = bundle_dir / "06_System_Packages"
    pkg_dir.mkdir(parents=True, exist_ok=True)
    apps = collect_human_apps()
    created_at = datetime.now().strftime("%Y-%m-%d %H:%M")
    host = socket.gethostname()
    os_label = f"{platform.system()} {platform.release()}"

    payload = {
        "schema_version": APP_VERSION,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "hostname": host,
        "source_os": os_label,
        "total_apps": len(apps),
        "apps": apps,
    }
    (pkg_dir / "installed_apps.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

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
    (pkg_dir / "МОИ_ПРОГРАММЫ.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")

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
<html lang="ru" data-theme="light"><head><meta charset="utf-8"><title>Мои программы — {html.escape(host)}</title>
<style>
  :root,[data-theme="light"]{{--bg:#ffffff;--elev:#f2f2f2;--ink:#050505;--body:#171717;--muted:#696969;--soft:#c9c9c9;}}
  [data-theme="dark"]{{--bg:#050505;--elev:#0a110b;--ink:#00ff41;--body:#e5f5e9;--muted:#6b9e78;--soft:#1a3d24;}}
  *{{box-sizing:border-box;border-radius:0;box-shadow:none;}}
  body{{font-family:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace;background:var(--bg);background-image:linear-gradient(to right,color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px),linear-gradient(to bottom,color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px);background-size:32px 32px;color:var(--body);max-width:960px;margin:28px auto;padding:0 16px;letter-spacing:-.02em;}}
  .head{{background:var(--bg);border:1px solid var(--ink);padding:20px;margin-bottom:16px;}}
  .top{{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px;}}
  h1{{margin:0;font-size:20px;color:var(--ink);font-weight:800;letter-spacing:-.05em;}}
  .tbtn{{border:1px solid var(--ink);background:var(--bg);color:var(--ink);padding:6px 10px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;}}
  .tbtn:hover{{background:var(--ink);color:var(--bg);}}
  .sub{{color:var(--muted);font-size:12px;margin:0 0 14px;}}
  .bar{{display:flex;gap:12px;align-items:center;flex-wrap:wrap;}}
  input[type=search]{{flex:1;min-width:220px;padding:8px 12px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);font:inherit;font-size:13px;}}
  .stat{{font-size:12px;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums;}}
  .list{{background:var(--bg);border:1px solid var(--ink);}}
  .row{{display:grid;grid-template-columns:24px 1fr 120px 200px;gap:10px;align-items:center;padding:10px 16px;border-bottom:1px solid var(--soft);cursor:pointer;font-size:12px;}}
  .row:hover{{background:var(--elev);}}
  .row.done .name{{text-decoration:line-through;color:var(--muted);}}
  .name{{font-weight:700;color:var(--ink);}}
  .meta{{color:var(--muted);font-size:11px;text-align:right;font-variant-numeric:tabular-nums;}}
  .pub{{color:var(--muted);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}}
</style></head><body>
<div class="head">
  <div class="top"><h1>Чек-лист программ · {html.escape(host)}</h1><button class="tbtn" id="th">◑ Матрица</button></div>
  <p class="sub">Собрано: {html.escape(created_at)} · ОС: {html.escape(os_label)} · Ковчег {APP_VERSION} · 100% оффлайн</p>
  <div class="bar"><input id="q" type="search" placeholder="Поиск программы..."><span class="stat" id="stat">Отмечено: 0 из {len(apps)}</span></div>
</div>
<div class="list">{''.join(rows_html)}</div>
<script>
const root=document.documentElement,tbtn=document.getElementById('th');
function syncTheme(){{tbtn.textContent=root.dataset.theme==='dark'?'◐ Светлая':'◑ Матрица';}}
root.dataset.theme=localStorage.getItem('kovcheg_html_theme')||'light';syncTheme();
tbtn.addEventListener('click',()=>{{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';localStorage.setItem('kovcheg_html_theme',root.dataset.theme);syncTheme();}});
const key='kovcheg_apps_{html.escape(host)}_{len(apps)}',saved=JSON.parse(localStorage.getItem(key)||'{{}}'),boxes=[...document.querySelectorAll('input[type=checkbox]')];
function upd(){{let d=0;boxes.forEach(b=>{{b.closest('.row').classList.toggle('done',b.checked);if(b.checked)d++;}});document.getElementById('stat').textContent='Отмечено: '+d+' из '+boxes.length;}}
boxes.forEach(b=>{{b.checked=!!saved[b.dataset.idx];b.addEventListener('change',()=>{{saved[b.dataset.idx]=b.checked;localStorage.setItem(key,JSON.stringify(saved));upd();}});}});
document.getElementById('q').addEventListener('input',e=>{{const v=e.target.value.trim().toLowerCase();document.querySelectorAll('.row').forEach(r=>{{r.style.display=!v||r.dataset.name.includes(v)?'grid':'none';}});}});
upd();
</script></body></html>"""
    (pkg_dir / "МОИ_ПРОГРАММЫ.html").write_text(html_doc, encoding="utf-8")

    return [
        "06_System_Packages/МОИ_ПРОГРАММЫ.txt",
        "06_System_Packages/МОИ_ПРОГРАММЫ.html",
        "06_System_Packages/installed_apps.json",
    ], apps


def compare_installed_apps(old_apps: list[dict]) -> tuple[list[dict], list[dict]]:
    current_apps = collect_human_apps()
    current_keys = {_normalize_app_name(a["name"]) for a in current_apps if _normalize_app_name(a["name"])}
    current_raw = {a["name"].lower().strip() for a in current_apps}
    missing, installed = [], []
    for app in old_apps:
        raw = (app.get("name") or "").lower().strip()
        norm = _normalize_app_name(app.get("name") or "")
        if raw in current_raw or (norm and norm in current_keys):
            installed.append(app)
        else:
            missing.append(app)
    return missing, installed


# --- v2.0: Readable Cross-OS Browser Bookmarks & Top History Exporter ---

def _extract_chromium_bookmarks(node: dict, folder_path: str, browser_label: str, out: list[dict]) -> None:
    ntype = node.get("type")
    if ntype == "url":
        url = node.get("url", "")
        name = node.get("name") or url
        if url.startswith(("http://", "https://")):
            out.append({"browser": browser_label, "folder": folder_path, "title": name, "url": url})
    elif "children" in node:
        sub = f"{folder_path} / {node.get('name', '')}".strip(" /")
        for child in node.get("children", []):
            _extract_chromium_bookmarks(child, sub, browser_label, out)


def export_browser_treasures(bundle_dir: Path) -> list[str]:
    """Parses bookmarks & top history across installed Chromium and Firefox/Zen browsers into universal HTML."""
    sys_key = platform.system().lower()
    if sys_key not in ("windows", "darwin", "linux"):
        sys_key = "linux"

    chromium_ids = ("chrome", "yandex", "edge", "brave", "opera", "vivaldi")
    firefox_ids = ("firefox", "zen_browser")

    bookmarks: list[dict] = []
    history_rows: list[dict] = []

    for cid in chromium_ids:
        item = CATALOG_BY_ID.get(cid)
        if not item or sys_key not in item["paths"]:
            continue
        root = expand_src(item["paths"][sys_key])
        if not root.exists():
            continue
        profile_dirs = [p for p in [root, root / "Default"] if p.exists()]
        profile_dirs.extend([p for p in root.glob("Profile *") if p.is_dir()])
        seen_profiles: set[Path] = set()
        for pdir in profile_dirs:
            rp = pdir.resolve()
            if rp in seen_profiles:
                continue
            seen_profiles.add(rp)
            label = f"{item['name'].split(' (')[0]} ({pdir.name})"
            bm_file = pdir / "Bookmarks"
            if bm_file.is_file():
                try:
                    data = json.loads(bm_file.read_text(encoding="utf-8", errors="ignore"))
                    for _, rnode in (data.get("roots") or {}).items():
                        if isinstance(rnode, dict):
                            _extract_chromium_bookmarks(rnode, "", label, bookmarks)
                except Exception:
                    pass
            hist_file = pdir / "History"
            if hist_file.is_file():
                try:
                    with tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite") as tf:
                        tmp_db = Path(tf.name)
                    shutil.copy2(hist_file, tmp_db)
                    conn = sqlite3.connect(str(tmp_db))
                    cur = conn.cursor()
                    for url, title, visits in cur.execute(
                        "SELECT url, title, visit_count FROM urls WHERE url LIKE 'http%' ORDER BY visit_count DESC, last_visit_time DESC LIMIT 120"
                    ):
                        history_rows.append({"browser": label, "url": url, "title": title or url, "visits": int(visits or 0)})
                    conn.close()
                    tmp_db.unlink(missing_ok=True)
                except Exception:
                    pass

    for fid in firefox_ids:
        item = CATALOG_BY_ID.get(fid)
        if not item or sys_key not in item["paths"]:
            continue
        root = expand_src(item["paths"][sys_key])
        if not root.exists():
            continue
        for places in list(root.glob("**/places.sqlite"))[:4]:
            label = f"{item['name'].split(' (')[0]} ({places.parent.name})"
            try:
                with tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite") as tf:
                    tmp_db = Path(tf.name)
                shutil.copy2(places, tmp_db)
                conn = sqlite3.connect(str(tmp_db))
                cur = conn.cursor()
                for title, url in cur.execute(
                    "SELECT COALESCE(b.title, p.title, p.url), p.url FROM moz_bookmarks b JOIN moz_places p ON b.fk = p.id WHERE p.url LIKE 'http%' LIMIT 1500"
                ):
                    bookmarks.append({"browser": label, "folder": label, "title": title or url, "url": url})
                for url, title, visits in cur.execute(
                    "SELECT url, title, visit_count FROM moz_places WHERE url LIKE 'http%' ORDER BY visit_count DESC LIMIT 120"
                ):
                    history_rows.append({"browser": label, "url": url, "title": title or url, "visits": int(visits or 0)})
                conn.close()
                tmp_db.unlink(missing_ok=True)
            except Exception:
                pass

    if not bookmarks and not history_rows:
        return []

    out_dir = bundle_dir / "02_Browsers"
    out_dir.mkdir(parents=True, exist_ok=True)
    exported: list[str] = []

    if bookmarks:
        seen_urls: set[tuple[str, str]] = set()
        unique_bm = []
        for bm in bookmarks:
            key = (bm["browser"], bm["url"])
            if key not in seen_urls:
                seen_urls.add(key)
                unique_bm.append(bm)
        # Standard Netscape Bookmark Format (imports into Chrome, Firefox, Brave, Vivaldi, Edge on Linux!)
        by_browser: dict[str, list[dict]] = {}
        for bm in unique_bm:
            by_browser.setdefault(bm["browser"], []).append(bm)
        parts = [
            "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
            '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
            f"<TITLE>Все закладки (Ковчег {APP_VERSION})</TITLE>",
            "<H1>Закладки из всех браузеров (импортируйте в любой браузер на Linux/Windows/macOS)</H1>",
            "<DL><p>",
        ]
        for bname, items in by_browser.items():
            parts.append(f"  <DT><H3>{html.escape(bname)}</H3>")
            parts.append("  <DL><p>")
            for bm in items:
                parts.append(f'    <DT><A HREF="{html.escape(bm["url"])}">{html.escape(bm["title"])}</A>')
            parts.append("  </DL><p>")
        parts.append("</DL><p>")
        (out_dir / "ВСЕ_ЗАКЛАДКИ.html").write_text("\n".join(parts) + "\n", encoding="utf-8")
        exported.append("02_Browsers/ВСЕ_ЗАКЛАДКИ.html")

    if history_rows:
        history_rows.sort(key=lambda x: x["visits"], reverse=True)
        dedup_hist = []
        seen_h: set[str] = set()
        for row in history_rows:
            if row["url"] not in seen_h:
                seen_h.add(row["url"])
                dedup_hist.append(row)
        rows_markup = "".join(
            f'<a class="r" data-s="{html.escape((r["title"] + " " + r["url"]).lower())}" href="{html.escape(r["url"])}" target="_blank">'
            f'<span class="t">{html.escape(r["title"])}</span><span class="u">{html.escape(r["url"])}</span>'
            f'<span class="b">{html.escape(r["browser"])} · {r["visits"]} визитов</span></a>'
            for r in dedup_hist[:500]
        )
        hist_html = f"""<!doctype html><html lang="ru" data-theme="light"><head><meta charset="utf-8"><title>Частые сайты и история (Ковчег {APP_VERSION})</title>
<style>:root,[data-theme="light"]{{--bg:#ffffff;--elev:#f2f2f2;--ink:#050505;--body:#171717;--muted:#696969;--soft:#c9c9c9;}}
[data-theme="dark"]{{--bg:#050505;--elev:#0a110b;--ink:#00ff41;--body:#e5f5e9;--muted:#6b9e78;--soft:#1a3d24;}}
*{{box-sizing:border-box;border-radius:0;}}
body{{font-family:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace;background:var(--bg);background-image:linear-gradient(to right,color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px),linear-gradient(to bottom,color-mix(in srgb,var(--ink) 6%,transparent) 1px,transparent 1px);background-size:32px 32px;color:var(--body);max-width:960px;margin:28px auto;padding:0 16px;letter-spacing:-.02em;}}
.card{{background:var(--bg);border:1px solid var(--ink);padding:18px;margin-bottom:14px;}}
.top{{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px;}}
.tbtn{{border:1px solid var(--ink);background:var(--bg);color:var(--ink);padding:6px 10px;font:inherit;font-size:12px;font-weight:700;cursor:pointer;}}
.tbtn:hover{{background:var(--ink);color:var(--bg);}}
input{{width:100%;max-width:420px;padding:8px 12px;border:1px solid var(--ink);background:var(--bg);color:var(--ink);font:inherit;font-size:13px;}}
.r{{display:block;padding:10px 14px;border-bottom:1px solid var(--soft);text-decoration:none;color:inherit;}}
.r:hover{{background:var(--ink);color:var(--bg);}}.r:hover *{{color:var(--bg);}}
.t{{display:block;font-weight:700;font-size:13px;color:var(--ink);}}.u{{display:block;font-size:11px;color:var(--muted);word-break:break-all;margin-top:2px;}}
.b{{display:block;font-size:11px;color:var(--muted);margin-top:2px;}}</style></head><body>
<div class="card"><div class="top"><h2 style="margin:0;font-size:18px;color:var(--ink)">Топ посещаемых сайтов ({len(dedup_hist[:500])})</h2><button class="tbtn" id="th">◑ Матрица</button></div>
<input id="q" type="search" placeholder="Найти сайт, нейросеть или сервис..."></div>
<div class="card" style="padding:0">{rows_markup}</div>
<script>const root=document.documentElement,tbtn=document.getElementById('th');function syncTheme(){{tbtn.textContent=root.dataset.theme==='dark'?'◐ Светлая':'◑ Матрица';}}
root.dataset.theme=localStorage.getItem('kovcheg_html_theme')||'light';syncTheme();
tbtn.addEventListener('click',()=>{{root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';localStorage.setItem('kovcheg_html_theme',root.dataset.theme);syncTheme();}});
document.getElementById('q').addEventListener('input',e=>{{const v=e.target.value.trim().toLowerCase();document.querySelectorAll('.r').forEach(r=>r.style.display=!v||r.dataset.s.includes(v)?'block':'none');}});</script></body></html>"""
        (out_dir / "ИСТОРИЯ_И_САЙТЫ.html").write_text(hist_html, encoding="utf-8")
        exported.append("02_Browsers/ИСТОРИЯ_И_САЙТЫ.html")

    return exported


# --- v2.0: Hidden OS Treasures (Wi-Fi passwords, ENV vars, Windows Sticky Notes, Linux /etc snapshot) ---

def export_hidden_treasures(bundle_dir: Path) -> list[str]:
    sys_name = platform.system().lower()
    exported: list[str] = []

    # 1. User Environment Variables (saves API keys, custom PATH, etc.)
    keys_dir = bundle_dir / "03_Keys_And_Shell"
    keys_dir.mkdir(parents=True, exist_ok=True)
    env_lines = [
        f"ПЕРЕМЕННЫЕ СРЕДЫ ПОЛЬЗОВАТЕЛЯ — {socket.gethostname()} ({platform.system()})",
        f"Дата: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
        "=" * 72,
        "",
    ]
    if sys_name == "windows":
        try:
            import winreg  # type: ignore

            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Environment") as key:
                count = winreg.QueryInfoKey(key)[1]
                for i in range(count):
                    k, v, _ = winreg.EnumValue(key, i)
                    env_lines.append(f"{k}={v}")
        except Exception:
            for k in sorted(os.environ):
                env_lines.append(f"{k}={os.environ[k]}")
    else:
        for k in sorted(os.environ):
            env_lines.append(f"{k}={os.environ[k]}")
    (keys_dir / "ПЕРЕМЕННЫЕ_СРЕДЫ.txt").write_text("\n".join(env_lines) + "\n", encoding="utf-8")
    exported.append("03_Keys_And_Shell/ПЕРЕМЕННЫЕ_СРЕДЫ.txt")

    # 2. Windows-specific: Wi-Fi Passwords + Sticky Notes plain text
    if sys_name == "windows":
        if shutil.which("netsh"):
            res = _run_quiet(["netsh", "wlan", "show", "profiles"])
            profiles = re.findall(r":\s*(.+)$", res.stdout, flags=re.MULTILINE)
            wifi_lines = ["СОХРАНЁННЫЕ СЕТИ WI-FI И ПАРОЛИ (Windows)", "=" * 60, ""]
            found_any = False
            for prof in profiles:
                pname = prof.strip()
                if not pname or pname.lower().startswith(("profiles on", "профили")):
                    continue
                det = _run_quiet(["netsh", "wlan", "show", "profile", f"name={pname}", "key=clear"])
                pwd_match = re.search(r"(?:Key Content|Содержимое ключа)\s*:\s*(.+)", det.stdout)
                pwd = pwd_match.group(1).strip() if pwd_match else "(открытая сеть или недоступно)"
                wifi_lines.append(f"SSID: {pname}  |  Пароль: {pwd}")
                found_any = True
            if found_any:
                (keys_dir / "WIFI_ПАРОЛИ.txt").write_text("\n".join(wifi_lines) + "\n", encoding="utf-8")
                exported.append("03_Keys_And_Shell/WIFI_ПАРОЛИ.txt")

        plum = expand_src(r"%LOCALAPPDATA%\Packages\Microsoft.MicrosoftStickyNotes_8wekyb3d8bbwe\LocalState\plum.sqlite")
        if plum.is_file():
            try:
                with tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite") as tf:
                    tmp_db = Path(tf.name)
                shutil.copy2(plum, tmp_db)
                conn = sqlite3.connect(str(tmp_db))
                cur = conn.cursor()
                notes_out = ["ЗАПИСКИ WINDOWS (Sticky Notes)", "=" * 60, ""]
                idx = 0
                for (text,) in cur.execute("SELECT Text FROM Note WHERE Text IS NOT NULL ORDER BY UpdatedAt DESC"):
                    cleaned = re.sub(r"\\id=[0-9a-fA-F-]+\s*", "", str(text)).strip()
                    if cleaned:
                        idx += 1
                        notes_out.append(f"--- Записка #{idx} ---")
                        notes_out.append(cleaned)
                        notes_out.append("")
                conn.close()
                tmp_db.unlink(missing_ok=True)
                if idx > 0:
                    apps_dir = bundle_dir / "05_Apps"
                    apps_dir.mkdir(parents=True, exist_ok=True)
                    (apps_dir / "ЗАПИСКИ_WINDOWS.txt").write_text("\n".join(notes_out), encoding="utf-8")
                    exported.append("05_Apps/ЗАПИСКИ_WINDOWS.txt")
            except Exception:
                pass

    # 3. Linux-specific: Readable /etc & system config snapshot + extra shell histories
    elif sys_name == "linux":
        pkg_dir = bundle_dir / "06_System_Packages"
        pkg_dir.mkdir(parents=True, exist_ok=True)
        snap = [f"СНИМОК СИСТЕМЫ LINUX — {socket.gethostname()}", "=" * 72, ""]
        for title, path_str in [
            ("OS Release (/etc/os-release)", "/etc/os-release"),
            ("Точки монтирования (/etc/fstab)", "/etc/fstab"),
            ("Локальные хосты (/etc/hosts)", "/etc/hosts"),
            ("Системный crontab (/etc/crontab)", "/etc/crontab"),
        ]:
            p = Path(path_str)
            if p.is_file():
                try:
                    snap.append(f"### {title}")
                    snap.append(p.read_text(encoding="utf-8", errors="ignore").strip())
                    snap.append("")
                except OSError:
                    pass
        sysd = Path("/etc/systemd/system")
        if sysd.is_dir():
            svcs = sorted(x.name for x in sysd.glob("*.service"))
            if svcs:
                snap.append("### Пользовательские сервисы (/etc/systemd/system)")
                snap.extend(f"  - {s}" for s in svcs)
                snap.append("")
        (pkg_dir / "linux_system_snapshot.txt").write_text("\n".join(snap) + "\n", encoding="utf-8")
        exported.append("06_System_Packages/linux_system_snapshot.txt")

        # Also copy zsh/fish history if user uses them alongside bash
        hist_dir = keys_dir / "shell_history"
        hist_dir.mkdir(parents=True, exist_ok=True)
        for hname in (".zsh_history", ".local/share/fish/fish_history"):
            hp = Path.home() / hname
            if hp.is_file():
                try:
                    shutil.copy2(hp, hist_dir / hp.name)
                except OSError:
                    pass

    return exported


# --- v2.0: Smart Project & AI Workspace Radar ---

PROJECT_MARKERS = {
    ".git",
    "package.json",
    "pyproject.toml",
    "requirements.txt",
    "Cargo.toml",
    "go.mod",
    "AGENTS.md",
    "CLAUDE.md",
    ".cursorrules",
    "docker-compose.yml",
    "docker-compose.yaml",
    "Makefile",
    "composer.json",
}

SKIP_SCAN_DIRS = {
    "node_modules",
    ".git",
    "__pycache__",
    ".venv",
    "venv",
    "dist",
    "build",
    "target",
    "Windows",
    "Program Files",
    "Program Files (x86)",
    "ProgramData",
    "$Recycle.Bin",
    "System Volume Information",
    "AppData",
    "Library",
    ".cache",
    ".local",
    ".npm",
    ".cargo",
    ".rustup",
    "Kovcheg_Backups",
}


def _extract_ide_recent_folders() -> list[Path]:
    """Reads recent workspace paths from Cursor / VS Code storage.json & state.vscdb."""
    found: list[Path] = []
    sys_key = platform.system().lower()
    if sys_key == "windows":
        bases = [expand_src(r"%APPDATA%\Cursor\User\globalStorage"), expand_src(r"%APPDATA%\Code\User\globalStorage")]
    elif sys_key == "darwin":
        bases = [
            Path.home() / "Library/Application Support/Cursor/User/globalStorage",
            Path.home() / "Library/Application Support/Code/User/globalStorage",
        ]
    else:
        bases = [Path.home() / ".config/Cursor/User/globalStorage", Path.home() / ".config/Code/User/globalStorage"]

    def _uri_to_path(uri: str) -> Path | None:
        if not uri or not uri.startswith("file://"):
            return None
        parsed = urllib.parse.urlparse(uri)
        raw = urllib.parse.unquote(parsed.path)
        if platform.system().lower() == "windows" and raw.startswith("/") and len(raw) > 2 and raw[2] == ":":
            raw = raw[1:]
        p = Path(raw)
        return p if p.is_dir() else None

    for base in bases:
        sjson = base / "storage.json"
        if sjson.is_file():
            try:
                raw = sjson.read_text(encoding="utf-8", errors="ignore")
                for uri in re.findall(r'"file://[^"]+"', raw):
                    p = _uri_to_path(uri.strip('"'))
                    if p:
                        found.append(p)
            except OSError:
                pass
        vscdb = base / "state.vscdb"
        if vscdb.is_file():
            try:
                with tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite") as tf:
                    tmp_db = Path(tf.name)
                shutil.copy2(vscdb, tmp_db)
                conn = sqlite3.connect(str(tmp_db))
                cur = conn.cursor()
                for (val,) in cur.execute("SELECT value FROM ItemTable WHERE key = 'history.recentlyOpenedPathsList'"):
                    for uri in re.findall(r'"file://[^"]+"', str(val)):
                        p = _uri_to_path(uri.strip('"'))
                        if p:
                            found.append(p)
                conn.close()
                tmp_db.unlink(missing_ok=True)
            except Exception:
                pass

    return found


def _quick_project_stats(proj_dir: Path) -> tuple[int, bool, bool]:
    """Estimates clean source size (excluding node_modules/.venv/target), checks .env and git status."""
    total_size = 0
    has_env = False
    file_budget = 600
    for root, dirs, files in os.walk(proj_dir, followlinks=False):
        dirs[:] = [d for d in dirs if d not in SKIP_SCAN_DIRS and not d.startswith(".git")]
        for fn in files:
            if fn == ".env" or fn.startswith(".env."):
                has_env = True
            file_budget -= 1
            if file_budget <= 0:
                break
            try:
                total_size += (Path(root) / fn).stat().st_size
            except OSError:
                pass
        if file_budget <= 0:
            break

    git_dirty = False
    if (proj_dir / ".git").exists() and shutil.which("git"):
        res = _run_quiet(["git", "-C", str(proj_dir), "status", "--porcelain"], timeout=3)
        git_dirty = bool(res.stdout.strip())

    return total_size, has_env, git_dirty


def discover_user_projects(extra_roots: list[str] | None = None, max_projects: int = 80) -> list[dict]:
    """Finds user coding/AI projects from Cursor, VS Code, Codex, and common user/drive folders."""
    candidates: list[Path] = _extract_ide_recent_folders()
    home = Path.home()
    scan_roots = [
        home / "Projects",
        home / "projects",
        home / "Dev",
        home / "dev",
        home / "Code",
        home / "code",
        home / "Work",
        home / "work",
        home / "Workspace",
        home / "workspace",
        home / "GitHub",
        home / "github",
        home / "Repos",
        home / "repos",
        home / "src",
        home / "source" / "repos",
        home / "Desktop",
        home / "Documents",
    ]
    if platform.system().lower() == "windows":
        for drv in ("C:", "D:", "E:"):
            for sub in ("Projects", "Dev", "Code", "Work", "Repos", "GitHub", "Workspace"):
                scan_roots.append(Path(f"{drv}\\{sub}"))
    extra_resolved: set[Path] = set()
    if extra_roots:
        for r in extra_roots:
            ep = Path(r).expanduser()
            scan_roots.append(ep)
            try:
                extra_resolved.add(ep.resolve())
            except OSError:
                pass

    results_by_path: dict[str, dict] = {}

    def inspect_candidate(p: Path, source_hint: str) -> None:
        if len(results_by_path) >= max_projects:
            return
        try:
            rp = p.resolve()
        except OSError:
            return
        key = str(rp)
        if key in results_by_path or not rp.is_dir() or is_kovcheg_bundle_dir(rp):
            return
        if rp.name in SKIP_SCAN_DIRS or rp == home:
            return
        try:
            names = {entry.name for entry in rp.iterdir()}
        except OSError:
            return
        markers = sorted(names & PROJECT_MARKERS)
        if not markers and source_hint != "ide":
            return
        sz, has_env, git_dirty = _quick_project_stats(rp)
        results_by_path[key] = {
            "name": rp.name,
            "path": key,
            "markers": markers or ["Cursor / VS Code workspace"],
            "has_env": has_env,
            "git_dirty": git_dirty,
            "size_bytes": sz,
            "source": source_hint,
        }

    for cand in candidates:
        inspect_candidate(cand, "ide")

    for root in scan_roots:
        if not root.is_dir():
            continue
        try:
            root_resolved = root.resolve()
        except OSError:
            continue
        if root_resolved in extra_resolved:
            try:
                if {e.name for e in root_resolved.iterdir()} & PROJECT_MARKERS:
                    inspect_candidate(root_resolved, "disk")
                    continue
            except OSError:
                pass
        base_depth = len(root_resolved.parts)
        for cur_root, dirs, _ in os.walk(root_resolved, followlinks=False):
            if len(results_by_path) >= max_projects:
                break
            cp = Path(cur_root)
            depth = len(cp.parts) - base_depth
            if depth > 2:
                dirs[:] = []
                continue
            dirs[:] = [d for d in dirs if d not in SKIP_SCAN_DIRS and not is_kovcheg_bundle_dir(cp / d)]
            if cp != root_resolved:
                try:
                    names = {e.name for e in cp.iterdir()}
                except OSError:
                    continue
                if names & PROJECT_MARKERS:
                    inspect_candidate(cp, "disk")
                    dirs[:] = []  # Don't descend inside an already-detected project

    return sorted(results_by_path.values(), key=lambda x: (not x["git_dirty"], not x["has_env"], x["name"].lower()))


# --- v2.0: Offline Time-Capsule Portal (ОТКРЫТЬ_АРХИВ.html) ---

def export_time_capsule_portal(
    bundle_dir: Path,
    manifest: dict,
    apps: list[dict],
    projects: list[dict],
) -> str:
    host = html.escape(str(manifest.get("hostname", "ПК")))
    src_os = html.escape(str(manifest.get("source_os", "")))
    created = datetime.now().strftime("%Y-%m-%d %H:%M")
    total_files = int(manifest.get("total_files", 0))
    total_size = _format_size(int(manifest.get("total_size_bytes", 0)))

    quick_links = []
    for rel, title, desc in [
        ("02_Browsers/ВСЕ_ЗАКЛАДКИ.html", "Все закладки браузеров", "Импортируется в любой браузер на Linux/Windows"),
        ("02_Browsers/ИСТОРИЯ_И_САЙТЫ.html", "Частые сайты и история", "Поиск по посещённым сервисам и нейросетям"),
        ("06_System_Packages/МОИ_ПРОГРАММЫ.html", "Чек-лист программ", f"Всего программ: {len(apps)} — отмечайте галочками"),
        ("05_Apps/ЗАПИСКИ_WINDOWS.txt", "Записки Windows (Sticky Notes)", "Все тексты со стикеров Windows"),
        ("03_Keys_And_Shell/WIFI_ПАРОЛИ.txt", "Пароли Wi-Fi", "Сохранённые сети и ключи доступа"),
        ("03_Keys_And_Shell/ПЕРЕМЕННЫЕ_СРЕДЫ.txt", "Переменные среды (ENV)", "PATH, токены и пользовательские переменные"),
        ("06_System_Packages/linux_system_snapshot.txt", "Снимок Linux (/etc, fstab, systemd)", "Системные конфиги старого Linux"),
    ]:
        if (bundle_dir / rel).exists():
            quick_links.append(
                f'<a class="qcard" href="{html.escape(rel)}" target="_blank">'
                f'<div class="qt">{html.escape(title)}</div><div class="qd">{html.escape(desc)}</div></a>'
            )

    entries_rows = []
    for e in manifest.get("entries", []):
        if e.get("status") != "collected":
            continue
        nm = html.escape(str(e.get("name", "")))
        bp = html.escape(str(e.get("bundle_path", "")))
        fc = int(e.get("files_copied", 0))
        sz = _format_size(int(e.get("bytes_copied", 0)))
        entries_rows.append(
            f'<tr data-s="{nm.lower()} {bp.lower()}"><td><strong>{nm}</strong></td>'
            f'<td><a class="mono" href="{bp}">{bp}</a></td><td class="num">{fc}</td><td class="num">{sz}</td></tr>'
        )

    proj_rows = []
    for p in projects:
        nm = html.escape(str(p.get("name", "")))
        pt = html.escape(str(p.get("path", "")))
        mk = html.escape(", ".join(p.get("markers", [])))
        flags = []
        if p.get("has_env"):
            flags.append(".env")
        if p.get("git_dirty"):
            flags.append("незакоммичено")
        fl_str = " · ".join(flags) if flags else "чисто"
        proj_rows.append(
            f'<tr data-s="{nm.lower()} {pt.lower()} {mk.lower()}"><td><strong>{nm}</strong><div class="sub">{pt}</div></td>'
            f'<td class="mono">{mk}</td><td>{fl_str}</td><td class="num">{_format_size(int(p.get("size_bytes", 0)))}</td></tr>'
        )

    proj_section = (
        f'<div class="card"><h2>Найденные проекты и репозитории ({len(projects)})</h2>'
        f'<table><thead><tr><th>Проект</th><th>Маркеры</th><th>Статус</th><th class="num">Размер</th></tr></thead>'
        f'<tbody>{"".join(proj_rows)}</tbody></table></div>'
        if proj_rows
        else ""
    )

    doc = f"""<!doctype html>
<html lang="ru" data-theme="light"><head><meta charset="utf-8"><title>Архив прошлой жизни — {host}</title>
<style>
  :root,[data-theme="light"] {{ --bg: #ffffff; --elev: #f2f2f2; --ink: #050505; --body: #171717; --muted: #696969; --soft: #c9c9c9; }}
  [data-theme="dark"] {{ --bg: #050505; --elev: #0a110b; --ink: #00ff41; --body: #e5f5e9; --muted: #6b9e78; --soft: #1a3d24; }}
  * {{ box-sizing: border-box; border-radius: 0; box-shadow: none; }}
  body {{ font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace; background: var(--bg); background-image: linear-gradient(to right, color-mix(in srgb, var(--ink) 6%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--ink) 6%, transparent) 1px, transparent 1px); background-size: 32px 32px; color: var(--body); max-width: 1120px; margin: 28px auto; padding: 0 18px 48px; letter-spacing: -.02em; }}
  .hero {{ background: var(--bg); border: 1px solid var(--ink); margin-bottom: 18px; }}
  .hero-bar {{ display: flex; justify-content: space-between; align-items: center; padding: 10px 18px; background: var(--ink); color: var(--bg); font-size: 11px; font-weight: 700; }}
  .hero-body {{ padding: 22px 24px; }}
  .hero h1 {{ margin: 0 0 6px; font-size: 26px; font-weight: 800; color: var(--ink); letter-spacing: -.06em; }}
  .hero p {{ margin: 0; color: var(--muted); font-size: 12px; }}
  .tbtn {{ border: 1px solid var(--bg); background: transparent; color: var(--bg); padding: 4px 10px; font: inherit; font-size: 11px; font-weight: 700; cursor: pointer; }}
  .tbtn:hover {{ background: var(--bg); color: var(--ink); }}
  .kpis {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); border-top: 1px solid var(--ink); }}
  .kpi {{ padding: 14px 18px; border-right: 1px solid var(--ink); }}
  .kpi:last-child {{ border-right: 0; }}
  .kpi .l {{ font-size: 11px; color: var(--muted); }} .kpi .v {{ font-size: 22px; font-weight: 800; color: var(--ink); margin-top: 3px; font-variant-numeric: tabular-nums; }}
  .qgrid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); border-top: 1px solid var(--ink); border-left: 1px solid var(--ink); margin-bottom: 18px; }}
  .qcard {{ display: block; background: var(--bg); border-right: 1px solid var(--ink); border-bottom: 1px solid var(--ink); padding: 14px 16px; text-decoration: none; color: inherit; }}
  .qcard:hover {{ background: var(--ink); color: var(--bg); }}
  .qcard:hover * {{ color: var(--bg); }}
  .qt {{ font-weight: 700; font-size: 13px; color: var(--ink); }} .qd {{ font-size: 11px; color: var(--muted); margin-top: 4px; }}
  .card {{ background: var(--bg); border: 1px solid var(--ink); padding: 18px; margin-bottom: 18px; }}
  .card h2 {{ margin: 0 0 12px; font-size: 15px; font-weight: 800; color: var(--ink); letter-spacing: -.03em; }}
  input[type=search] {{ width: 100%; max-width: 440px; padding: 9px 12px; border: 1px solid var(--ink); background: var(--bg); color: var(--ink); font: inherit; font-size: 12px; margin-bottom: 12px; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 12px; }}
  th, td {{ text-align: left; padding: 9px 10px; border-bottom: 1px solid var(--soft); }}
  th {{ color: var(--muted); font-weight: 700; font-size: 11px; border-bottom: 1px solid var(--ink); background: var(--elev); }}
  tbody tr:hover {{ background: var(--elev); }}
  .mono {{ font-size: 12px; color: var(--ink); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }}
  .sub {{ font-size: 11px; color: var(--muted); }}
  .num {{ text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }}
</style></head><body>
<div class="hero">
  <div class="hero-bar"><span>КОВЧЕГ {APP_VERSION} · ЛОКАЛЬНАЯ КАПСУЛА ВРЕМЕНИ</span><button class="tbtn" id="th">◑ Матрица</button></div>
  <div class="hero-body">
    <h1>Архив системы {host}</h1>
    <p>ОС: {src_os} · Снято: {created} · 100% оффлайн (работает без интернета)</p>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="l">Скопировано файлов</div><div class="v">{total_files:,}</div></div>
    <div class="kpi"><div class="l">Общий объём</div><div class="v">{total_size}</div></div>
    <div class="kpi"><div class="l">Программ в чек-листе</div><div class="v">{len(apps)}</div></div>
    <div class="kpi"><div class="l">Найдено проектов</div><div class="v">{len(projects)}</div></div>
  </div>
</div>
{f'<div class="qgrid">{"".join(quick_links)}</div>' if quick_links else ''}
{proj_section}
<div class="card">
  <h2>Содержимое архива ({len(entries_rows)} разделов)</h2>
  <input id="q" type="search" placeholder="Быстрый поиск по разделам и проектам...">
  <table><thead><tr><th>Раздел</th><th>Папка в архиве</th><th class="num">Файлы</th><th class="num">Размер</th></tr></thead>
  <tbody>{''.join(entries_rows)}</tbody></table>
</div>
<script>
const root = document.documentElement;
const tbtn = document.getElementById('th');
function syncTheme() {{ tbtn.textContent = root.dataset.theme === 'dark' ? '◐ Светлая' : '◑ Матрица'; }}
root.dataset.theme = localStorage.getItem('kovcheg_html_theme') || 'light';
syncTheme();
tbtn.addEventListener('click', () => {{
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('kovcheg_html_theme', root.dataset.theme);
  syncTheme();
}});
document.getElementById('q').addEventListener('input', e => {{
  const v = e.target.value.trim().toLowerCase();
  document.querySelectorAll('tbody tr').forEach(tr => {{ tr.style.display = !v || (tr.dataset.s||'').includes(v) ? '' : 'none'; }});
}});
</script></body></html>"""
    (bundle_dir / "ОТКРЫТЬ_АРХИВ.html").write_text(doc, encoding="utf-8")
    return "ОТКРЫТЬ_АРХИВ.html"


def export_it_snapshots(bundle_dir: Path) -> tuple[list[str], list[dict]]:
    pkg_dir = bundle_dir / "06_System_Packages"
    pkg_dir.mkdir(parents=True, exist_ok=True)
    snaps, apps = export_human_apps_report(bundle_dir)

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
        ("ollama", ["ollama", "list"], bundle_dir / "08_AI_And_Agents" / "ollama_models.txt"),
        ("code", ["code", "--list-extensions"], bundle_dir / "04_IDE_And_Tools" / "vscode_extensions.txt"),
    ]
    for bin_name, cmd, out_path in stdout_dumps:
        if shutil.which(bin_name):
            res = _run_quiet(cmd)
            if res.stdout and res.stdout.strip():
                out_path.parent.mkdir(parents=True, exist_ok=True)
                out_path.write_text(res.stdout, encoding="utf-8")
                snaps.append(str(out_path.relative_to(bundle_dir)).replace("\\", "/"))

    return snaps, apps


def search_vault_archives(vault_root: Path, query: str) -> list[str]:
    """Searches across multiple Kovcheg archives (old Windows + old Linuxes) in one vault folder."""
    q = query.strip().lower()
    hits: list[str] = []
    manifests = list(vault_root.glob("manifest.json")) + list(vault_root.glob("*/manifest.json")) + list(vault_root.glob("*/*/manifest.json"))
    seen: set[Path] = set()
    for mf in manifests:
        rmf = mf.resolve()
        if rmf in seen:
            continue
        seen.add(rmf)
        try:
            data = json.loads(rmf.read_text(encoding="utf-8"))
        except Exception:
            continue
        if not isinstance(data.get("entries"), list):
            continue
        bdir = rmf.parent
        host = f"{data.get('hostname', bdir.name)} ({data.get('source_os', '?')})"
        matches_here: list[str] = []
        for e in data.get("entries", []):
            if e.get("status") != "collected":
                continue
            text = f"{e.get('name', '')} {e.get('bundle_path', '')} {e.get('source_path', '')}".lower()
            if not q or q in text:
                matches_here.append(f"  [Раздел] {e.get('name')} -> {bdir / e.get('bundle_path', '')}")
        for p in data.get("discovered_projects", []):
            text = f"{p.get('name', '')} {p.get('path', '')} {' '.join(p.get('markers', []))}".lower()
            if not q or q in text:
                matches_here.append(f"  [Проект] {p.get('name')} ({p.get('path')})")
        apps_file = bdir / "06_System_Packages" / "installed_apps.json"
        if apps_file.is_file():
            try:
                adata = json.loads(apps_file.read_text(encoding="utf-8"))
                for a in adata.get("apps", []):
                    if q and q in (a.get("name", "") + " " + a.get("publisher", "")).lower():
                        matches_here.append(f"  [Программа] {a.get('name')} {a.get('version', '')}")
            except Exception:
                pass
        if matches_here:
            hits.append(f"=== {host} | {bdir.name} ===")
            hits.extend(matches_here[:60])
            hits.append("")
    return hits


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

        self.theme_pref_file = Path.home() / ".kovcheg_theme"
        self.theme_mode = self._load_theme_pref()
        self.current_page = "collect"
        self._scroll_canvases: list[tk.Canvas] = []
        self._log_boxes: list[scrolledtext.ScrolledText] = []

        title_prefix = f"Ковчег {APP_VERSION} (Classic)" if self.classic else f"Ковчег {APP_VERSION}"
        self.title(f"{title_prefix} — Архив и оффлайн перенос ({platform.system()})")
        self.geometry("940x720" if self.classic else "1140x780")
        self.minsize(820, 620)
        if not self.classic:
            self.configure(bg=self._palette()["bg"])
            self._set_app_icon()

        self.active_catalog = [item for item in CATALOG if self.sys_key in item["paths"]]
        self.exists_cache: dict[str, bool] = {
            item["id"]: expand_src(item["paths"][self.sys_key]).exists() for item in self.active_catalog
        }
        self.custom_entries: list[dict] = []
        self.extra_project_roots: list[str] = []
        self.discovered_projects: list[dict] = []
        self.project_vars: dict[str, tk.BooleanVar] = {}
        self.item_vars: dict[str, tk.BooleanVar] = {}
        self.item_row_widgets: dict[str, tuple[str, str, tk.Widget]] = {}

        self.dest_dir_var = tk.StringVar(value=str(Path.home() / "Kovcheg_Backups"))
        self.bundle_name_var = tk.StringVar(value=f"Kovcheg_{socket.gethostname()}")
        self.max_mb_var = tk.StringVar(value="500")
        self.excludes_var = tk.StringVar(value="*.iso, *.dmg")
        self.make_zip_var = tk.BooleanVar(value=False)
        self.encrypt_var = tk.BooleanVar(value=False)
        self.password_var = tk.StringVar(value="")
        self.only_found_var = tk.BooleanVar(value=False)
        self.search_var = tk.StringVar(value="")
        self.active_cat = "all"
        self.proj_status_var = tk.StringVar(value="Проектов выбрано: 0")

        self.restore_source_var = tk.StringVar(value="")
        self.restore_dry_var = tk.BooleanVar(value=True)
        self.restore_pwd_var = tk.StringVar(value="")

        self.diff_source_var = tk.StringVar(value="")
        self.vault_dir_var = tk.StringVar(value=str(Path.home() / "Kovcheg_Backups"))
        self.vault_query_var = tk.StringVar(value="")

        if not self.classic:
            self._setup_styles()
            self._build_modern_ui()
        else:
            self._build_classic_ui()

    def _load_theme_pref(self) -> str:
        try:
            saved = self.theme_pref_file.read_text(encoding="utf-8").strip().lower()
            if saved in ("light", "dark"):
                return saved
        except OSError:
            pass
        return "light"

    def _save_theme_pref(self) -> None:
        try:
            self.theme_pref_file.write_text(self.theme_mode, encoding="utf-8")
        except OSError:
            pass

    def _palette(self) -> dict[str, str]:
        if self.theme_mode == "dark":
            return {
                "bg": "#050505",
                "elev": "#0a110b",
                "ink": "#00ff41",
                "body": "#e5f5e9",
                "muted": "#6b9e78",
                "soft": "#1a3d24",
                "accent_bg": "#00ff41",
                "accent_fg": "#050505",
                "accent_hover": "#39ff6d",
                "rail_bg": "#050505",
                "rail_fg": "#00ff41",
                "rail_body": "#e5f5e9",
                "rail_muted": "#6b9e78",
                "rail_border": "#00ff41",
                "rail_nav_fg": "#9adba9",
                "rail_nav_hover": "#0d1f12",
                "log_bg": "#050505",
                "log_fg": "#00ff41",
                "icon_fg": "#00ff41",
            }
        return {
            "bg": "#ffffff",
            "elev": "#f2f2f2",
            "ink": "#050505",
            "body": "#171717",
            "muted": "#696969",
            "soft": "#c9c9c9",
            "accent_bg": "#050505",
            "accent_fg": "#ffffff",
            "accent_hover": "#252525",
            "rail_bg": "#050505",
            "rail_fg": "#ffffff",
            "rail_body": "#e8e8e8",
            "rail_muted": "#8e8e8e",
            "rail_border": "#3a3a3a",
            "rail_nav_fg": "#cccccc",
            "rail_nav_hover": "#141414",
            "log_bg": "#050505",
            "log_fg": "#e8e8e8",
            "icon_fg": "#ffffff",
        }

    def _set_app_icon(self) -> None:
        try:
            fg = self._palette()["icon_fg"]
            icon = tk.PhotoImage(width=32, height=32)
            icon.put("#050505", to=(0, 0, 32, 32))
            icon.put(fg, to=(2, 2, 30, 3))
            icon.put(fg, to=(2, 29, 30, 30))
            icon.put(fg, to=(14, 7, 18, 11))
            icon.put(fg, to=(10, 11, 22, 15))
            icon.put(fg, to=(8, 15, 24, 24))
            icon.put("#050505", to=(11, 17, 21, 24))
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
        ui_font = ("Consolas", 9) if self.sys_key == "windows" else ("Menlo", 11) if self.sys_key == "darwin" else ("DejaVu Sans Mono", 9)
        bold_font = (ui_font[0], ui_font[1], "bold")
        self._ui_font = ui_font
        self._bold_font = bold_font
        p = self._palette()
        style.configure(".", font=ui_font, background=p["bg"], foreground=p["body"])
        style.configure("TFrame", background=p["bg"])
        style.configure("Card.TFrame", background=p["bg"])
        style.configure("TLabelframe", background=p["bg"], bordercolor=p["ink"], relief="solid", borderwidth=1)
        style.configure("TLabelframe.Label", background=p["bg"], foreground=p["ink"], font=bold_font)
        style.configure("Card.TLabel", background=p["bg"], foreground=p["body"])
        style.configure("Muted.TLabel", background=p["bg"], foreground=p["muted"])
        style.configure("Found.TLabel", background=p["bg"], foreground=p["ink"], font=bold_font)
        style.configure("Card.TCheckbutton", background=p["bg"], foreground=p["ink"], indicatorcolor=p["bg"])
        style.map("Card.TCheckbutton", background=[("active", p["elev"])], indicatorcolor=[("selected", p["ink"])])
        style.configure("TButton", background=p["bg"], foreground=p["ink"], padding=(10, 5), borderwidth=1, bordercolor=p["ink"], relief="solid")
        style.map("TButton", background=[("active", p["accent_bg"])], foreground=[("active", p["accent_fg"])])
        style.configure("Accent.TButton", background=p["accent_bg"], foreground=p["accent_fg"], font=bold_font, padding=(16, 8), borderwidth=1, bordercolor=p["ink"], relief="solid")
        style.map("Accent.TButton", background=[("active", p["accent_hover"]), ("disabled", p["muted"])], foreground=[("active", p["accent_fg"])])
        style.configure("Preset.TButton", background=p["elev"], foreground=p["ink"], font=bold_font, padding=(10, 5), borderwidth=1, bordercolor=p["ink"], relief="solid")
        style.map("Preset.TButton", background=[("active", p["accent_bg"])], foreground=[("active", p["accent_fg"])])
        style.configure("CatActive.TButton", background=p["accent_bg"], foreground=p["accent_fg"], font=bold_font, padding=(9, 4), borderwidth=1, bordercolor=p["ink"], relief="solid")
        style.configure("Cat.TButton", background=p["bg"], foreground=p["body"], padding=(9, 4), borderwidth=1, bordercolor=p["soft"], relief="solid")
        style.map("Cat.TButton", background=[("active", p["accent_bg"])], foreground=[("active", p["accent_fg"])])
        style.configure("TEntry", fieldbackground=p["bg"], foreground=p["ink"], insertcolor=p["ink"], bordercolor=p["ink"], lightcolor=p["ink"], darkcolor=p["ink"], padding=5)
        style.configure("Horizontal.TProgressbar", troughcolor=p["elev"], background=p["accent_bg"], thickness=14, borderwidth=1, bordercolor=p["ink"])
        style.configure("Vertical.TScrollbar", background=p["elev"], troughcolor=p["bg"], bordercolor=p["soft"], arrowcolor=p["ink"])

    def _toggle_theme(self) -> None:
        self.theme_mode = "light" if self.theme_mode == "dark" else "dark"
        self._save_theme_pref()
        self._apply_modern_theme()

    def _apply_modern_theme(self) -> None:
        p = self._palette()
        self._setup_styles()
        self._set_app_icon()
        self.configure(bg=p["bg"])
        self._shell.configure(bg=p["bg"])
        self._content.configure(bg=p["bg"])
        self._rail.configure(bg=p["rail_bg"])
        self._rail_edge.configure(bg=p["rail_border"])
        self._rail_brand.configure(bg=p["rail_bg"])
        self._rail_sep.configure(bg=p["rail_border"])
        self._rail_info.configure(bg=p["rail_bg"], highlightbackground=p["rail_border"])
        for lbl in self._rail_title_labels:
            lbl.configure(bg=p["rail_bg"], fg=p["rail_fg"])
        for lbl in self._rail_body_labels:
            lbl.configure(bg=p["rail_bg"], fg=p["rail_body"])
        for lbl in self._rail_muted_labels:
            lbl.configure(bg=p["rail_bg"], fg=p["rail_muted"])
        self.theme_btn.configure(
            text="◐ Тема: Светлая" if self.theme_mode == "dark" else "◑ Тема: Матрица",
            bg=p["rail_bg"],
            fg=p["rail_fg"],
            activebackground=p["accent_bg"],
            activeforeground=p["accent_fg"],
            highlightbackground=p["rail_border"],
        )
        for frame in self.pages.values():
            frame.configure(bg=p["bg"])
        for cv in self._scroll_canvases:
            cv.configure(bg=p["bg"])
        for lb in self._log_boxes:
            lb.configure(bg=p["log_bg"], fg=p["log_fg"], insertbackground=p["log_fg"])
        self._switch_page(self.current_page)

    def _build_modern_ui(self) -> None:
        self._card_frame_style = "Card.TFrame"
        self._card_check_style = "Card.TCheckbutton"
        self._muted_label_style = "Muted.TLabel"
        mono_font = ("Consolas", 9) if self.sys_key == "windows" else ("Menlo", 11) if self.sys_key == "darwin" else ("DejaVu Sans Mono", 9)
        p = self._palette()

        shell = tk.Frame(self, bg=p["bg"])
        shell.pack(fill="both", expand=True)
        self._shell = shell

        # --- LEFT SIDEBAR RAIL (Light Monochrome / Dark Matrix Green) ---
        rail = tk.Frame(shell, bg=p["rail_bg"], width=232)
        rail.pack(side="left", fill="y")
        rail.pack_propagate(False)
        self._rail = rail

        rail_edge = tk.Frame(shell, bg=p["rail_border"], width=1)
        rail_edge.pack(side="left", fill="y")
        self._rail_edge = rail_edge

        brand = tk.Frame(rail, bg=p["rail_bg"])
        brand.pack(fill="x", padx=18, pady=(20, 14))
        self._rail_brand = brand
        lbl_brand = tk.Label(brand, text=f"КОВЧЕГ {APP_VERSION}", bg=p["rail_bg"], fg=p["rail_fg"], font=(self._ui_font[0], 13, "bold"))
        lbl_brand.pack(anchor="w")
        lbl_os = tk.Label(brand, text=f"LOCAL SYSTEM · {platform.system().upper()}", bg=p["rail_bg"], fg=p["rail_muted"], font=(self._ui_font[0], 8))
        lbl_os.pack(anchor="w", pady=(3, 0))
        rail_sep = tk.Frame(rail, bg=p["rail_border"], height=1)
        rail_sep.pack(fill="x", padx=14, pady=(0, 12))
        self._rail_sep = rail_sep

        self.nav_buttons: dict[str, tk.Button] = {}
        self.pages: dict[str, tk.Frame] = {}

        nav_items = [
            ("collect", "01. Сбор и Архив"),
            ("projects", "02. Радар проектов"),
            ("restore", "03. Восстановление"),
            ("vault", "04. Сверка и Хранилище"),
        ]
        for pid, label in nav_items:
            btn = tk.Button(
                rail,
                text=label,
                anchor="w",
                padx=14,
                pady=10,
                bd=1,
                relief="solid",
                highlightthickness=0,
                cursor="hand2",
                font=(self._ui_font[0], 9, "bold"),
                command=lambda p_id=pid: self._switch_page(p_id),
            )
            btn.pack(fill="x", padx=14, pady=3)
            self.nav_buttons[pid] = btn

        found_count = sum(1 for v in self.exists_cache.values() if v)
        info_card = tk.Frame(rail, bg=p["rail_bg"], highlightbackground=p["rail_border"], highlightthickness=1, padx=12, pady=12)
        info_card.pack(side="bottom", fill="x", padx=14, pady=(6, 14))
        self._rail_info = info_card
        lbl_st_hdr = tk.Label(info_card, text="СТАТУС СИСТЕМЫ", bg=p["rail_bg"], fg=p["rail_muted"], font=(self._ui_font[0], 8, "bold"))
        lbl_st_hdr.pack(anchor="w")
        lbl_st_found = tk.Label(info_card, text=f"Найдено: {found_count} из {len(self.active_catalog)}", bg=p["rail_bg"], fg=p["rail_fg"], font=(self._ui_font[0], 9, "bold"))
        lbl_st_found.pack(anchor="w", pady=(4, 2))
        lbl_st_proj = tk.Label(info_card, textvariable=self.proj_status_var, bg=p["rail_bg"], fg=p["rail_body"], font=(self._ui_font[0], 8))
        lbl_st_proj.pack(anchor="w", pady=(0, 4))
        lbl_st_note = tk.Label(info_card, text="Только копирование.\nФайлы не удаляются.\n100% без интернета.", bg=p["rail_bg"], fg=p["rail_muted"], justify="left", font=(self._ui_font[0], 8))
        lbl_st_note.pack(anchor="w")

        self.theme_btn = tk.Button(
            rail,
            text="◐ Тема: Светлая" if self.theme_mode == "dark" else "◑ Тема: Матрица",
            anchor="center",
            padx=10,
            pady=8,
            bd=1,
            relief="solid",
            highlightthickness=1,
            highlightbackground=p["rail_border"],
            bg=p["rail_bg"],
            fg=p["rail_fg"],
            activebackground=p["accent_bg"],
            activeforeground=p["accent_fg"],
            cursor="hand2",
            font=(self._ui_font[0], 9, "bold"),
            command=self._toggle_theme,
        )
        self.theme_btn.pack(side="bottom", fill="x", padx=14, pady=(0, 6))

        self._rail_title_labels = [lbl_brand, lbl_st_found]
        self._rail_body_labels = [lbl_st_proj]
        self._rail_muted_labels = [lbl_os, lbl_st_hdr, lbl_st_note]

        # --- MAIN CONTENT STACK ---
        content = tk.Frame(shell, bg=p["bg"])
        content.pack(side="left", fill="both", expand=True, padx=16, pady=14)
        self._content = content

        for pid, _ in nav_items:
            frame = tk.Frame(content, bg=p["bg"])
            self.pages[pid] = frame

        # PAGE 1: COLLECT
        p_col = self.pages["collect"]
        top_cfg = ttk.LabelFrame(p_col, text="Параметры капсулы архива (копирование без сети)", padding=10)
        top_cfg.pack(fill="x", pady=(0, 10))

        r1 = ttk.Frame(top_cfg, style="Card.TFrame")
        r1.pack(fill="x", pady=2)
        ttk.Label(r1, text="Куда сохранить:", width=15, style="Card.TLabel").pack(side="left")
        ttk.Entry(r1, textvariable=self.dest_dir_var).pack(side="left", fill="x", expand=True, padx=6)
        ttk.Button(r1, text="Выбрать диск / папку...", command=self._choose_dest_dir).pack(side="left")

        r2 = ttk.Frame(top_cfg, style="Card.TFrame")
        r2.pack(fill="x", pady=4)
        ttk.Label(r2, text="Имя архива:", width=15, style="Card.TLabel").pack(side="left")
        ttk.Entry(r2, textvariable=self.bundle_name_var, width=22).pack(side="left", padx=(6, 12))
        ttk.Label(r2, text="Лимит файла (МБ, 0=∞):", style="Card.TLabel").pack(side="left")
        ttk.Entry(r2, textvariable=self.max_mb_var, width=6).pack(side="left", padx=(6, 12))
        ttk.Label(r2, text="Исключить:", style="Card.TLabel").pack(side="left")
        ttk.Entry(r2, textvariable=self.excludes_var, width=16).pack(side="left", padx=6)

        r3 = ttk.Frame(top_cfg, style="Card.TFrame")
        r3.pack(fill="x", pady=3)
        cb_zip = ttk.Checkbutton(r3, text="Упаковать в .zip", variable=self.make_zip_var, style="Card.TCheckbutton")
        cb_zip.state(["!alternate"])
        cb_zip.pack(side="left", padx=(0, 14))
        cb_enc = ttk.Checkbutton(r3, text="Зашифровать (.kovcheg)", variable=self.encrypt_var, style="Card.TCheckbutton")
        cb_enc.state(["!alternate"])
        cb_enc.pack(side="left", padx=(0, 8))
        ttk.Entry(r3, textvariable=self.password_var, show="*", width=18).pack(side="left")
        ttk.Button(r3, text="+ Добавить свою папку", command=self._add_custom_folder).pack(side="right")

        items_frame = ttk.LabelFrame(p_col, text="Что собрать (нейросети, браузеры, ключи, заметки, проекты)", padding=8)
        items_frame.pack(fill="both", expand=True, pady=(0, 10))

        preset_bar = ttk.Frame(items_frame, style="Card.TFrame")
        preset_bar.pack(fill="x", pady=(0, 6))
        ttk.Label(preset_bar, text="Сценарий:", style="Muted.TLabel").pack(side="left", padx=(2, 6))
        ttk.Button(preset_bar, text="Windows → Linux", style="Preset.TButton", command=lambda: self._apply_preset("win_to_linux")).pack(side="left", padx=(0, 5))
        ttk.Button(preset_bar, text="Архив прошлой жизни", style="Preset.TButton", command=lambda: self._apply_preset("old_life")).pack(side="left", padx=(0, 5))
        ttk.Button(preset_bar, text="Нейросети и код", style="Preset.TButton", command=lambda: self._apply_preset("ai_dev")).pack(side="left", padx=(0, 5))
        ttk.Button(preset_bar, text="Дом и работа", command=lambda: self._apply_preset("home")).pack(side="left", padx=(0, 5))
        ttk.Button(preset_bar, text="Снять все", command=lambda: self._apply_preset("none")).pack(side="right")

        filter_bar = ttk.Frame(items_frame, style="Card.TFrame")
        filter_bar.pack(fill="x", pady=(0, 6))
        self.cat_buttons: dict[str, ttk.Button] = {}
        for cid, clabel in CATEGORY_LABELS.items():
            b = ttk.Button(filter_bar, text=clabel, style="CatActive.TButton" if cid == "all" else "Cat.TButton", command=lambda c=cid: self._set_category_filter(c))
            b.pack(side="left", padx=(0, 4))
            self.cat_buttons[cid] = b

        search_row = ttk.Frame(items_frame, style="Card.TFrame")
        search_row.pack(fill="x", pady=(0, 6))
        ttk.Label(search_row, text="Поиск:", style="Muted.TLabel").pack(side="left", padx=(2, 6))
        s_entry = ttk.Entry(search_row, textvariable=self.search_var, width=28)
        s_entry.pack(side="left")
        self.search_var.trace_add("write", lambda *_: self._refresh_catalog_filter())
        cb_found = ttk.Checkbutton(search_row, text="Только найденные на ПК", variable=self.only_found_var, style="Card.TCheckbutton", command=self._refresh_catalog_filter)
        cb_found.state(["!alternate"])
        cb_found.pack(side="left", padx=14)

        canvas = tk.Canvas(items_frame, bg=p["bg"], highlightthickness=0)
        self._scroll_canvases.append(canvas)
        scrollbar = ttk.Scrollbar(items_frame, orient="vertical", command=canvas.yview)
        self.list_inner = ttk.Frame(canvas, style="Card.TFrame")
        self.list_inner.bind("<Configure>", lambda e: canvas.configure(scrollregion=canvas.bbox("all")))
        canvas.create_window((0, 0), window=self.list_inner, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")
        self._bind_wheel(items_frame, canvas)

        for item in self.active_catalog:
            var = tk.BooleanVar(value=bool(item["default"]))
            self.item_vars[item["id"]] = var
            src_path = item["paths"][self.sys_key]
            exists_here = self.exists_cache.get(item["id"], False)
            row = ttk.Frame(self.list_inner, style="Card.TFrame")
            row.pack(fill="x", pady=2, padx=2)
            cb = ttk.Checkbutton(row, text=f"{item['name']}", variable=var, style="Card.TCheckbutton")
            cb.state(["!alternate"])
            cb.pack(side="left", anchor="w")
            if exists_here:
                ttk.Label(row, text="  [НАЙДЕН]", style="Found.TLabel").pack(side="left", anchor="w")
            ttk.Label(row, text=f"  {src_path}", style="Muted.TLabel").pack(side="left", anchor="w")
            self.item_row_widgets[item["id"]] = (item.get("category", "apps"), f"{item['name']} {src_path}".lower(), row)

        actions_row = ttk.Frame(p_col)
        actions_row.pack(fill="x", pady=(0, 8))
        self.collect_btn = ttk.Button(actions_row, text="Собрать архив сейчас", style="Accent.TButton", command=self._start_collect)
        self.collect_btn.pack(side="left")
        self.progress = ttk.Progressbar(actions_row, mode="determinate", style="Horizontal.TProgressbar")
        self.progress.pack(side="left", fill="x", expand=True, padx=(12, 0))

        self.log_box = scrolledtext.ScrolledText(p_col, height=7, state="disabled", font=mono_font, bg=p["log_bg"], fg=p["log_fg"], insertbackground=p["log_fg"], relief="solid", bd=1, padx=8, pady=6)
        self.log_box.pack(fill="x")
        self._log_boxes.append(self.log_box)

        # PAGE 2: PROJECT RADAR (with dedicated Save & Confirm controls!)
        p_proj = self.pages["projects"]
        proj_top = ttk.LabelFrame(p_proj, text="Радар локальных проектов (Cursor, VS Code, Codex, диски C:/D: и ~/)", padding=10)
        proj_top.pack(fill="x", pady=(0, 10))
        pr_bar = ttk.Frame(proj_top, style="Card.TFrame")
        pr_bar.pack(fill="x")
        self.scan_proj_btn = ttk.Button(pr_bar, text="Найти проекты на ПК", style="Accent.TButton", command=self._start_project_scan)
        self.scan_proj_btn.pack(side="left", padx=(0, 8))
        ttk.Button(pr_bar, text="+ Папка для поиска...", command=self._add_project_scan_root).pack(side="left", padx=(0, 6))
        ttk.Button(pr_bar, text="Выбрать все", style="Preset.TButton", command=lambda: self._toggle_all_projects(True)).pack(side="left", padx=(0, 6))
        ttk.Button(pr_bar, text="Снять все", command=lambda: self._toggle_all_projects(False)).pack(side="left")
        ttk.Label(proj_top, text="Можно сохранить выбранные проекты сразу отдельной папкой прямо отсюда — или включить их в общий сбор на вкладке «01. Сбор и Архив».", style="Muted.TLabel").pack(anchor="w", pady=(8, 0))

        proj_list_frame = ttk.LabelFrame(p_proj, text="Найденные проекты и репозитории (node_modules пропускается, .env сохраняется)", padding=8)
        proj_list_frame.pack(fill="both", expand=True, pady=(0, 10))
        p_canvas = tk.Canvas(proj_list_frame, bg=p["bg"], highlightthickness=0)
        self._scroll_canvases.append(p_canvas)
        p_scroll = ttk.Scrollbar(proj_list_frame, orient="vertical", command=p_canvas.yview)
        self.proj_inner = ttk.Frame(p_canvas, style="Card.TFrame")
        self.proj_inner.bind("<Configure>", lambda e: p_canvas.configure(scrollregion=p_canvas.bbox("all")))
        p_canvas.create_window((0, 0), window=self.proj_inner, anchor="nw")
        p_canvas.configure(yscrollcommand=p_scroll.set)
        p_canvas.pack(side="left", fill="both", expand=True)
        p_scroll.pack(side="right", fill="y")
        self._bind_wheel(proj_list_frame, p_canvas)
        ttk.Label(self.proj_inner, text="Нажмите «Найти проекты на ПК» — радар проверит историю Cursor / VS Code и рабочие папки.", style="Muted.TLabel").pack(anchor="w", padx=6, pady=8)

        proj_actions = ttk.Frame(p_proj)
        proj_actions.pack(fill="x", pady=(0, 8))
        self.save_proj_btn = ttk.Button(proj_actions, text="Сохранить выбранные проекты сейчас", style="Accent.TButton", command=self._start_save_selected_projects)
        self.save_proj_btn.pack(side="left", padx=(0, 8))
        ttk.Button(proj_actions, text="Включить в общий сбор →", style="Preset.TButton", command=self._confirm_projects_to_collect).pack(side="left", padx=(0, 10))
        ttk.Label(proj_actions, textvariable=self.proj_status_var, style="Found.TLabel").pack(side="left", padx=(0, 10))
        self.proj_progress = ttk.Progressbar(proj_actions, mode="determinate", style="Horizontal.TProgressbar")
        self.proj_progress.pack(side="left", fill="x", expand=True)

        self.proj_log = scrolledtext.ScrolledText(p_proj, height=6, state="disabled", font=mono_font, bg=p["log_bg"], fg=p["log_fg"], insertbackground=p["log_fg"], relief="solid", bd=1, padx=8, pady=6)
        self.proj_log.pack(fill="x")
        self._log_boxes.append(self.proj_log)

        # PAGE 3: RESTORE
        p_res = self.pages["restore"]
        res_cfg = ttk.LabelFrame(p_res, text="Восстановление на новой ОС (автоперевод путей Windows ↔ Linux)", padding=10)
        res_cfg.pack(fill="x", pady=(0, 10))
        rr1 = ttk.Frame(res_cfg, style="Card.TFrame")
        rr1.pack(fill="x", pady=3)
        ttk.Entry(rr1, textvariable=self.restore_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(rr1, text="Выбрать папку...", command=self._choose_restore_dir).pack(side="left", padx=(0, 4))
        ttk.Button(rr1, text="Файл .kovcheg...", command=self._choose_restore_file).pack(side="left")

        rr2 = ttk.Frame(res_cfg, style="Card.TFrame")
        rr2.pack(fill="x", pady=4)
        cb_dry = ttk.Checkbutton(rr2, text="Только предпросмотр без записи (--dry-run)", variable=self.restore_dry_var, style="Card.TCheckbutton")
        cb_dry.state(["!alternate"])
        cb_dry.pack(side="left", padx=(0, 14))
        ttk.Label(rr2, text="Пароль (.kovcheg):", style="Card.TLabel").pack(side="left")
        ttk.Entry(rr2, textvariable=self.restore_pwd_var, show="*", width=20).pack(side="left", padx=6)

        ttk.Button(p_res, text="Запустить восстановление", style="Accent.TButton", command=self._start_restore).pack(anchor="w", pady=(0, 8))
        self.restore_log = scrolledtext.ScrolledText(p_res, height=22, state="disabled", font=mono_font, bg=p["log_bg"], fg=p["log_fg"], insertbackground=p["log_fg"], relief="solid", bd=1, padx=8, pady=6)
        self.restore_log.pack(fill="both", expand=True)
        self._log_boxes.append(self.restore_log)

        # PAGE 4: COMPARE & OLD-LIFE VAULT
        p_vault = self.pages["vault"]
        diff_cfg = ttk.LabelFrame(p_vault, text="Сверка программ и быстрый запуск портала ОТКРЫТЬ_АРХИВ.html", padding=10)
        diff_cfg.pack(fill="x", pady=(0, 10))
        d1 = ttk.Frame(diff_cfg, style="Card.TFrame")
        d1.pack(fill="x", pady=3)
        ttk.Entry(d1, textvariable=self.diff_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(d1, text="Выбрать папку архива...", command=self._choose_diff_dir).pack(side="left", padx=(0, 4))
        ttk.Button(d1, text="installed_apps.json...", command=self._choose_diff_json).pack(side="left")
        d2 = ttk.Frame(diff_cfg, style="Card.TFrame")
        d2.pack(fill="x", pady=(6, 0))
        ttk.Button(d2, text="Сверить программы со старым ПК", style="Accent.TButton", command=self._run_diff_apps).pack(side="left", padx=(0, 8))
        ttk.Button(d2, text="Открыть ОТКРЫТЬ_АРХИВ.html", style="Preset.TButton", command=self._open_portal_html).pack(side="left", padx=(0, 8))
        ttk.Button(d2, text="Открыть МОИ_ПРОГРАММЫ.html", command=self._open_html_checklist).pack(side="left")

        vault_cfg = ttk.LabelFrame(p_vault, text="Поиск по Хранилищу прошлой жизни (сразу по всем старым Windows и Linux)", padding=10)
        vault_cfg.pack(fill="x", pady=(0, 10))
        v1 = ttk.Frame(vault_cfg, style="Card.TFrame")
        v1.pack(fill="x", pady=2)
        ttk.Label(v1, text="Папка хранилища:", width=17, style="Card.TLabel").pack(side="left")
        ttk.Entry(v1, textvariable=self.vault_dir_var).pack(side="left", fill="x", expand=True, padx=6)
        ttk.Button(v1, text="Выбрать...", command=self._choose_vault_dir).pack(side="left")
        v2 = ttk.Frame(vault_cfg, style="Card.TFrame")
        v2.pack(fill="x", pady=(6, 0))
        ttk.Label(v2, text="Что ищем:", width=17, style="Card.TLabel").pack(side="left")
        ttk.Entry(v2, textvariable=self.vault_query_var).pack(side="left", fill="x", expand=True, padx=6)
        ttk.Button(v2, text="Искать по всем архивам", style="Preset.TButton", command=self._run_vault_search).pack(side="left")

        self.diff_log = scrolledtext.ScrolledText(p_vault, height=16, state="disabled", font=mono_font, bg=p["log_bg"], fg=p["log_fg"], insertbackground=p["log_fg"], relief="solid", bd=1, padx=8, pady=6)
        self.diff_log.pack(fill="both", expand=True)
        self._log_boxes.append(self.diff_log)

        self._switch_page("collect")

    def _switch_page(self, page_id: str) -> None:
        self.current_page = page_id
        p = self._palette()
        for pid, frame in self.pages.items():
            if pid == page_id:
                frame.pack(fill="both", expand=True)
            else:
                frame.pack_forget()
        for pid, btn in self.nav_buttons.items():
            if pid == page_id:
                btn.configure(bg=p["rail_fg"], fg="#050505", activebackground=p["rail_fg"], activeforeground="#050505")
            else:
                btn.configure(bg=p["rail_bg"], fg=p["rail_nav_fg"], activebackground=p["rail_nav_hover"], activeforeground=p["rail_fg"])

    def _set_category_filter(self, cat_id: str) -> None:
        self.active_cat = cat_id
        for cid, btn in self.cat_buttons.items():
            btn.configure(style="CatActive.TButton" if cid == cat_id else "Cat.TButton")
        self._refresh_catalog_filter()

    def _refresh_catalog_filter(self) -> None:
        q = self.search_var.get().strip().lower()
        only_found = self.only_found_var.get()
        for item_id, (cat, search_blob, widget) in self.item_row_widgets.items():
            cat_ok = self.active_cat == "all" or cat == self.active_cat
            q_ok = not q or q in search_blob
            found_ok = not only_found or self.exists_cache.get(item_id, False)
            if cat_ok and q_ok and found_ok:
                widget.pack(fill="x", pady=2, padx=2)
            else:
                widget.pack_forget()

    def _bind_wheel(self, container: tk.Widget, canvas: tk.Canvas) -> None:
        def _on_wheel(event: tk.Event) -> None:
            if event.delta:
                canvas.yview_scroll(int(-1 * (event.delta / 120)) if abs(event.delta) >= 120 else (-1 if event.delta > 0 else 1), "units")
            elif getattr(event, "num", None) == 4:
                canvas.yview_scroll(-2, "units")
            elif getattr(event, "num", None) == 5:
                canvas.yview_scroll(2, "units")

        container.bind("<Enter>", lambda _e: (canvas.bind_all("<MouseWheel>", _on_wheel), canvas.bind_all("<Button-4>", _on_wheel), canvas.bind_all("<Button-5>", _on_wheel)))
        container.bind("<Leave>", lambda _e: (canvas.unbind_all("<MouseWheel>"), canvas.unbind_all("<Button-4>"), canvas.unbind_all("<Button-5>")))

    def _build_classic_ui(self) -> None:
        self._card_frame_style = "TFrame"
        self._card_check_style = "TCheckbutton"
        self._muted_label_style = "TLabel"
        mono_font = ("Consolas", 9) if self.sys_key == "windows" else ("Menlo", 11) if self.sys_key == "darwin" else ("DejaVu Sans Mono", 9)

        notebook = ttk.Notebook(self)
        notebook.pack(fill="both", expand=True, padx=10, pady=10)
        collect_tab = ttk.Frame(notebook, padding=10)
        proj_tab = ttk.Frame(notebook, padding=10)
        restore_tab = ttk.Frame(notebook, padding=10)
        diff_tab = ttk.Frame(notebook, padding=10)
        notebook.add(collect_tab, text="1. Собрать с этого ПК")
        notebook.add(proj_tab, text="2. Радар проектов")
        notebook.add(restore_tab, text="3. Восстановить")
        notebook.add(diff_tab, text="4. Сверить и Архив")

        top_cfg = ttk.LabelFrame(collect_tab, text="Настройки сборки (полностью оффлайн)", padding=10)
        top_cfg.pack(fill="x", pady=(0, 8))
        r1 = ttk.Frame(top_cfg)
        r1.pack(fill="x", pady=2)
        ttk.Label(r1, text="Куда сохранить:", width=17).pack(side="left")
        ttk.Entry(r1, textvariable=self.dest_dir_var).pack(side="left", fill="x", expand=True, padx=6)
        ttk.Button(r1, text="Выбрать...", command=self._choose_dest_dir).pack(side="left")

        r2 = ttk.Frame(top_cfg)
        r2.pack(fill="x", pady=4)
        ttk.Label(r2, text="Имя папки:", width=17).pack(side="left")
        ttk.Entry(r2, textvariable=self.bundle_name_var, width=20).pack(side="left", padx=(6, 12))
        ttk.Label(r2, text="Лимит (МБ, 0=без):").pack(side="left")
        ttk.Entry(r2, textvariable=self.max_mb_var, width=7).pack(side="left", padx=(6, 12))
        ttk.Label(r2, text="Исключения:").pack(side="left")
        ttk.Entry(r2, textvariable=self.excludes_var, width=16).pack(side="left", padx=6)

        r3 = ttk.Frame(top_cfg)
        r3.pack(fill="x", pady=4)
        cb_zip = ttk.Checkbutton(r3, text="Упаковать в .zip", variable=self.make_zip_var)
        cb_zip.state(["!alternate"])
        cb_zip.pack(side="left", padx=(0, 14))
        cb_enc = ttk.Checkbutton(r3, text="Зашифровать (.kovcheg)", variable=self.encrypt_var)
        cb_enc.state(["!alternate"])
        cb_enc.pack(side="left", padx=(0, 8))
        ttk.Entry(r3, textvariable=self.password_var, show="*", width=20).pack(side="left")
        ttk.Button(r3, text="+ Добавить свою папку", command=self._add_custom_folder).pack(side="right")

        items_frame = ttk.LabelFrame(collect_tab, text="Что собрать в одну папку", padding=8)
        items_frame.pack(fill="both", expand=True, pady=(0, 8))
        canvas = tk.Canvas(items_frame, highlightthickness=0)
        scrollbar = ttk.Scrollbar(items_frame, orient="vertical", command=canvas.yview)
        self.list_inner = ttk.Frame(canvas)
        self.list_inner.bind("<Configure>", lambda e: canvas.configure(scrollregion=canvas.bbox("all")))
        canvas.create_window((0, 0), window=self.list_inner, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")
        self._bind_wheel(items_frame, canvas)

        for item in self.active_catalog:
            var = tk.BooleanVar(value=bool(item["default"]))
            self.item_vars[item["id"]] = var
            src_path = item["paths"][self.sys_key]
            row = ttk.Frame(self.list_inner)
            row.pack(fill="x", pady=2, padx=2)
            cb = ttk.Checkbutton(row, text=f"{item['name']}  ({src_path})", variable=var)
            cb.state(["!alternate"])
            cb.pack(side="left", anchor="w")

        actions_row = ttk.Frame(collect_tab)
        actions_row.pack(fill="x", pady=(0, 8))
        self.collect_btn = ttk.Button(actions_row, text="Собрать всё в одну папку", command=self._start_collect)
        self.collect_btn.pack(side="left")
        self.progress = ttk.Progressbar(actions_row, mode="determinate")
        self.progress.pack(side="left", fill="x", expand=True, padx=(10, 0))
        self.log_box = scrolledtext.ScrolledText(collect_tab, height=8, state="disabled", font=mono_font)
        self.log_box.pack(fill="x")

        self.classic_notebook = notebook
        # Classic Project Radar tab (with Save button too!)
        pbar = ttk.Frame(proj_tab)
        pbar.pack(fill="x", pady=(0, 8))
        self.scan_proj_btn = ttk.Button(pbar, text="Найти мои проекты (Cursor / Codex / Git)", command=self._start_project_scan)
        self.scan_proj_btn.pack(side="left", padx=(0, 6))
        ttk.Button(pbar, text="+ Папка для поиска...", command=self._add_project_scan_root).pack(side="left", padx=(0, 6))
        ttk.Button(pbar, text="Выбрать все", command=lambda: self._toggle_all_projects(True)).pack(side="left", padx=(0, 6))
        ttk.Button(pbar, text="Снять все", command=lambda: self._toggle_all_projects(False)).pack(side="left")
        pc_wrap = ttk.Frame(proj_tab)
        pc_wrap.pack(fill="both", expand=True, pady=(0, 8))
        pc = tk.Canvas(pc_wrap, highlightthickness=0)
        ps = ttk.Scrollbar(pc_wrap, orient="vertical", command=pc.yview)
        self.proj_inner = ttk.Frame(pc)
        self.proj_inner.bind("<Configure>", lambda e: pc.configure(scrollregion=pc.bbox("all")))
        pc.create_window((0, 0), window=self.proj_inner, anchor="nw")
        pc.configure(yscrollcommand=ps.set)
        pc.pack(side="left", fill="both", expand=True)
        ps.pack(side="right", fill="y")
        self._bind_wheel(pc_wrap, pc)
        p_act = ttk.Frame(proj_tab)
        p_act.pack(fill="x", pady=(0, 6))
        self.save_proj_btn = ttk.Button(p_act, text="Сохранить выбранные проекты сейчас", command=self._start_save_selected_projects)
        self.save_proj_btn.pack(side="left", padx=(0, 8))
        ttk.Button(p_act, text="Включить в общий сбор →", command=self._confirm_projects_to_collect).pack(side="left", padx=(0, 10))
        ttk.Label(p_act, textvariable=self.proj_status_var).pack(side="left", padx=(0, 8))
        self.proj_progress = ttk.Progressbar(p_act, mode="determinate")
        self.proj_progress.pack(side="left", fill="x", expand=True)
        self.proj_log = scrolledtext.ScrolledText(proj_tab, height=6, state="disabled", font=mono_font)
        self.proj_log.pack(fill="x")

        # Classic Restore tab
        res_cfg = ttk.LabelFrame(restore_tab, text="Папка переноса или .kovcheg", padding=10)
        res_cfg.pack(fill="x", pady=(0, 10))
        rr1 = ttk.Frame(res_cfg)
        rr1.pack(fill="x", pady=3)
        ttk.Entry(rr1, textvariable=self.restore_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(rr1, text="Папка...", command=self._choose_restore_dir).pack(side="left", padx=(0, 4))
        ttk.Button(rr1, text=".kovcheg...", command=self._choose_restore_file).pack(side="left")
        rr2 = ttk.Frame(res_cfg)
        rr2.pack(fill="x", pady=4)
        cb_dry = ttk.Checkbutton(rr2, text="Только предпросмотр (--dry-run)", variable=self.restore_dry_var)
        cb_dry.state(["!alternate"])
        cb_dry.pack(side="left", padx=(0, 14))
        ttk.Label(rr2, text="Пароль:").pack(side="left")
        ttk.Entry(rr2, textvariable=self.restore_pwd_var, show="*", width=18).pack(side="left", padx=6)
        ttk.Button(restore_tab, text="Запустить восстановление", command=self._start_restore).pack(anchor="w", pady=(0, 8))
        self.restore_log = scrolledtext.ScrolledText(restore_tab, height=20, state="disabled", font=mono_font)
        self.restore_log.pack(fill="both", expand=True)

        # Classic Diff & Archive tab
        d1 = ttk.Frame(diff_tab)
        d1.pack(fill="x", pady=4)
        ttk.Entry(d1, textvariable=self.diff_source_var).pack(side="left", fill="x", expand=True, padx=(0, 6))
        ttk.Button(d1, text="Папка архива...", command=self._choose_diff_dir).pack(side="left", padx=(0, 4))
        ttk.Button(d1, text="installed_apps.json...", command=self._choose_diff_json).pack(side="left")
        d2 = ttk.Frame(diff_tab)
        d2.pack(fill="x", pady=(4, 8))
        ttk.Button(d2, text="Сверить программы", command=self._run_diff_apps).pack(side="left", padx=(0, 8))
        ttk.Button(d2, text="Открыть ОТКРЫТЬ_АРХИВ.html", command=self._open_portal_html).pack(side="left", padx=(0, 8))
        ttk.Button(d2, text="Чек-лист программ (HTML)", command=self._open_html_checklist).pack(side="left")
        self.diff_log = scrolledtext.ScrolledText(diff_tab, height=22, state="disabled", font=mono_font)
        self.diff_log.pack(fill="both", expand=True)

    def _apply_preset(self, mode: str) -> None:
        win_linux_ids = {
            "documents", "desktop", "downloads", "pictures", "chrome", "firefox", "yandex", "edge", "brave", "opera", "vivaldi",
            "codex_cli", "cursor_ai", "cursor_dotdir", "claude_code", "claude_desktop", "gemini_cli", "lm_studio", "ollama_meta",
            "ssh", "gitconfig", "shell_rc", "shell_history", "vpn_configs", "hosts_file", "wsl_config", "vscode", "sticky_notes", "telegram", "fonts",
        }
        ai_dev_ids = {
            "documents", "desktop", "chrome", "firefox", "codex_cli", "cursor_ai", "cursor_dotdir", "claude_code", "claude_desktop",
            "gemini_cli", "windsurf_ai", "lm_studio", "ollama_meta", "local_ai_clients", "ssh", "gnupg", "gitconfig", "shell_rc",
            "shell_history", "linux_local_bin", "cloud_cli", "docker_config", "vpn_configs", "hosts_file", "npm_pip_rc", "aws_cli",
            "wsl_config", "rclone_cfg", "vscode", "jetbrains", "nvim", "postman", "termius", "dbeaver",
        }
        home_ids = {"documents", "desktop", "downloads", "pictures", "chrome", "firefox", "yandex", "edge", "sticky_notes", "telegram", "discord", "fonts"}
        for item_id, var in self.item_vars.items():
            if mode == "old_life":
                var.set(True)
            elif mode == "none":
                var.set(False)
            elif mode == "win_to_linux":
                var.set(item_id in win_linux_ids or item_id.startswith("custom_"))
            elif mode == "ai_dev":
                var.set(item_id in ai_dev_ids or item_id.startswith("custom_"))
            elif mode == "home":
                var.set(item_id in home_ids)

    def _update_project_counter(self) -> None:
        selected_cnt = sum(1 for v in self.project_vars.values() if v.get())
        self.proj_status_var.set(f"Проектов выбрано: {selected_cnt}")

    def _add_project_scan_root(self) -> None:
        picked = filedialog.askdirectory(title="Выберите папку или диск для поиска проектов")
        if not picked:
            return
        if picked not in self.extra_project_roots:
            self.extra_project_roots.append(picked)
        self._start_project_scan()

    def _start_project_scan(self) -> None:
        self.scan_proj_btn.configure(state="disabled")
        for w in self.proj_inner.winfo_children():
            w.destroy()
        ttk.Label(self.proj_inner, text="Сканирую историю Cursor / VS Code / Codex и рабочие папки...", style=self._muted_label_style).pack(anchor="w", padx=6, pady=8)
        threading.Thread(target=self._run_project_scan_worker, daemon=True).start()

    def _run_project_scan_worker(self) -> None:
        found = discover_user_projects(extra_roots=self.extra_project_roots or None)
        self.discovered_projects = found

        def render() -> None:
            for w in self.proj_inner.winfo_children():
                w.destroy()
            self.project_vars.clear()
            if not found:
                ttk.Label(self.proj_inner, text="Проекты автоматически не найдены. Нажмите «+ Папка для поиска...» чтобы указать нужный диск.", style=self._muted_label_style).pack(anchor="w", padx=6, pady=8)
            else:
                for p in found:
                    var = tk.BooleanVar(value=True)
                    var.trace_add("write", lambda *_: self._update_project_counter())
                    self.project_vars[p["path"]] = var
                    row = ttk.Frame(self.proj_inner, style=self._card_frame_style)
                    row.pack(fill="x", pady=2, padx=4)
                    flags = []
                    if p.get("has_env"):
                        flags.append(".env")
                    if p.get("git_dirty"):
                        flags.append("незакоммичено!")
                    flag_txt = f"  [{' · '.join(flags)}]" if flags else ""
                    cb = ttk.Checkbutton(row, text=f"{p['name']} ({_format_size(p.get('size_bytes', 0))}){flag_txt}", variable=var, style=self._card_check_style)
                    cb.state(["!alternate"])
                    cb.pack(side="left", anchor="w")
                    ttk.Label(row, text=f"  {p['path']}", style=self._muted_label_style).pack(side="left", anchor="w")
            self._update_project_counter()
            self.scan_proj_btn.configure(state="normal")

        self.after(0, render)

    def _toggle_all_projects(self, state: bool) -> None:
        for var in self.project_vars.values():
            var.set(state)
        self._update_project_counter()

    def _confirm_projects_to_collect(self) -> None:
        self._update_project_counter()
        selected_cnt = sum(1 for v in self.project_vars.values() if v.get())
        self._log(self.log_box, f"[Радар] В общий сбор включено проектов: {selected_cnt} (папка 09_Projects/).")
        if self.classic and hasattr(self, "classic_notebook"):
            self.classic_notebook.select(0)
        elif hasattr(self, "pages"):
            self._switch_page("collect")

    def _start_save_selected_projects(self) -> None:
        chosen = [p for p in self.discovered_projects if self.project_vars.get(p["path"], tk.BooleanVar(value=False)).get()]
        if not chosen:
            messagebox.showwarning("Проекты не выбраны", "Сначала нажмите «Найти проекты на ПК» и отметьте галочками нужные проекты.")
            return
        self.save_proj_btn.configure(state="disabled")
        self.proj_progress.configure(value=0)
        threading.Thread(target=self._run_save_projects_worker, args=(chosen,), daemon=True).start()

    def _run_save_projects_worker(self, chosen: list[dict]) -> None:
        try:
            max_mb = int(self.max_mb_var.get() or "0")
        except ValueError:
            max_mb = 0
        max_bytes = max_mb * 1024 * 1024
        extra_excludes = [s.strip() for s in self.excludes_var.get().split(",") if s.strip()]
        excludes = list(set(HEAVY_EXCLUDES + extra_excludes))

        ts = datetime.now().strftime("%Y-%m-%d_%H%M")
        bname = f"{(self.bundle_name_var.get().strip() or 'Kovcheg')}_Projects"
        bundle_dir = Path(self.dest_dir_var.get()).expanduser().resolve() / f"{bname}_{ts}"
        bundle_dir.mkdir(parents=True, exist_ok=True)
        bundle_resolved = bundle_dir.resolve()
        (bundle_dir / "manifest.json").write_text(
            json.dumps({"schema_version": APP_VERSION, "bundle_name": bname, "status": "in_progress"}, ensure_ascii=False),
            encoding="utf-8",
        )
        self._log(self.proj_log, f"Сохранение выбранных проектов ({len(chosen)}) -> {bundle_dir}")

        manifest_entries = []
        total_files = 0
        total_bytes = 0
        used_names: set[str] = set()

        for idx, proj in enumerate(chosen, start=1):
            src = Path(proj["path"])
            safe_base = re.sub(r"[^a-zA-Zа-яА-Я0-9_.-]+", "_", proj["name"]) or f"project_{idx}"
            safe_name = safe_base
            suffix = 2
            while safe_name.lower() in used_names:
                safe_name = f"{safe_base}_{suffix}"
                suffix += 1
            used_names.add(safe_name.lower())

            bundle_rel = f"09_Projects/{safe_name}"
            dst = bundle_dir / bundle_rel
            self._log(self.proj_log, f"[{idx}/{len(chosen)}] {proj['name']} ({src})")

            if not src.exists():
                self._log(self.proj_log, "   -> Папка недоступна, пропуск")
                continue

            src_resolved = src.resolve()
            if src_resolved == bundle_resolved or bundle_resolved in src_resolved.parents:
                self._log(self.proj_log, "   -> Пропуск: защита от рекурсивного копирования")
                continue

            fc, bc = 0, 0
            sha_samples: dict[str, str] = {}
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
                        if len(sha_samples) < 30 and sz < 15 * 1024 * 1024:
                            sha_samples[rel_file] = file_sha256(df)
                    except OSError:
                        pass

            total_files += fc
            total_bytes += bc
            self._log(self.proj_log, f"   -> Сохранено: {fc} файлов ({_format_size(bc)})")
            manifest_entries.append({
                "id": f"project_{idx}",
                "name": f"Проект: {proj['name']}",
                "bundle_path": bundle_rel,
                "source_path": str(src),
                "target_restore_path": f"~/Projects/{safe_name}",
                "status": "collected",
                "files_copied": fc,
                "bytes_copied": bc,
                "sha256_sample": sha_samples,
            })
            self.after(0, lambda v=(idx / max(1, len(chosen))) * 100: self.proj_progress.configure(value=v))

        manifest = {
            "schema_version": APP_VERSION,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "hostname": socket.gethostname(),
            "source_os": f"{platform.system()} {platform.release()}",
            "bundle_name": bname,
            "total_files": total_files,
            "total_size_bytes": total_bytes,
            "entries": manifest_entries,
            "system_snapshots": [],
            "discovered_projects": chosen,
        }
        portal_file = export_time_capsule_portal(bundle_dir, manifest, [], chosen)
        manifest["system_snapshots"].append(portal_file)
        (bundle_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

        self._log(self.proj_log, f"Готово! Сохранено {len(manifest_entries)} проектов ({total_files} файлов, {_format_size(total_bytes)})")
        self._log(self.proj_log, f"Папка: {bundle_dir}")
        self.after(0, lambda: self.save_proj_btn.configure(state="normal"))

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
        picked = filedialog.askdirectory(title="Выберите дополнительную папку или папку с проектами")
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
        self.exists_cache[cid] = True
        var = tk.BooleanVar(value=True)
        self.item_vars[cid] = var
        row = ttk.Frame(self.list_inner, style=self._card_frame_style)
        row.pack(fill="x", pady=2, padx=2)
        cb = ttk.Checkbutton(row, text=f"{entry['name']}", variable=var, style=self._card_check_style)
        cb.state(["!alternate"])
        cb.pack(side="left", anchor="w")
        ttk.Label(row, text=f"  {picked}", style=self._muted_label_style).pack(side="left", anchor="w")
        self.item_row_widgets[cid] = ("personal", f"{entry['name']} {picked}".lower(), row)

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
            json.dumps({"schema_version": APP_VERSION, "bundle_name": bname, "status": "in_progress"}, ensure_ascii=False),
            encoding="utf-8",
        )
        self._log(self.log_box, f"Старт оффлайн-сбора Ковчег {APP_VERSION} -> {bundle_dir}")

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
        for idx_p, proj in enumerate(self.discovered_projects, start=1):
            if self.project_vars.get(proj["path"], tk.BooleanVar(value=False)).get():
                safe_name = re.sub(r"[^a-zA-Zа-яА-Я0-9_.-]+", "_", proj["name"]) or f"project_{idx_p}"
                queue.append({
                    "id": f"project_{idx_p}",
                    "name": f"Проект: {proj['name']}",
                    "bundle_path": f"09_Projects/{safe_name}",
                    "source_path": proj["path"],
                    "target_restore_path": f"~/Projects/{safe_name}",
                    "exclude": list(set(HEAVY_EXCLUDES + extra_excludes)),
                    "preserve_permissions": False,
                })

        total_steps = max(1, len(queue))
        manifest_entries = []
        total_files = 0
        total_bytes = 0

        for idx, entry in enumerate(queue, start=1):
            src = expand_src(entry["source_path"])
            dst = bundle_dir / entry["bundle_path"]
            self._log(self.log_box, f"[{idx}/{total_steps}] {entry['name']}")

            if not src.exists():
                self._log(self.log_box, "   -> Не найдено, пропуск")
                manifest_entries.append({**entry, "status": "not_found", "files_copied": 0, "bytes_copied": 0})
            else:
                src_resolved = src.resolve()
                if src_resolved == bundle_resolved or bundle_resolved in src_resolved.parents:
                    self._log(self.log_box, "   -> Пропуск: защита от рекурсивного копирования")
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
                self._log(self.log_box, f"   -> Скопировано: {fc} файлов ({_format_size(bc)})")
                manifest_entries.append({
                    **entry,
                    "status": "collected",
                    "files_copied": fc,
                    "bytes_copied": bc,
                    "sha256_sample": sha_samples,
                })

            self.after(0, lambda v=(idx / total_steps) * 100: self.progress.configure(value=v))

        self._log(self.log_box, "Экспорт закладок и истории всех браузеров (ВСЕ_ЗАКЛАДКИ.html)...")
        browser_exports = export_browser_treasures(bundle_dir)

        self._log(self.log_box, "Сохранение скрытых данных (Wi-Fi, ENV, Записки Windows / снимок Linux)...")
        hidden_exports = export_hidden_treasures(bundle_dir)

        self._log(self.log_box, "Сохранение списка программ и пакетов (МОИ_ПРОГРАММЫ.html)...")
        snaps, apps = export_it_snapshots(bundle_dir)

        projects_index = self.discovered_projects if self.discovered_projects else discover_user_projects(max_projects=40)
        all_snapshots = snaps + browser_exports + hidden_exports

        manifest = {
            "schema_version": APP_VERSION,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "hostname": socket.gethostname(),
            "source_os": f"{platform.system()} {platform.release()}",
            "bundle_name": bname,
            "total_files": total_files,
            "total_size_bytes": total_bytes,
            "entries": manifest_entries,
            "system_snapshots": all_snapshots,
            "browser_exports": browser_exports,
            "hidden_exports": hidden_exports,
            "discovered_projects": projects_index,
        }

        portal_file = export_time_capsule_portal(bundle_dir, manifest, apps, projects_index)
        manifest["system_snapshots"].insert(0, portal_file)
        (bundle_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

        if self.make_zip_var.get() or self.encrypt_var.get():
            self._log(self.log_box, "Упаковка в ZIP...")
            zpath = Path(shutil.make_archive(str(bundle_dir), "zip", root_dir=bundle_dir.parent, base_dir=bundle_dir.name))
            if self.encrypt_var.get():
                epath = zpath.with_suffix(".zip.kovcheg")
                encrypt_file_kovcheg(zpath, epath, self.password_var.get())
                zpath.unlink(missing_ok=True)
                self._log(self.log_box, f"Готово! Зашифрованный архив: {epath}")
            else:
                self._log(self.log_box, f"Готово! ZIP-архив: {zpath}")
        else:
            self._log(self.log_box, f"Готово! Собрано {total_files} файлов ({_format_size(total_bytes)})")
            self._log(self.log_box, f"Откройте {bundle_dir / 'ОТКРЫТЬ_АРХИВ.html'} в любом браузере!")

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
                dst = expand_dst(entry.get("target_restore_path") or entry["source_path"], entry.get("id"))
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
        picked = filedialog.askdirectory(title="Выберите папку переноса (с manifest.json)")
        if picked:
            self.diff_source_var.set(picked)

    def _choose_diff_json(self) -> None:
        picked = filedialog.askopenfilename(filetypes=[("Installed Apps JSON", "*.json"), ("All", "*.*")])
        if picked:
            self.diff_source_var.set(picked)

    def _choose_vault_dir(self) -> None:
        picked = filedialog.askdirectory(title="Выберите папку хранилища со старыми архивами")
        if picked:
            self.vault_dir_var.set(picked)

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

    def _open_portal_html(self) -> None:
        raw = self.diff_source_var.get().strip() or self.vault_dir_var.get().strip()
        if not raw:
            messagebox.showwarning("Источник", "Сначала выберите папку архива.")
            return
        p = Path(raw)
        base = p.parent if p.is_file() else p
        cand = base / "ОТКРЫТЬ_АРХИВ.html"
        if cand.exists():
            webbrowser.open(cand.resolve().as_uri())
            return
        messagebox.showinfo("Портал архива", "Файл ОТКРЫТЬ_АРХИВ.html не найден в выбранной папке.")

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
                f"[-] ЕЩЁ НЕ УСТАНОВЛЕНО НА ЭТОМ ПК ({len(missing)}):\n",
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

    def _run_vault_search(self) -> None:
        vdir = Path(self.vault_dir_var.get().strip()).expanduser()
        if not vdir.is_dir():
            messagebox.showwarning("Хранилище", "Укажите существующую папку хранилища с архивами Ковчега.")
            return
        hits = search_vault_archives(vdir, self.vault_query_var.get())
        self.diff_log.configure(state="normal")
        self.diff_log.delete("1.0", "end")
        if not hits:
            self.diff_log.insert("end", f"По запросу «{self.vault_query_var.get()}» в {vdir} ничего не найдено.\n")
        else:
            self.diff_log.insert("end", "\n".join(hits))
        self.diff_log.configure(state="disabled")


def main(classic: bool = False) -> None:
    if tk is None:
        print("Для графического окна требуется tkinter (на Debian/Ubuntu: sudo apt install python3-tk).", file=sys.stderr)
        print("Для работы без GUI используйте консоль: python3 desktop/kovcheg_cli.py --help", file=sys.stderr)
        sys.exit(1)
    app = KovchegDesktopApp(classic=classic)
    app.mainloop()


if __name__ == "__main__":
    main(classic="--classic" in sys.argv[1:])
