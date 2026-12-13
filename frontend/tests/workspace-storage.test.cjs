const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const code = ts.transpileModule(fs.readFileSync("lib/workspace-storage.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function setup() {
  const map = new Map();
  const storage = {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.get(k) ?? null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
  };
  const exports = {};
  vm.runInNewContext(code, { exports, window: {}, localStorage: storage, URL,
    process: { env: { NEXT_PUBLIC_SUPABASE_URL: "https://test.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test" } } });
  function account(id) {
    if (id) storage.setItem(exports.authStorageKey(), JSON.stringify({ user: { id }, access_token: "test-token" }));
    else storage.removeItem(exports.authStorageKey());
  }
  return { ...exports, storage, account };
}
test("signed-out and separate accounts cannot read each other's workspace data", () => {
  const s = setup();
  s.account("alice");
  s.workspaceStorage.setItem("aiventra:session", "alice draft");
  s.account("bob");
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), null);
  s.workspaceStorage.setItem("aiventra:session", "bob draft");
  s.account(null);
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), null);
  s.account("alice");
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), "alice draft");
});
test("legacy data is retained without automatic assignment", () => {
  const s = setup();
  s.storage.setItem("aiventra:history", "old history");
  s.account("alice");
  assert.equal(s.workspaceStorage.getItem("aiventra:history"), null);
  assert.equal(s.hasLegacyWorkspace(), true);
  assert.equal(s.importLegacyWorkspace(), true);
  assert.equal(s.workspaceStorage.getItem("aiventra:history"), "old history");
  s.account("bob");
  assert.equal(s.workspaceStorage.getItem("aiventra:history"), null);
});
test("legacy import never overwrites existing workspace data", () => {
  const s = setup();
  s.account("alice");
  s.storage.setItem("aiventra:history", "old");
  s.workspaceStorage.setItem("aiventra:history", "new");
  assert.equal(s.importLegacyWorkspace(), false);
  assert.equal(s.storage.getItem("aiventra:history"), "old");
  assert.equal(s.workspaceStorage.getItem("aiventra:history"), "new");
});
test("guest publication transfers only the chosen report and not the account draft", () => {
  const s = setup();
  s.workspaceStorage.setItem("aiventra:session", JSON.stringify({ profile: { name: "Guest" }, report: { id: "chosen" } }));
  s.workspaceStorage.setItem("aiventra:history", JSON.stringify([{id:"chosen"},{id:"unrelated"}]));
  s.workspaceStorage.setItem("aiventra:report:unrelated", "private");
  s.account("alice");
  s.workspaceStorage.setItem("aiventra:session", "account draft");
  s.claimGuestPublication("wrong");
  assert.equal(s.workspaceStorage.getItem("aiventra:report:chosen"), null);
  s.claimGuestPublication("chosen");
  assert.equal(JSON.parse(s.workspaceStorage.getItem("aiventra:report:chosen")).id, "chosen");
  assert.equal(s.workspaceStorage.getItem("aiventra:report:unrelated"), null);
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), "account draft");
  assert.deepEqual(JSON.parse(s.workspaceStorage.getItem("aiventra:history")), [{id:"chosen"}]);
});
test("clearing a workspace does not erase other accounts or theme settings", () => {
  const s = setup();
  s.storage.setItem("aiventra:theme", "dark");
  s.account("alice");
  s.workspaceStorage.setItem("aiventra:session", "alice draft");
  s.account("bob");
  s.workspaceStorage.setItem("aiventra:session", "bob draft");
  s.clearWorkspace();
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), null);
  assert.equal(s.storage.getItem("aiventra:theme"), "dark");
  s.account("alice");
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), "alice draft");
});
