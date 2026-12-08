# Ковчег — Оффлайн сбор и перенос системы

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Platforms](https://img.shields.io/badge/OS-Windows%20%7C%20macOS%20%7C%20Linux-slate.svg)
![Offline](https://img.shields.io/badge/Mode-100%25%20Offline-16a34a.svg)

Утилита для сбора всех важных данных компьютера в **одну переносимую папку** с сохранением настроек приложений, прав доступа и метаданных для лёгкого переезда на новую систему (**Windows**, **macOS**, **Linux**).

Работает **полностью локально и оффлайн** — без облачных серверов, аккаунтов и отправки файлов в интернет.

## Что собирает утилита

- **Личные файлы:** `Documents`, `Desktop`, `Downloads` (с фильтром по максимальному размеру файла), `Pictures` и любые пользовательские папки.
- **Браузеры:** профили, закладки, история, настройки и расширения **Google Chrome**, **Mozilla Firefox** (включая пароли `key4.db` + `logins.json`), **Brave**, **Microsoft Edge**, **Яндекс Браузер**, **Safari**.
- **Ключи, сеть и терминал:** `~/.ssh` и `~/.gnupg` (с автоматическим восстановлением прав `chmod 700/600` при переносе), `~/.aws`, `.wslconfig`, `.gitconfig`, `.zshrc`/`.bashrc`/Windows Terminal, `.kube`, `.docker/config.json`, профили OpenVPN/WireGuard, системный файл `hosts`, `.npmrc`.
- **IDE и инструменты:** VS Code (вместе с экспортом списка расширений), Cursor, JetBrains, Neovim, Obsidian, Postman, Termius.
- **Мессенджеры и софт:** Telegram Desktop (`tdata`), Discord, Thunderbird, OBS Studio, DBeaver, FileZilla, локальные сохранения Steam (`userdata`), пользовательские шрифты.
- **Снимки системных пакетов:** `winget`, `Homebrew (Brewfile)`, `dpkg/apt`, `pacman`, `flatpak`, `pip3 freeze`, `npm -g`, `crontab -l`.
- **Метаданные и защита:** единый `manifest.json` с исходными и целевыми путями, контрольными суммами **SHA-256**, опциональным шифрованием паролем в файл `.kovcheg` (PBKDF2-HMAC-SHA256 + HMAC) и автономным скриптом восстановления.

## Быстрый старт (десктоп-окно оффлайн)

1. Перейдите в раздел **Releases** репозитория и скачайте сборку под вашу ОС (`Kovcheg-Windows.exe`, `Kovcheg-macOS.zip` или `Kovcheg-Linux`) — **либо** запустите напрямую:
   ```bash
   python3 desktop/kovcheg_gui.py
   ```
   *(Не требует сторонних библиотек — используется только стандартная библиотека Python 3 + `tkinter`.)*
2. На вкладке **«1. Собрать с этого ПК»** отметьте нужные пункты, выберите папку назначения (или флешку) и нажмите **«Собрать всё в одну папку»**.
3. На новом компьютере откройте вкладку **«2. Восстановить на новом ПК»** и укажите перенесённую папку или `.kovcheg`-архив.

## Для разработчиков и DevOps (CLI)

В репозитории есть консольная утилита `desktop/kovcheg_cli.py` для автоматизации, SSH-серверов и быстрого переноса рабочего окружения:

```bash
# Собрать профиль разработчика + снимки pip/npm/brew/apt/crontab и зашифровать
python3 desktop/kovcheg_cli.py collect --preset dev --out ~/Desktop --max-mb 500 --encrypt

# Собрать всё + свои папки
python3 desktop/kovcheg_cli.py collect --preset all --extra ~/Projects ~/.config/alacritty --zip

# Безопасный предпросмотр восстановления на новом ПК (без перезаписи)
python3 desktop/kovcheg_cli.py restore ~/Desktop/PC_Migration_2026-12-08 --dry-run
```

## Конструктор конфигурации (веб-интерфейс)

Если нужно собрать индивидуальный комплект скриптов под кросс-ОС переезд (например, с Windows на macOS или Linux):

```bash
npm install
npm run dev
```

## Автоматическая сборка через GitHub Actions

- `.github/workflows/release.yml` — при создании тега (`git tag v1.0.0 && git push origin v1.0.0`) или ручном запуске через **Actions → Run workflow** собирает бинарники под **Windows**, **macOS** и **Linux** в **Releases**.
- `.github/workflows/pages.yml` — публикует статический конструктор на **GitHub Pages** при каждом `push` в ветку `main`.

## Лицензия

[MIT](LICENSE)
