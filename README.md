# Ковчег — Оффлайн сбор и перенос системы

Утилита для сбора всех важных данных компьютера в **одну переносимую папку** с сохранением настроек приложений, прав доступа и метаданных для лёгкого переезда на новую систему (**Windows**, **macOS**, **Linux**).

Работает **полностью локально и оффлайн** — без облачных серверов, аккаунтов и отправки файлов в интернет.

## Что собирает утилита

- **Личные файлы:** `Documents`, `Desktop`, `Downloads` (с фильтром по максимальному размеру файла), `Pictures` и любые пользовательские папки.
- **Браузеры:** профили, закладки, история, настройки и расширения **Google Chrome**, **Mozilla Firefox** (включая пароли `key4.db` + `logins.json`), **Brave**, **Microsoft Edge**, **Яндекс Браузер**, **Safari**.
- **Ключи, сеть и терминал:** `~/.ssh` и `~/.gnupg` (с автоматическим восстановлением прав `chmod 700/600` при переносе), `.gitconfig`, `.zshrc`/`.bashrc`/Windows Terminal, `.kube`, `.docker/config.json`, профили OpenVPN/WireGuard, системный файл `hosts`, `.npmrc`.
- **IDE и инструменты:** VS Code (вместе с экспортом списка расширений), Cursor, JetBrains, Neovim, Obsidian, Postman, Termius.
- **Мессенджеры и софт:** Telegram Desktop (`tdata`), Discord, Thunderbird, OBS Studio, DBeaver, FileZilla, локальные сохранения Steam (`userdata`), пользовательские шрифты.
- **Списки установленных программ:** автоматический экспорт через `winget` (Windows), `brew bundle` (macOS), `dpkg`/`pacman`/`flatpak` (Linux).
- **Метаданные и защита:** единый `manifest.json` с исходными и целевыми путями, контрольными суммами **SHA-256**, опциональным шифрованием паролем в файл `.kovcheg` (PBKDF2-HMAC-SHA256 + HMAC) и автономным скриптом `restore_migration.py`.

## Быстрый старт (десктоп-программа оффлайн)

1. Перейдите в раздел **Releases** этого репозитория и скачайте готовую сборку под вашу ОС (`Kovcheg-Windows.exe`, `Kovcheg-macOS.zip` или `Kovcheg-Linux`) — **либо** запустите напрямую из исходника `desktop/kovcheg_gui.py`:
   ```bash
   python3 desktop/kovcheg_gui.py
   ```
   *(Не требует сторонних библиотек — используется только стандартная библиотека Python 3 + `tkinter`.)*
2. На вкладке **«1. Собрать с этого ПК»** отметьте нужные пункты, выберите папку назначения (или флешку) и нажмите **«Собрать всё в одну папку»**.
3. На новом компьютере откройте вкладку **«2. Восстановить на новом ПК»** (или выполните `python3 restore_migration.py --dry-run` внутри собранной папки).

## Конструктор конфигурации (локальный веб-интерфейс)

Если нужно собрать индивидуальный набор скриптов (`kovcheg_gui.py`, `collect_migration.py`, `collect_windows.ps1`, `collect_unix.sh`, `restore_migration.py`) под кросс-ОС переезд (например, с Windows на macOS или Linux):

```bash
npm install
npm run dev
```

Сборка статической версии:
```bash
npm run build
```

## Автоматическая сборка через GitHub Actions

В репозитории уже настроены два workflow:
- `.github/workflows/release.yml` — при создании тега (например, `git tag v1.0.0 && git push origin v1.0.0`) или ручном запуске собирает исполняемые файлы для **Windows**, **macOS** и **Linux** и публикует их в **GitHub Releases**.
- `.github/workflows/pages.yml` — автоматически публикует конструктор конфигурации на **GitHub Pages** при каждом `push` в ветку `main`.

## Лицензия

[MIT](LICENSE)
