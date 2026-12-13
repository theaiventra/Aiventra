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
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(base + "/report/aiventra");
  await page.getByText("5.3", { exact: true }).first().waitFor();
  await checkTheme(page, "light");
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
  const mobile = await browser.newContext({ colorScheme: "dark", reducedMotion: "reduce", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mp = await mobile.newPage();
  mp.on("pageerror", error => errors.push(error.message));
  await mp.goto(base + "/onboarding");
  await checkTheme(mp, "dark");
  assert.ok(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), "mobile onboarding must not overflow horizontally");
  await mp.screenshot({ path: "test-artifacts/onboarding-dark-mobile.png", fullPage: true });
  await mobile.close();
  await context.close();
  assert.deepEqual(errors, [], "uncaught browser errors");
  console.log("Theme, report navigation and pitch smoke checks passed.");
} finally {
  await browser.close();
}
