const assert = require("assert");
const { preserveProtectedEconomy } = require("../profile_economy_guard");

const legacy = {
  name: "Admin",
  gold: 1234,
  bag: [{ id: "legacy-item", count: 2 }],
  equip: { weapon: "legacy-sword" }
};
const clientAttempt = {
  name: "Admin",
  gold: 999999999,
  bag: [{ id: "forged-item", count: 999 }],
  equip: { weapon: "forged-weapon" },
  level: 4
};
const merged = preserveProtectedEconomy(clientAttempt, legacy);
assert.strictEqual(merged.gold, 1234);
assert.deepStrictEqual(merged.bag, legacy.bag);
assert.deepStrictEqual(merged.equip, legacy.equip);
assert.strictEqual(merged.level, 4);

// Returned values are detached; changing the saved copy cannot mutate source.
merged.bag[0].count = 88;
assert.strictEqual(legacy.bag[0].count, 2);

// A new profile cannot mint protected economy fields from the client.
const fresh = preserveProtectedEconomy({
  name: "NewPlayer", gold: 50000, bag: [{ id: "fake" }],
  equip: { weapon: "fake" }, level: 1
}, null);
assert.strictEqual(Object.prototype.hasOwnProperty.call(fresh, "gold"), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(fresh, "bag"), false);
assert.strictEqual(Object.prototype.hasOwnProperty.call(fresh, "equip"), false);

// Existing Alil values remain the source of truth as well.
const alil = { gold: 7, bag: [{ id: "old" }], equip: {} };
const alilResult = preserveProtectedEconomy({ gold: 0, bag: [], equip: {} }, alil);
assert.strictEqual(alilResult.gold, 7);
assert.deepStrictEqual(alilResult.bag, [{ id: "old" }]);
console.log("profile economy guard: OK");
