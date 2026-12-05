if ((localStorage.getItem("rpg_server_url") || "").includes("loca.lt")) {
  localStorage.removeItem("rpg_server_url");
}
window.GAME_SERVER_URL = localStorage.getItem("rpg_server_url") || "ws://127.0.0.1:8000";
