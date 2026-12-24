"use strict";

// Economy fields must come from the server's previously stored profile.
// Client saveProfile messages may update presentation/progression fields, but
// cannot mint currency or replace inventory/equipment.
function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function preserveProtectedEconomy(cleanProfile, storedProfile) {
  const clean = isPlainObject(cleanProfile) ? cleanProfile : {};
  const stored = isPlainObject(storedProfile) ? storedProfile : {};

  // Remove client-supplied values even when no trusted value exists yet.
  delete clean.gold;
  delete clean.crystals;
  delete clean.bag;
  delete clean.equip;

  if (Number.isFinite(stored.gold) && stored.gold >= 0) {
    clean.gold = stored.gold;
  }
  if (Number.isFinite(stored.crystals) && stored.crystals >= 0) {
    clean.crystals = stored.crystals;
  }
  if (Array.isArray(stored.bag)) {
    clean.bag = JSON.parse(JSON.stringify(stored.bag));
  }
  if (isPlainObject(stored.equip)) {
    clean.equip = JSON.parse(JSON.stringify(stored.equip));
  }
  return clean;
}

module.exports = { preserveProtectedEconomy };
