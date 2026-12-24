"use strict";

// Account storage for the public RPG server.
// Passwords are stored as scrypt hashes; plaintext passwords are never written.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const FILE = path.join(__dirname, "accounts.json");
const RESERVED = new Set(["admin", "alil"]);
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
let data = { version: 1, accounts: {} };

function load() {
  if (!fs.existsSync(FILE)) return;
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, "utf8"));
    if (parsed && parsed.version === 1 && parsed.accounts && typeof parsed.accounts === "object" && !Array.isArray(parsed.accounts)) {
      data = parsed;
    } else {
      throw new Error("unsupported accounts.json format");
    }
  } catch (err) {
    // Fail closed: never overwrite a damaged account database automatically.
    throw new Error("Не удалось прочитать accounts.json: " + err.message);
  }
}

function save() {
  const tmp = FILE + ".tmp";
  const payload = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmp, payload, { encoding: "utf8", mode: 0o600 });
  try { fs.renameSync(tmp, FILE); }
  catch (err) { try { fs.unlinkSync(tmp); } catch (_) {} throw err; }
  try { fs.chmodSync(FILE, 0o600); } catch (_) {}
}

function normalize(name) { return String(name || "").normalize("NFKC").trim().toLocaleLowerCase("en-US"); }
function validate(name, password) {
  const display = String(name || "").normalize("NFKC").trim();
  if (!/^[\p{L}\p{N}_-]{3,16}$/u.test(display)) return { error: "Логин: от 3 до 16 букв, цифр, _ или -." };
  if (typeof password !== "string" || password.length < 12 || password.length > 128) return { error: "Пароль должен содержать от 12 до 128 символов." };
  return { display, key: normalize(display) };
}
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64, SCRYPT).toString("hex");
}
function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !/^[a-f0-9]+$/i.test(a) || !/^[a-f0-9]+$/i.test(b)) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

load();

function register(username, password, existingProfiles) {
  const v = validate(username, password);
  if (v.error) return { ok: false, error: v.error };
  if (RESERVED.has(v.key)) return { ok: false, error: "Это имя зарезервировано." };
  if (data.accounts[v.key]) return { ok: false, error: "Такой аккаунт уже существует." };
  if (existingProfiles && Object.prototype.hasOwnProperty.call(existingProfiles, v.key)) {
    return { ok: false, error: "Это имя занято старым персонажем. Для него нужна отдельная процедура переноса." };
  }
  const salt = crypto.randomBytes(16).toString("hex");
  data.accounts[v.key] = { username: v.display, salt, passwordHash: hashPassword(password, salt), createdAt: Date.now() };
  try { save(); }
  catch (err) { delete data.accounts[v.key]; return { ok: false, error: "Не удалось сохранить аккаунт. Попробуйте позже." }; }
  return { ok: true, username: v.display, isAdmin: false };
}

function login(username, password) {
  const v = validate(username, password);
  if (v.error) return { ok: false, error: "Неверный логин или пароль." };
  // Admin remains reserved. It can only be opened after the owner sets a server-side secret.
  if (v.key === "admin") {
    const configured = process.env.RPG_ADMIN_PASSWORD || "";
    if (configured.length >= 12 && password.length <= 128) {
      const a = crypto.createHash("sha256").update(configured, "utf8").digest();
      const b = crypto.createHash("sha256").update(password, "utf8").digest();
      if (crypto.timingSafeEqual(a, b)) return { ok: true, username: "Admin", isAdmin: true };
    }
    return { ok: false, error: "Администраторский вход пока не настроен или данные неверны." };
  }
  if (RESERVED.has(v.key)) return { ok: false, error: "Это имя зарезервировано." };
  const account = data.accounts[v.key];
  if (!account) return { ok: false, error: "Неверный логин или пароль." };
  // Backward compatibility: older archives stored display/hash rather than
  // username/passwordHash. Accept both formats without rewriting the DB.
  const storedHash = account.passwordHash || account.hash;
  const displayName = account.username || account.display || v.display;
  if (!safeEqualHex(hashPassword(password, account.salt), storedHash)) {
    return { ok: false, error: "Неверный логин или пароль." };
  }
  return { ok: true, username: displayName, isAdmin: false };
}

module.exports = { register, login, getAccountCount: () => Object.keys(data.accounts).length };
