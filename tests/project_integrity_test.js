"use strict";
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const root = path.resolve(__dirname, "..");

// Validate every project JSON file (excluding intentionally opaque archives).
function walk(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith(".") || ent.name === "node_modules" || ent.name === "www") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walk(full));
    else if (ent.isFile() && ent.name.endsWith(".json")) out.push(full);
  }
  return out;
}
for (const file of walk(root)) JSON.parse(fs.readFileSync(file, "utf8"));

// Backward-compatible legacy account schema must still authenticate.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "elveria-account-test-"));
try {
  const crypto = require("crypto");
  const salt = "0123456789abcdef0123456789abcdef";
  const password = "LegacyPassphrase-2026!";
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex");
  fs.writeFileSync(path.join(tmp, "accounts.json"), JSON.stringify({ version: 1, accounts: { legacyuser: { display: "LegacyUser", salt, hash, createdAt: 1 } } }));
  fs.copyFileSync(path.join(root, "accounts.js"), path.join(tmp, "accounts.js"));
  const accounts = require(path.join(tmp, "accounts.js"));
  const login = accounts.login("LegacyUser", password);
  assert.strictEqual(login.ok, true, "legacy hash schema should authenticate");
  assert.strictEqual(login.username, "LegacyUser");
  assert.strictEqual(login.isAdmin, false);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

const active=[require("../map_data.json"),...fs.readdirSync(path.join(root,"maps")).filter(n=>n.endsWith(".json")).map(n=>require("../maps/"+n))];
assert.equal(active.length,9);assert.equal(new Set(active.map(m=>m.id)).size,9);
assert.equal(active.flatMap(m=>m.landmarks).length,24);
assert.equal(active.flatMap(m=>m.mobs).length,15);
assert(active.every(m=>m.portals.every(p=>p.edge&&active.some(n=>n.id===p.targetMapId))));
console.log("integrity: nine sectors, 24 landmarks, 15 monsters");
