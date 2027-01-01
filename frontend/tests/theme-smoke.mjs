import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.SMOKE_BASE_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({ headless: true });
const errors = [];
await mkdir("test-artifacts", { recursive: true });

async function checkTheme(page, expected) {
  await page.waitForFunction(dark => document.documentElement.classList.contains("dark") === dark, expected === "dark");
  assert.equal(await page.locator("html").evaluate(el => getComputedStyle(el).colorScheme), expected);
}

try {
  const context = await browser.newContext({ colorScheme: "light", reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(`${page.url()}: ${error.message}`));
  await page.goto(base + "/report/aiventra");
  await page.getByText("5.3", { exact: true }).first().waitFor();
  await checkTheme(page, "light");
  const rejection = page.locator("#rejection");
  await rejection.getByText("No one outside the team has used a working version.", { exact: true }).waitFor();
  await rejection.getByText("I have not spoken to any founders yet.").waitFor();
  assert.equal(await rejection.locator("li").count(), 3);
  assert.equal(await page.locator('nav a[href="#rejection"]').count(), 1);
  // The sample carries the screening checklist too, as a generated report does.
  await page.locator("#screening").getByText("Has the founder talked to at least 10 possible customers about the problem?").first().waitFor();
  assert.equal(await page.locator('nav a[href="#screening"]').count(), 1);
  const score = page.locator('svg[role="group"] g[role="button"] text').nth(1);
  await score.waitFor();
  const light = await score.evaluate(el => getComputedStyle(el).fill);
  await page.screenshot({ path: "test-artifacts/report-light.png", fullPage: true });
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await checkTheme(page, "dark");
  assert.equal(await page.evaluate(() => localStorage.getItem("aiventra:theme")), "dark");
  const dark = await score.evaluate(el => getComputedStyle(el).fill);
  assert.notEqual(dark, light, "chart colors should adapt to the theme");
  await page.locator('svg[role="group"] g[role="button"]').first().focus();
  await page.locator('svg[role="group"] g[role="button"]').first().press("Enter");
  assert.equal(await page.locator('svg[role="group"] g[role="button"]').first().getAttribute("aria-pressed"), "true");
  await page.screenshot({ path: "test-artifacts/report-dark.png", fullPage: true });
  await page.goto(base + "/onboarding");
  await checkTheme(page, "dark");
  assert.equal(await page.evaluate(() => localStorage.getItem("aiventra:theme")), "dark");
  assert.equal(await page.locator("select").first().evaluate(el => getComputedStyle(el).colorScheme), "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await page.reload();
  await checkTheme(page, "light");
  await page.goto(base + "/report/nonexistent-test-report");
  await page.getByRole("heading", { name: "Report unavailable" }).waitFor();
  await page.goto(base + "/pitch/aiventra");
  await page.getByText("They will go after", { exact: true }).waitFor();
  // A reload must not silently restart an unfinished interview.
  const profile = { name: "Regression Startup", oneLiner: "A test product for engineering students.", industry: "Education", stage: "mvp", targetCustomer: "Engineering students", team: "", country: "" };
  const draftKey = "aiventra:workspace:guest:aiventra:session";
  const draft = {
    profile, depth: "quick", startupId: "old-startup",
    checklist: [{area: "problem_evidence", label: "Problem", verdict: "answered", probeCount: 0}],
    transcript: [
      {area: "problem_evidence", question: "What problem?", answer: "We interviewed three students.", verdict: "answered"},
      {area: "customer_specificity", question: "Who are the first customers?"}
    ]
  };
  await page.evaluate(({key, draft}) => localStorage.setItem(key, JSON.stringify(draft)), {key: draftKey, draft});
  await page.goto(base + "/interview");
  await page.getByText("We interviewed three students.", {exact: true}).waitFor();
  await page.getByText("Who are the first customers?", {exact: true}).waitFor();
  await page.goto(base + "/onboarding?rerun=1");
  await page.waitForFunction(() => document.querySelector('input[placeholder="Type the name here"]')?.value === "Regression Startup");
  await page.goto(base + "/settings");
  await page.getByRole("combobox", {name:"Default interviewer"}).selectOption("angel");
  await page.getByRole("switch", {name:"Prefer voice mode"}).click();
  await page.reload();
  await page.waitForFunction(() => document.querySelector('select[aria-label="Default interviewer"]')?.value === "angel");
  assert.equal(await page.getByRole("switch", {name:"Prefer voice mode"}).getAttribute("aria-checked"), "false");
  await page.goto(base + "/onboarding");
  assert.equal(await page.getByPlaceholder("Type the name here").inputValue(), "");
  await page.getByRole("button", {name:"Fill with demo data"}).click();
  // Intercept the next interview request: no live model provider is necessary.
  let startRequests = 0;
  await page.route("**/api/interview/start", route => {
    startRequests++;
    assert.equal(route.request().postDataJSON().archetype, "angel");
    if (startRequests === 1) return route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({detail:"Temporary test outage"})});
    return route.fulfill({status:200, contentType:"application/json", body: JSON.stringify({
      reply: {id:"fresh-q", role:"ai", text:"Fresh interview question", area:"problem_evidence"},
      checklist:[{area:"problem_evidence",label:"Problem",verdict:null,probeCount:0}]
    })});
  });
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", {name:"Start full interview"}).click();
  await page.waitForURL("**/interview");
  await page.getByText("Temporary test outage", {exact:true}).waitFor();
  await page.getByRole("button", {name:/retry/i}).click();
  await page.getByText("Fresh interview question", {exact:true}).waitFor();
  assert.equal(startRequests, 2);
  const fresh = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), draftKey);
  assert.equal(fresh.startupId, undefined, "new startups must not inherit an old startup id");
  assert.equal(fresh.report, undefined);
  assert.equal(fresh.quick, undefined);
  assert.equal(fresh.interviewState.messages[0].id, "fresh-q");
  assert.equal(fresh.archetype, "angel");
  assert.equal(fresh.voiceFirst, false);
  let answerRequests = 0;
  await page.route("**/api/interview/turn", route => {
    answerRequests++;
    const body = route.request().postDataJSON();
    assert.equal(body.archetype, "angel");
    assert.equal(body.answer, "Test answer");
    if (answerRequests === 1) return route.fulfill({status:503, contentType:"application/json", body:JSON.stringify({detail:"Answer test outage"})});
    return route.fulfill({status:200, contentType:"application/json", body:JSON.stringify({reply:{id:"next-q",role:"ai",text:"Next test question",area:"customer_specificity"},checklist:[{area:"problem_evidence",label:"Problem",verdict:"answered",probeCount:1}],done:false,canFinish:false,turnNumber:1})});
  });
  await page.getByRole("textbox", {name:"Your answer"}).fill("Test answer");
  await page.getByRole("button", {name:"Send",exact:true}).click();
  await page.getByText("Answer test outage",{exact:true}).waitFor();
  assert.equal(await page.getByRole("textbox", {name:"Your answer"}).inputValue(), "Test answer");
  await page.getByRole("button",{name:/retry/i}).click();
  await page.getByText("Next test question",{exact:true}).waitFor();
  assert.equal(answerRequests,2);
  const mobile = await browser.newContext({ colorScheme: "dark", reducedMotion: "reduce", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await mobile.newPage();
  mp.on("pageerror", error => errors.push(`${mp.url()}: ${error.message}`));
  await mp.goto(base + "/onboarding");
  await checkTheme(mp, "dark");
  assert.ok(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), "mobile onboarding must not overflow horizontally");
  await mp.screenshot({ path: "test-artifacts/onboarding-dark-mobile.png", fullPage: true });
  // Report navigation and history actions must be usable without hover.
  await mp.goto(base + "/report/aiventra");
  await mp.getByLabel("Jump to", {exact:true}).waitFor();
  await mp.getByRole("link", {name:"Mock pitch", exact:true}).waitFor();
  await mp.getByLabel("Jump to", {exact:true}).selectOption("risks");
  await mp.waitForFunction(() => {
    const bounds = document.getElementById("risks")?.getBoundingClientRect();
    return !!bounds && bounds.top >= 0 && bounds.top < innerHeight / 2;
  });
  const quickReport = {id:"quick-test",kind:"quick",profile:{...profile,name:"Long startup name that should wrap on a narrow phone screen"},createdAt:"2026-12-13",overall:5,verdict:"Needs testing",summary:"A test summary",scores:[{key:"problem",label:"Customer validation",score:5,note:"A longer explanation that should wrap without being crushed on mobile."}],strengths:[],weaknesses:[],biggestRisk:"",riskWhy:"",nextStep:""};
  await mp.evaluate(({draft, draftKey, quickReport}) => {
    const p = "aiventra:workspace:guest:";
    localStorage.setItem(draftKey, JSON.stringify(draft));
    localStorage.setItem(p+"aiventra:report:quick-test", JSON.stringify(quickReport));
    localStorage.setItem(p+"aiventra:quick:quick-test", JSON.stringify(quickReport));
    localStorage.setItem(p+"aiventra:history", JSON.stringify([{id:"quick-test",name:quickReport.profile.name,date:quickReport.createdAt,overall:5,stage:"mvp",kind:"quick"}]));
  },{draft,draftKey,quickReport});
  await mp.goto(base + "/dashboard");
  const rerun = mp.getByRole("button", {name:/Run the analysis for/});
  await rerun.waitFor();
  assert.equal(await rerun.evaluate(el=>getComputedStyle(el).opacity),"1");
  assert.equal(await rerun.evaluate(el=>el.closest("a") === null),true);
  assert.ok(await mp.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+2),"mobile dashboard should not overflow");
  await rerun.click();
  await mp.waitForURL("**/onboarding?**");
  await mp.waitForFunction(name => document.querySelector('input[placeholder="Type the name here"]')?.value === name,quickReport.profile.name);
  const retained = await mp.evaluate(key=>JSON.parse(localStorage.getItem(key)),draftKey);
  assert.equal(retained.transcript[0].answer,draft.transcript[0].answer);
  await mp.goto(base + "/overview/quick-test");
  await mp.getByRole("link",{name:"Run the full analysis"}).click();
  await mp.waitForFunction(name=>document.querySelector('input[placeholder="Type the name here"]')?.value===name,quickReport.profile.name);
  await mp.getByRole("button",{name:"Start full interview"}).waitFor();
  await mobile.close();
  const normal = await browser.newContext({colorScheme: "light", reducedMotion: "no-preference", viewport: {width:1440,height:900}});
  const np = await normal.newPage();
  np.on("pageerror", error => errors.push(`${np.url()}: ${error.message}`));
  for (const path of ["/", "/report/aiventra", "/onboarding", "/dashboard", "/pitch/aiventra"]) {
    await np.goto(base + path);
    await np.waitForLoadState("networkidle");
    assert.equal(await np.locator("html").evaluate(el => getComputedStyle(el).colorScheme), "light");
  }
  await normal.close();

  await context.close();
  assert.deepEqual(errors, [], "uncaught browser errors");
  console.log("Theme, report navigation and pitch smoke checks passed.");
} finally {
  await browser.close();
}
