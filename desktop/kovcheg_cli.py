#!/usr/bin/env python3
"""
Ковчег CLI — Консольная оффлайн-утилита для разработчиков и системных администраторов.
Собирает файлы, браузеры, ключи, конфиги IDE и списки пакетов (winget/brew/apt/pip/npm)
в одну папку с manifest.json и SHA-256 без запуска GUI.

Примеры:
  python3 desktop/kovcheg_cli.py collect --preset dev --out ~/Desktop --max-mb 500
  python3 desktop/kovcheg_cli.py collect --preset all --zip --encrypt
  python3 desktop/kovcheg_cli.py restore ~/Desktop/PC_Migration_2026-12-08 --dry-run
"""

import argparse
import getpass
import json
import os
import platform
import shutil
import socket
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from kovcheg_gui import (
    CATALOG,
    HEAVY_EXCLUDES,
    compare_installed_apps,
    decrypt_file_kovcheg,
    encrypt_file_kovcheg,
    expand_dst,
    expand_src,
    export_it_snapshots,
    file_sha256,
    is_excluded,
    is_kovcheg_bundle_dir,
)

DEV_PRESET_IDS = {
    "documents",
    "desktop",
    "downloads",
    "chrome",
    "firefox",
    "ssh",
    "gnupg",
    "gitconfig",
    "shell_rc",
    "cloud_cli",
    "docker_config",
    "vpn_configs",
    "hosts_file",
    "npm_pip_rc",
    "vscode",
    "cursor",
    "jetbrains",
    "nvim",
    "postman",
    "telegram",
    "dbeaver",
    "fonts",
    "aws_cli",
    "wsl_config",
}


def cmd_collect(args: argparse.Namespace) -> None:
    sys_key = platform.system().lower()
    if sys_key not in ("windows", "darwin", "linux"):
        sys_key = "linux"

    ts = datetime.now().strftime("%Y-%m-%d_%H%M")
    bundle_dir = Path(args.out).expanduser().resolve() / f"{args.name}_{ts}"
    bundle_dir.mkdir(parents=True, exist_ok=True)
    bundle_resolved = bundle_dir.resolve()
    (bundle_dir / "manifest.json").write_text(
        json.dumps({"schema_version": "1.1", "bundle_name": args.name, "status": "in_progress"}, ensure_ascii=False),
        encoding="utf-8",
    )

    max_bytes = args.max_mb * 1024 * 1024 if args.max_mb > 0 else 0
    extra_excludes = [s.strip() for s in args.exclude.split(",") if s.strip()]

    password = ""
    if args.encrypt:
        password = getpass.getpass("Пароль для шифрования .kovcheg: ")
        if not password:
            print("Пароль не может быть пустым.")
            sys.exit(1)

    selected = []
    for item in CATALOG:
        if sys_key not in item["paths"]:
            continue
        if args.preset == "all":
            selected.append(item)
        elif args.preset == "dev" and item["id"] in DEV_PRESET_IDS:
            selected.append(item)
        elif args.preset == "default" and item.get("default"):
            selected.append(item)

    if args.extra:
        for idx, raw_path in enumerate(args.extra, start=1):
            p = Path(raw_path).expanduser()
            selected.append({
                "id": f"cli_extra_{idx}",
                "name": f"Extra: {p.name}",
                "bundle_path": f"07_Custom/{p.name}",
                "paths": {sys_key: str(p)},
                "exclude": [],
                "preserve_permissions": True,
            })

    manifest_entries = []
    total_files = 0
    total_bytes = 0

    for item in selected:
        src = expand_src(item["paths"][sys_key])
        dst = bundle_dir / item["bundle_path"]
        excludes = list(set(HEAVY_EXCLUDES + item.get("exclude", []) + extra_excludes))
        print(f"[+] {item['name']} ({src})")

        if not src.exists():
            print("    [Не найдено — пропуск]")
            manifest_entries.append({
                "id": item["id"],
                "name": item["name"],
                "source_path": str(src),
                "bundle_path": item["bundle_path"],
                "target_restore_path": item["paths"][sys_key],
                "status": "not_found",
                "files_copied": 0,
                "bytes_copied": 0,
            })
            continue

        src_resolved = src.resolve()
        if src_resolved == bundle_resolved or bundle_resolved in src_resolved.parents:
            print("    [Пропуск: папка назначения внутри пути сбора]")
            continue

        fc, bc = 0, 0
        sha_samples: dict[str, str] = {}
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
        print(f"    Файлов: {fc} ({bc / (1024 * 1024):.2f} МБ)")
        manifest_entries.append({
            "id": item["id"],
            "name": item["name"],
            "source_path": str(src),
            "bundle_path": item["bundle_path"],
            "target_restore_path": item["paths"][sys_key],
            "preserve_permissions": bool(item.get("preserve_permissions", False)),
            "status": "collected",
            "files_copied": fc,
            "bytes_copied": bc,
            "sha256_sample": sha_samples,
        })

    snapshots = export_it_snapshots(bundle_dir)
    manifest = {
        "schema_version": "1.1",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "hostname": socket.gethostname(),
        "source_os": f"{platform.system()} {platform.release()}",
        "bundle_name": args.name,
        "total_files": total_files,
        "total_size_bytes": total_bytes,
        "entries": manifest_entries,
        "system_snapshots": snapshots,
    }
    (bundle_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"\nГотово: {total_files} файлов ({total_bytes / (1024 * 1024):.2f} МБ) -> {bundle_dir}")

    if args.zip or args.encrypt:
        zpath = Path(shutil.make_archive(str(bundle_dir), "zip", root_dir=bundle_dir.parent, base_dir=bundle_dir.name))
        if args.encrypt:
            epath = zpath.with_suffix(".zip.kovcheg")
            encrypt_file_kovcheg(zpath, epath, password)
            zpath.unlink(missing_ok=True)
            print(f"Создан шифроархив: {epath}")
        else:
            print(f"Создан ZIP: {zpath}")


def cmd_restore(args: argparse.Namespace) -> None:
    src = Path(args.source).expanduser().resolve()
    work_dir = src
    if src.is_file() and src.suffix == ".kovcheg":
        pwd = getpass.getpass("Пароль от архива .kovcheg: ")
        tmp_zip = src.with_suffix(".zip")
        decrypt_file_kovcheg(src, tmp_zip, pwd)
        with zipfile.ZipFile(tmp_zip, "r") as zf:
            zf.extractall(src.parent)
        tmp_zip.unlink(missing_ok=True)
        candidate = src.parent / src.stem.replace(".zip", "")
        work_dir = candidate if candidate.exists() else src.parent

    mfile = work_dir / "manifest.json"
    if not mfile.exists():
        print(f"manifest.json не найден в {work_dir}")
        sys.exit(1)

    manifest = json.loads(mfile.read_text(encoding="utf-8"))
    for entry in manifest.get("entries", []):
        bsrc = work_dir / entry["bundle_path"]
        if not bsrc.exists():
            continue
        dst = expand_dst(entry.get("target_restore_path") or entry["source_path"])
        print(f"{'[DRY-RUN] ' if args.dry_run else ''}-> {entry['name']} => {dst}")
        if args.dry_run:
            continue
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


def cmd_diff(args: argparse.Namespace) -> None:
    src = Path(args.source).expanduser().resolve()
    json_path = src if src.is_file() else (src / "06_System_Packages" / "installed_apps.json")
    if not json_path.exists():
        alt = src / "installed_apps.json"
        if alt.exists():
            json_path = alt
    if not json_path.exists():
        print(f"installed_apps.json не найден в {src}")
        sys.exit(1)

    data = json.loads(json_path.read_text(encoding="utf-8"))
    old_apps = data.get("apps", [])
    missing, installed = compare_installed_apps(old_apps)

    print(f"Старый ПК: {data.get('hostname')} ({data.get('source_os')})")
    print(f"Всего было: {len(old_apps)} | Уже установлено: {len(installed)} | Осталось поставить: {len(missing)}")
    print("=" * 68)
    print(f"\n[-] Ещё не установлено ({len(missing)}):")
    for idx, app in enumerate(missing, start=1):
        ver = f" ({app['version']})" if app.get("version") else ""
        print(f"  {idx:>3}. {app['name']}{ver}")

    if not args.missing_only:
        print(f"\n[+] Уже установлено ({len(installed)}):")
        for idx, app in enumerate(installed, start=1):
            print(f"  {idx:>3}. {app['name']}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Ковчег CLI — Оффлайн сбор и перенос системы")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_col = sub.add_parser("collect", help="Собрать файлы, браузеры и конфиги в одну папку")
    p_col.add_argument("--preset", choices=["default", "dev", "all"], default="dev", help="Набор модулей")
    p_col.add_argument("--out", default=".", help="Куда сохранить папку переноса")
    p_col.add_argument("--name", default="PC_Migration", help="Имя папки переноса")
    p_col.add_argument("--max-mb", type=int, default=500, help="Макс. размер 1 файла в МБ (0=без лимита)")
    p_col.add_argument("--exclude", default="*.iso,*.dmg", help="Маски исключений через запятую")
    p_col.add_argument("--extra", nargs="*", help="Дополнительные папки или файлы")
    p_col.add_argument("--zip", action="store_true", help="Упаковать в .zip")
    p_col.add_argument("--encrypt", action="store_true", help="Зашифровать в .kovcheg")

    p_res = sub.add_parser("restore", help="Восстановить данные из папки или .kovcheg")
    p_res.add_argument("source", help="Путь к папке с manifest.json или файлу .kovcheg")
    p_res.add_argument("--dry-run", action="store_true", help="Только предпросмотр без записи")

    p_diff = sub.add_parser("diff", help="Сверить установленные программы со старым ПК")
    p_diff.add_argument("source", help="Путь к папке переноса или файлу installed_apps.json")
    p_diff.add_argument("--missing-only", action="store_true", help="Показать только недостающие программы")

    args = parser.parse_args()
    if args.cmd == "collect":
        cmd_collect(args)
    elif args.cmd == "restore":
        cmd_restore(args)
    else:
        cmd_diff(args)


if __name__ == "__main__":
    main()
