# Ковчег — Оффлайн сбор и перенос системы

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Platforms](https://img.shields.io/badge/OS-Windows%20%7C%20macOS%20%7C%20Linux-slate.svg)
![Offline](https://img.shields.io/badge/Mode-100%25%20Offline-16a34a.svg)

Утилита для быстрого переезда на новый компьютер или переустановки ОС: собирает все важные личные файлы, браузеры, мессенджеры, ключи и настройки программ в **одну переносимую папку** с сохранением структуры, прав доступа и контрольных сумм.

Работает **100% локально и оффлайн** — без облачных серверов, аккаунтов и отправки файлов в интернет.

![Веб-конструктор Ковчег](docs/preview-web.png)

---

## Для обычных пользователей (без терминала и установки программ)

1. Откройте раздел **[Releases](../../releases)** справа на странице репозитория и скачайте готовый файл для вашего компьютера:
   - **Windows:** `Kovcheg-Windows.exe`
   - **macOS:** `Kovcheg-macOS.zip` (распакуйте и откройте `Kovcheg-macOS.app`)
   - **Linux:** `Kovcheg-Linux`
   *(Если Windows SmartScreen или macOS Gatekeeper покажет предупреждение о новом приложении — нажмите «Подробнее → Выполнить в любом случае» на Windows или правый клик → «Открыть» на macOS.)*
2. На вкладке **«1. Собрать с этого ПК»** отметьте нужные пункты (или оставьте стандартный набор: Документы, Рабочий стол, Загрузки, Изображения, Chrome, Firefox, Telegram, шрифты), выберите флешку или внешний диск и нажмите **«Собрать всё в одну папку»**.
3. По желанию поставьте галочку **«Зашифровать паролем (.kovcheg)»**, чтобы защитить флешку.
4. На новом компьютере откройте **Ковчег**, перейдите на вкладку **«2. Восстановить на новом ПК»** и укажите перенесённую папку (или `.kovcheg`-архив).

![Десктоп-окно Ковчег](docs/preview-desktop.png)

### Частые вопросы

- **Куда-то загружаются мои файлы?** Нет. Программа не обращается к интернету и копирует файлы только туда, куда вы укажете (например, на вашу флешку).
- **Перенесутся ли пароли из браузера?** В **Mozilla Firefox** закладки, история и пароли (`key4.db` + `logins.json`) переносятся полностью. В **Google Chrome / Edge / Яндекс Браузере** переносятся закладки, история и расширения, а для паролей на другом ПК лучше дополнительно нажать в браузере *«Экспорт паролей»* в CSV (так как Chrome шифрует базу паролей ключом старой Windows/macOS).
- **А если в Загрузках лежат фильмы по 10 ГБ?** По умолчанию включён лимит `500 МБ` на один файл и пропуск образов `*.iso, *.dmg` — тяжёлый мусор и кэш браузеров пропускаются автоматически.

---

## Что собирает утилита

- **Личные файлы:** `Documents`, `Desktop`, `Downloads` (с фильтром по размеру), `Pictures` и любые пользовательские папки.
- **Браузеры:** профили, закладки, история, настройки и расширения **Google Chrome**, **Mozilla Firefox** (вместе с `key4.db` + `logins.json`), **Brave**, **Microsoft Edge**, **Яндекс Браузер**, **Safari**.
- **Ключи, сеть и терминал:** `~/.ssh` и `~/.gnupg` (с автоматическим восстановлением прав `chmod 700/600` при переносе), `~/.aws`, `.wslconfig`, `.gitconfig`, `.zshrc`/`.bashrc`/Windows Terminal, `.kube`, `.docker/config.json`, профили OpenVPN/WireGuard, файл `hosts`, `.npmrc`.
- **IDE и инструменты:** VS Code (вместе с экспортом списка расширений), Cursor, JetBrains, Neovim, Obsidian, Postman, Termius.
- **Мессенджеры и софт:** Telegram Desktop (`tdata`), Discord, Thunderbird, OBS Studio, DBeaver, FileZilla, локальные сохранения Steam (`userdata`), пользовательские шрифты.
- **Снимки системных пакетов:** `winget`, `Homebrew (Brewfile)`, `dpkg/apt`, `pacman`, `flatpak`, `pip3 freeze`, `npm -g`, `crontab -l`.
- **Метаданные и защита:** единый `manifest.json` с исходными и целевыми путями, контрольными суммами **SHA-256** и опциональным шифрованием в `.kovcheg` (PBKDF2-HMAC-SHA256 + HMAC).

---

## Для разработчиков и DevOps (CLI + Веб-конструктор)

### Запуск из исходников (Python 3, без зависимостей)

```bash
# Оффлайн GUI-окно
python3 desktop/kovcheg_gui.py

# Консольный режим (работает даже на серверах без tkinter/GUI)
python3 desktop/kovcheg_cli.py collect --preset dev --out ~/Desktop --max-mb 500 --encrypt
python3 desktop/kovcheg_cli.py collect --preset all --extra ~/Projects ~/.config/alacritty --zip
python3 desktop/kovcheg_cli.py restore ~/Desktop/PC_Migration_2026-12-08 --dry-run
```

### Веб-конструктор кросс-ОС наборов

Генерирует индивидуальный оффлайн-комплект скриптов (`.bat`, `.command`, PowerShell, Bash, Python + инспектор готового `manifest.json`):

```bash
npm install
npm run dev
```

### Автоматическая сборка через GitHub Actions

- `.github/workflows/release.yml` — при создании тега (`git tag v1.0.0 && git push origin v1.0.0`) или ручном запуске через **Actions → Run workflow** собирает исполняемые файлы для **Windows**, **macOS** и **Linux**.
- `.github/workflows/pages.yml` — публикует статический веб-конструктор на **GitHub Pages** при обновлении ветки `main`.

## Лицензия

[MIT](LICENSE)
