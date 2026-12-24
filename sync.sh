#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
for f in www/*.js www/index.html; do cp "$(basename "$f")" "$f"; done
cp assets/avatar.png www/assets/avatar.png
npm test
echo "Клиент www обновлён локально. Публикация не выполнялась."
