// Run after npm install: node tests/profile_transaction_test.js
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const projectRoot = path.resolve(__dirname, "..");
const temp = fs.mkdtempSync(path.join(projectRoot, ".profile-api-test-"));

try {
  fs.copyFileSync(path.join(projectRoot, "server_safe_rooms_patch.js"),
                  path.join(temp, "server_safe_rooms_patch.js"));
  fs.copyFileSync(path.join(projectRoot, "profile_economy_guard.js"),
                  path.join(temp, "profile_economy_guard.js"));
  fs.writeFileSync(path.join(temp, "players_data.json"), JSON.stringify({
    admin: { name: "Admin", gold: 2555, bag: [{ id: "potion", count: 2 }] },
    alil: { name: "Alil", gold: 2075, bag: [] }
  }));

  // The profile API does not open a socket; provide a minimal ws constructor
  // so this unit test runs offline without installing network dependencies.
  const Module = require("module");
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (request === "ws") return { Server: class FakeWebSocketServer {} };
    return originalLoad.call(this, request, parent, isMain);
  };
  const safePatch = require(path.join(temp, "server_safe_rooms_patch.js"));
  safePatch.install();

  const api = globalThis.__RPG_PROFILE_API__;
  if (!api || typeof api.transactMany !== "function" || typeof api.flushNow !== "function") {
    throw new Error("Profile transaction API is unavailable");
  }

  const before = api.getByName("Admin");
  const rejected = api.transactMany(["Admin", "Alil"], drafts => {
    drafts.admin.gold -= 100;
    drafts.alil.gold += 100;
    return false;
  });
  if (rejected.ok || api.getByName("Admin").gold !== before.gold) {
    throw new Error("Rejected transaction was not rolled back");
  }

  const committed = api.transactMany(["Admin", "Alil"], drafts => {
    drafts.admin.gold -= 100;
    drafts.alil.gold += 100;
  });
  if (!committed.ok) throw new Error("Valid multi-profile transaction failed");
  if (api.getByName("Admin").gold !== 2455 || api.getByName("Alil").gold !== 2175) {
    throw new Error("Committed profile values are incorrect");
  }

  // Returned snapshots must not mutate the server's in-memory profile.
  const snapshot = api.getByName("Admin");
  snapshot.gold = 1;
  if (api.getByName("Admin").gold !== 2455) throw new Error("Read snapshot is mutable");

  const xpResult = api.grantExperience("Admin", 150);
  if (!xpResult.ok) throw new Error("Server XP grant failed");
  const adminAfterXp = api.getByName("Admin");
  if (adminAfterXp.xp !== 50 || adminAfterXp.level !== 2 || adminAfterXp.maxXp !== 140 || adminAfterXp.maxHp !== 125 || adminAfterXp.baseDamage !== 15) {
    throw new Error("Server XP progression calculation is incorrect: " + JSON.stringify(adminAfterXp));
  }

  if (!api.flushNow()) throw new Error("Synchronous profile flush failed");
  const disk = JSON.parse(fs.readFileSync(path.join(temp, "players_data.json"), "utf8"));
  if (disk.admin.gold !== 2455 || disk.alil.gold !== 2175 || disk.admin.xp !== 50 || disk.admin.level !== 2) {
    throw new Error("Persisted values do not match committed values");
  }

  console.log("PASS: rollback, multi-profile commit, detached snapshots, server XP grant, level-up, atomic disk flush");
} finally {
  try { fs.rmSync(temp, { recursive: true, force: true }); } catch (_) {}
  process.exitCode = 0;
}
