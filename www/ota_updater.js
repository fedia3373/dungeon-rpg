// Умный загрузчик обновлений кода и графики (OTA) для APK и браузера
window.checkAndDownloadUpdates = async function(serverHttpBase, onStatus) {
  try {
    const base = serverHttpBase.replace(/^ws/, "http").replace(/\/$/, "");
    if (onStatus) onStatus("Проверка обновлений...");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(base + "/manifest.json?t=" + Date.now(), { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return false;

    const data = await res.json();
    const remoteFiles = data.files || {};
    const localHashes = JSON.parse(localStorage.getItem("rpg_file_hashes") || "{}");
    const toUpdate = [];

    for (const [fpath, hash] of Object.entries(remoteFiles)) {
      if (localHashes[fpath] !== hash) {
        toUpdate.push({ fpath, hash });
      }
    }

    if (toUpdate.length === 0) return false;

    const cache = await caches.open("rpg-ota-assets-v1");
    for (let i = 0; i < toUpdate.length; i++) {
      const item = toUpdate[i];
      if (onStatus) onStatus("Обновление: " + (i + 1) + " / " + toUpdate.length);
      const fileUrl = base + "/" + item.fpath;
      const fRes = await fetch(fileUrl + "?t=" + Date.now());
      if (fRes.ok) {
        // Сохраняем в кэш по относительному пути приложения, чтобы браузер/APK брал файл локально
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

// Перехватываем загрузку картинок (Image.src), чтобы подставлять обновленные картинки из Cache API
if ("caches" in window) {
  const imgDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  Object.defineProperty(HTMLImageElement.prototype, "src", {
    get: function() { return imgDesc.get.call(this); },
    set: function(val) {
      const self = this;
      if (typeof val === "string" && val.startsWith("assets/")) {
        caches.open("rpg-ota-assets-v1").then(cache => cache.match(val)).then(match => {
          if (match) {
            match.blob().then(blob => {
              imgDesc.set.call(self, URL.createObjectURL(blob));
            });
          } else {
            imgDesc.set.call(self, val);
          }
        }).catch(() => imgDesc.set.call(self, val));
      } else {
        imgDesc.set.call(self, val);
      }
    }
  });
}

if ("serviceWorker" in navigator) { navigator.serviceWorker.register("sw.js").catch(() => {}); }
