import os
import zipfile
from pathlib import Path
from datetime import datetime

ROOT = Path.cwd()
OUTPUT = Path.home() / "game_review.zip"

EXTENSIONS = {
    ".js", ".mjs", ".cjs",
    ".html", ".htm", ".css",
    ".json", ".md", ".txt",
    ".py", ".sh", ".xml",
    ".yml", ".yaml", ".toml"
}

SKIP_DIRS = {
    "node_modules", ".git", ".cache",
    "__pycache__", "dist", "build",
    ".next", "coverage"
}

SKIP_FILES = {
    "players_data.json",
    ".env", ".env.local",
    "id_rsa", "id_ed25519",
    "game_review.txt"
}

MAX_FILE_SIZE = 2 * 1024 * 1024
MAX_TOTAL_SIZE = 40 * 1024 * 1024

files = []
total = 0

for folder, dirs, names in os.walk(ROOT):
    dirs[:] = [
        d for d in dirs
        if d not in SKIP_DIRS and not d.startswith(".")
    ]

    for name in names:
        path = Path(folder) / name
        rel = path.relative_to(ROOT)

        if name in SKIP_FILES or name.startswith(".env"):
            continue

        if path.suffix.lower() not in EXTENSIONS:
            continue

        try:
            size = path.stat().st_size
        except OSError:
            continue

        if size > MAX_FILE_SIZE:
            print("Пропущен большой файл:", rel, size)
            continue

        if total + size > MAX_TOTAL_SIZE:
            print("Достигнут лимит размера, пропуск:", rel)
            continue

        files.append(path)
        total += size

print("Найдено файлов:", len(files))
print("Общий размер исходников:", round(total / 1024 / 1024, 2), "MB")

with zipfile.ZipFile(OUTPUT, "w", zipfile.ZIP_DEFLATED) as z:
    manifest = [
        "GAME REVIEW BUNDLE",
        "Created: " + datetime.now().isoformat(),
        "Project: " + str(ROOT),
        "",
        "FILES:"
    ]

    for path in sorted(files):
        rel = path.relative_to(ROOT)
        try:
            z.write(path, "project/" + str(rel))
            manifest.append(str(rel))
        except Exception as e:
            print("Ошибка:", rel, e)

    z.writestr(
        "MANIFEST.txt",
        "\n".join(manifest)
    )

print()
print("АРХИВ СОЗДАН:", OUTPUT)
print("Размер:", round(OUTPUT.stat().st_size / 1024 / 1024, 2), "MB")
print("Готово!")
