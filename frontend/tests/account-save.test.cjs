const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const code = ts.transpileModule(fs.readFileSync("lib/account-save.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function setup() {
  let scope = "account:alice";
  let session = {profile:{name:"Test"},report:{id:"r1"},transcript:[],checklist:[],archetype:"angel"};
  const records = new Map();
  const archive = new Map();
  let saves=0;
  class ApiError extends Error { constructor(status) {super("API error");this.status=status;} }
  const memoryApi = {
    saveRun: async body => {saves++;assert.equal(body.archetype,"angel");return {startupId:"s1",reportId:"db1"};},
    reportLocation: async () => {throw new ApiError(404);}
  };
  const api={ApiError,memoryApi,loadSession:()=>session,loadPublicationSession:id=>archive.get(id)||{},
    saveSession:patch=>{session={...session,...patch};},savePublicationSession:(id,data)=>archive.set(id,data)};
  const exports={};
  const workspaceStorage={getItem:k=>records.get(scope+":"+k)||null,setItem:(k,v)=>records.set(scope+":"+k,v)};
  vm.runInNewContext(code,{exports,require:name=>name==="./api"?api:name==="./supabase"?{currentSession:async()=>({user:{id:"alice"}})}:{workspaceScope:()=>scope,workspaceStorage},window:{dispatchEvent(){}},Event:class {}});
  return {...exports,memoryApi,get saves(){return saves;},get session(){return session;},
    changeSession:s=>{session=s;},changeScope:s=>{scope=s;}};
}
test("automatic save and a publish click share one request",async()=>{
  const s=setup();
  const result=await Promise.all([s.saveAssessmentToAccount("r1",s.session),s.saveAssessmentToAccount("r1")]);
  assert.deepEqual(result,["s1","s1"]);assert.equal(s.saves,1);
  assert.equal(s.reportSaveStatus("r1"),"saved");
  assert.equal(s.session.savedReportId,"r1");
});
test("an incomplete server receipt is not displayed as saved",async()=>{
  const s=setup();s.memoryApi.saveRun=async()=>({startupId:"s1",reportId:null});
  await assert.rejects(s.saveAssessmentToAccount("r1",s.session),/did not confirm/);
  assert.equal(s.reportSaveStatus("r1"),"failed");
  assert.equal(s.session.savedReportId,undefined);
});
test("a recovered account report does not require a local interview or a duplicate save",async()=>{
  const s=setup();s.changeSession({});
  s.memoryApi.reportLocation=async()=>({startupId:"existing",reportId:"db-existing"});
  assert.equal(await s.saveAssessmentToAccount("r1"),"existing");
  assert.equal(s.saves,0);assert.equal(s.reportSaveStatus("r1"),"saved");
});
test("a save failure stays in the original workspace",async()=>{
  const s=setup();
  s.memoryApi.saveRun=async()=>{s.changeScope("account:bob");return {startupId:"s1",reportId:"db1"};};
  await assert.rejects(s.saveAssessmentToAccount("r1",s.session),/account changed/);
  assert.equal(s.reportSaveStatus("r1"),"unknown");
  assert.equal(s.session.savedReportId,undefined);
});
