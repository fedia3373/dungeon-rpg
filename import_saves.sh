#!/usr/bin/env bash
# Run with both servers stopped, before first launch.
set -eu
cd "$(dirname "$0")"
umask 077
source_dir="${1:-$HOME/my_game_work}"
if [ ! -f "$source_dir/players_data.json" ] && [ ! -f "$source_dir/accounts.json" ]; then
 echo "Не нашёл сохранения в $source_dir. Для новой игры запусти bash start.sh"; exit 1
fi
node - "$source_dir" <<'JS'
const fs=require("fs"),path=require("path");
const src=process.argv[2],files=["accounts.json","players_data.json","market_data.json","crystal_market_data.json"];
for(const f of files){
 if(fs.existsSync(f))throw Error("Уже есть "+f+". Перенос остановлен без замены.");
 const file=path.join(src,f);
 if(fs.existsSync(file))JSON.parse(fs.readFileSync(file,"utf8"));
}
const added=[];
try {
 for(const f of files){
  const file=path.join(src,f);if(!fs.existsSync(file))continue;
  fs.copyFileSync(file,f,fs.constants.COPYFILE_EXCL);added.push(f);fs.chmodSync(f,0o600);
 }
 console.log("Скопированы",added.join(", "));
}catch(e){for(const f of added)fs.unlinkSync(f);throw e}
JS
