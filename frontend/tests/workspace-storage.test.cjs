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
test("legacy import merges into a workspace that already has data, replacing nothing", () => {
  const s = setup();
  s.account("alice");
  // Before the update: two analyses and an interview in progress.
  s.storage.setItem("aiventra:history", JSON.stringify([{id:"old1"},{id:"both"}]));
  s.storage.setItem("aiventra:report:old1", "old report");
  s.storage.setItem("aiventra:report:both", "old copy");
  s.storage.setItem("aiventra:session", "old draft");
  // After the update the founder started something new before importing.
  s.workspaceStorage.setItem("aiventra:history", JSON.stringify([{id:"new1"},{id:"both"}]));
  s.workspaceStorage.setItem("aiventra:report:both", "new copy");
  s.workspaceStorage.setItem("aiventra:session", "new draft");
  assert.equal(s.importLegacyWorkspace(), true);
  assert.deepEqual(JSON.parse(s.workspaceStorage.getItem("aiventra:history")), [{id:"new1"},{id:"both"},{id:"old1"}]);
  assert.equal(s.workspaceStorage.getItem("aiventra:report:old1"), "old report");
  assert.equal(s.workspaceStorage.getItem("aiventra:report:both"), "new copy");
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), "new draft");
  assert.equal(s.workspaceStorage.getItem("aiventra:session:before-import"), "old draft");
  assert.equal(s.hasLegacyWorkspace(), false);
  // Importing again changes nothing.
  assert.equal(s.importLegacyWorkspace(), true);
  assert.equal(s.workspaceStorage.getItem("aiventra:session"), "new draft");
});
test("a failed legacy import leaves the old data where it was", () => {
  const s = setup();
  s.account("alice");
  s.storage.setItem("aiventra:history", "[]");
  s.storage.setItem("aiventra:report:old1", "old report");
  const write = s.storage.setItem;
  s.storage.setItem = (k, v) => { if (k.endsWith("report:old1")) throw new Error("quota"); write(k, v); };
  assert.equal(s.importLegacyWorkspace(), false);
  assert.equal(s.storage.getItem("aiventra:report:old1"), "old report");
  assert.equal(s.hasLegacyWorkspace(), true);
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
