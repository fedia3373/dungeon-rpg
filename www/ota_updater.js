window.checkAndDownloadUpdates = async function(serverHttpBase, onStatus) {
  try {
    if (!("caches" in window)) return false;
    const base = serverHttpBase.replace(/^ws/, "http").replace(/\/$/, "");
    if (onStatus) onStatus("Проверка обновлений...");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(base + "/manifest.json?t=" + Date.now(), { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return false;

    const data = await res.json();
    const remoteFiles = data.files || {};
    const localHashes = JSON.parse(localStorage.getItem("rpg_file_hashes") || "{}");
    const toUpdate = [];

    for (const [fpath, hash] of Object.entries(remoteFiles)) {
      if (localHashes[fpath] !== hash) toUpdate.push({ fpath, hash });
    }
    if (toUpdate.length === 0) return false;

    const cache = await caches.open("rpg-ota-assets-v1");
    for (let i = 0; i < toUpdate.length; i++) {
      const item = toUpdate[i];
      if (onStatus) onStatus("Обновление: " + (i + 1) + "/" + toUpdate.length);
      const fRes = await fetch(base + "/" + item.fpath + "?t=" + Date.now());
      if (fRes.ok) {
        await cache.put(new Request(item.fpath), fRes.clone());
        localHashes[item.fpath] = item.hash;
      }
    }
    localStorage.setItem("rpg_file_hashes", JSON.stringify(localHashes));
    return true;
  } catch (e) {
    return false;
  }
};
