# Ковчег 2.0 — Оффлайн переезд Windows → Linux и архив старых систем

![Version](https://img.shields.io/badge/Version-2.0-2563eb.svg)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Platforms](https://img.shields.io/badge/OS-Windows%20%7C%20macOS%20%7C%20Linux-slate.svg)
![Offline](https://img.shields.io/badge/Mode-100%25%20Offline-16a34a.svg)

Утилита для быстрого переезда с Windows на Linux (и обратно), переустановки ОС и создания **пожизненного оффлайн-архива со старых компьютеров и Linux-систем**. Собирает не только Документы и Загрузки, но и всё неочевидное: закладки и историю браузеров в универсальном HTML, чаты и конфиги нейросетей (Codex, Cursor, Claude, Gemini CLI, LM Studio, Ollama), найденные на дисках проекты с кодом, пароли Wi-Fi, переменные среды, Записки Windows и `/etc`-конфиги старых Linux.

Работает **100% локально и оффлайн** — без облачных серверов, аккаунтов и отправки файлов в интернет.

![Веб-конструктор Ковчег 2.0](docs/preview-web.png)

---

## Что нового в версии 2.0

- **Нейросети и ИИ-агенты (`08_AI_And_Agents/`):** собирает **OpenAI Codex** (`~/.codex`), **Cursor IDE** (включая историю чатов в `state.vscdb` и `workspaceStorage` + правила `~/.cursor`), **Claude Code** (`~/.claude`), **Claude Desktop** (MCP), **Gemini CLI** (`~/.gemini`), **Windsurf**, **LM Studio** (промпты и чаты без многогигабайтных `.gguf`), **Ollama** (`ollama list` без весов моделей) и **Cherry Studio**.
- **Радар проектов (`09_Projects/`):** сам сканирует недавние проекты из Cursor / VS Code и папки на дисках, находит все ваши репозитории и эксперименты (`.git`, `package.json`, `pyproject.toml`, `AGENTS.md`, `.cursorrules`), подсвечивает наличие `.env` и незакоммиченные изменения и копирует только чистый код без `node_modules` и `.venv`.
- **Кросс-ОС извлечение браузеров:** помимо самих профилей (Chrome, Firefox, Edge, Brave, Яндекс, Opera/GX, Vivaldi, Zen Browser) автоматически создаёт **`02_Browsers/ВСЕ_ЗАКЛАДКИ.html`** (импортируется в любой браузер на Linux одним кликом) и **`02_Browsers/ИСТОРИЯ_И_САЙТЫ.html`** с живым поиском.
- **Скрытые данные системы:** выгружает **Записки Windows (Sticky Notes)** в читаемый `ЗАПИСКИ_WINDOWS.txt`, сохранённые **пароли Wi-Fi** (`WIFI_ПАРОЛИ.txt`), пользовательские **переменные среды и API-токены** (`ПЕРЕМЕННЫЕ_СРЕДЫ.txt`), историю команд терминала (`PSReadLine`, `.bash_history`, `.zsh_history`) и снимок старого Linux (`/etc/fstab`, `/etc/hosts`, `systemd`, `crontab`, `~/.local/bin`).
- **Портал «Капсула времени» (`ОТКРЫТЬ_АРХИВ.html`):** в корне каждого архива создаётся автономная веб-страница с поиском по проектам, программам, закладкам, истории сайтов и запискам — можно открыть через год на любой ОС и за секунду найти нужное.
- **Хранилище старых систем (Multi-PC Vault):** и в десктоп-версии, и в веб-интерфейсе можно подключить сразу несколько архивов (например, Windows + 2 старых Linux) и искать по всей «прошлой жизни» одной строкой.
- **Обновлённый интерфейс 2.0:** веб-конструктор со светлой и тёмной темой + обновлённое десктоп-окно с боковой навигацией, живым фильтром «Только найденные на этом ПК» и сохранением **классической версии** (`Classic`) для любителей минимализма.

---

## Быстрый старт (без терминала и установки программ)

1. Откройте раздел **[Releases](../../releases)** справа на странице репозитория и скачайте готовый файл (доступны **2 варианта интерфейса** с одинаковыми функциями 2.0):
   - **Windows:** `Kovcheg-Windows.exe` *(новый интерфейс 2.0)* или `Kovcheg-Classic-Windows.exe` *(классический минимализм)*
   - **macOS:** `Kovcheg-macOS.zip` или `Kovcheg-Classic-macOS.zip`
   - **Linux:** `Kovcheg-Linux` или `Kovcheg-Classic-Linux`
2. Выберите сценарий (**«Windows → Linux»**, **«Архив прошлой жизни»** или **«ИИ и проекты»**), укажите внешний диск (по умолчанию `~/Kovcheg_Backups`, чтобы не сохранять архив внутрь Рабочего стола).
3. Загляните во вкладку **«Радар проектов»** — отметьте нужные проекты из Cursor / Codex / VS Code, чтобы они тоже вошли в архив без `node_modules`.
4. Нажмите **«Собрать архив 2.0»**. Программа только **копирует** файлы (ничего не удаляет на старом ПК).
5. На новой системе откройте **`ОТКРЫТЬ_АРХИВ.html`** внутри папки или запустите **Ковчег** для восстановления (с автоматическим переводом путей Windows ↔ Linux) и сверки программ.

> **Важно при переезде Windows → Linux:** пароли в Chrome/Edge/Brave/Яндекс на Windows зашифрованы ключом Windows (DPAPI), поэтому перед удалением Windows откройте `chrome://password-manager/settings` и нажмите **«Экспорт паролей»** в CSV. В Firefox (`key4.db` + `logins.json`) пароли переносятся на Linux автоматически.

---

## Для разработчиков и системных администраторов (CLI)

Работает на чистом Python 3.8+ (без сторонних пакетов и без интернета):

```bash
# Десктоп-окно 2.0 (современный вид или классический минимализм)
python3 desktop/kovcheg_gui.py
python3 desktop/kovcheg_classic_gui.py

# Консольный сбор для переезда Windows -> Linux вместе с найденными проектами
python3 desktop/kovcheg_cli.py collect --preset win_to_linux --include-projects --out ~/Kovcheg_Backups

# Полный архив «прошлой жизни» со старого Linux с шифрованием .kovcheg
python3 desktop/kovcheg_cli.py collect --preset old_life --include-projects --zip --encrypt

# Найти все проекты на диске (Cursor / VS Code / Codex / Git)
python3 desktop/kovcheg_cli.py scan-projects

# Поиск по папке с несколькими старыми архивами (Windows + старые Linux)
python3 desktop/kovcheg_cli.py vault-search ~/Old_Archives cursor

# Восстановление (сначала dry-run) и сверка установленных программ
python3 desktop/kovcheg_cli.py restore ~/Kovcheg_Backups/Old_PC_2026-12-10 --dry-run
python3 desktop/kovcheg_cli.py diff ~/Kovcheg_Backups/Old_PC_2026-12-10 --missing-only
```

### Веб-конструктор и инспектор архивов

```bash
npm install
npm run dev
```

### Автоматическая сборка релизов (GitHub Actions)

- `.github/workflows/release.yml` — при запуске **Actions → Build & Release Desktop Binaries → Run workflow** (например, тег `v2.0.0`) собирает 6 готовых бинарников: `Modern` + `Classic` для **Windows**, **macOS** и **Linux**.
- `.github/workflows/pages.yml` — публикует веб-интерфейс Ковчег 2.0 на **GitHub Pages**.

## Лицензия

[MIT](LICENSE)
