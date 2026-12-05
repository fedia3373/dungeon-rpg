#!/data/data/com.termux/files/usr/bin/bash

# Текущая дата и время для имени копии
DATE=$(date +"%Y-%m-%d_%H-%M-%S")

# Папки для сохранения бэкапов
LOCAL_BACKUP="$HOME/my_game_backups/backup_$DATE"
PHONE_BACKUP="/sdcard/my_game_backups/backup_$DATE"

mkdir -p "$LOCAL_BACKUP"
mkdir -p "$PHONE_BACKUP"

# Копируем индексный файл и всю папку со спрайтами
cp -r "$HOME/my_game/index.html" "$HOME/my_game/game.js" "$HOME/my_game/astar.js" "$HOME/my_game/xp_system.js" "$HOME/my_game/combat_text.js" "$HOME/my_game/respawn_system.js" "$HOME/my_game/equipment.js" "$HOME/my_game/server.js" "$HOME/my_game/multiplayer.js" "$HOME/my_game/chat.js" "$LOCAL_BACKUP/"
cp -r "$HOME/my_game/assets" "$LOCAL_BACKUP/"

cp -r "$HOME/my_game/index.html" "$HOME/my_game/game.js" "$HOME/my_game/astar.js" "$HOME/my_game/xp_system.js" "$HOME/my_game/combat_text.js" "$HOME/my_game/respawn_system.js" "$HOME/my_game/equipment.js" "$HOME/my_game/server.js" "$HOME/my_game/multiplayer.js" "$HOME/my_game/chat.js" "$PHONE_BACKUP/"
cp -r "$HOME/my_game/assets" "$PHONE_BACKUP/"

# Также обновляем папку "latest" в памяти телефона для быстрого доступа
rm -rf "/sdcard/my_game_backups/latest"
mkdir -p "/sdcard/my_game_backups/latest"
cp -r "$HOME/my_game/index.html" "$HOME/my_game/game.js" "$HOME/my_game/astar.js" "$HOME/my_game/xp_system.js" "$HOME/my_game/combat_text.js" "$HOME/my_game/respawn_system.js" "$HOME/my_game/equipment.js" "$HOME/my_game/server.js" "$HOME/my_game/multiplayer.js" "$HOME/my_game/chat.js" "/sdcard/my_game_backups/latest/" && cp "$HOME/my_game/game.js" "$HOME/my_game/astar.js" "$HOME/my_game/xp_system.js" "$HOME/my_game/combat_text.js" "$HOME/my_game/respawn_system.js" "$HOME/my_game/equipment.js" "$HOME/my_game/server.js" "$HOME/my_game/multiplayer.js" "$HOME/my_game/chat.js" "/sdcard/my_game_backups/latest/"
cp -r "$HOME/my_game/assets" "/sdcard/my_game_backups/latest/" && cp "$HOME/my_game/game.js" "$HOME/my_game/astar.js" "$HOME/my_game/xp_system.js" "$HOME/my_game/combat_text.js" "$HOME/my_game/respawn_system.js" "$HOME/my_game/equipment.js" "$HOME/my_game/server.js" "$HOME/my_game/multiplayer.js" "$HOME/my_game/chat.js" "/sdcard/my_game_backups/latest/"

echo "Готово! Проект сохранен в:"
echo "1) $LOCAL_BACKUP"
echo "2) $PHONE_BACKUP (и в папку latest в памяти телефона)"
