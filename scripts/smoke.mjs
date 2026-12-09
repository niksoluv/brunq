// One-shot smoke driver: launches the system Edge/Chrome headless, walks
// the core user journey (overview → add plant → detail → overview), and
// saves screenshots + a console-error report. Throwaway — run manually:
//   node scripts/smoke.mjs   (requires dev server on :5173)
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

mkdirSync("tmp/smoke", { recursive: true });

const errors = [];
const browser = await (async () => {
  for (const channel of ["msedge", "chrome"]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch (error) {
      console.warn(`channel ${channel} unavailable: ${error.message}`);
    }
  }
  throw new Error("No system Chromium found (tried msedge, chrome)");
})();

const page = await (await browser.newContext({
  viewport: { width: 1280, height: 900 },
})).newPage();
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));

try {
  // 1. Overview boots (device notice + empty state — no heading until plants exist).
  await page.goto("http://localhost:5173/");
  await page.waitForSelector("text=Nothing due", { timeout: 20000 });
  const gotIt = await page.locator('button:has-text("Got it")').first();
  if ((await gotIt.count()) > 0) await gotIt.click(); // dismiss device notice
  await page.screenshot({ path: "tmp/smoke/01-overview-first-run.png", fullPage: true });

  // 2. Add-plant flow with species search.
  await page.click('button:has-text("Add plant")');
  await page.waitForSelector("#species-search", { timeout: 10000 });
  await page.fill("#species-search", "monstera");
  await page.waitForSelector('li[role="option"]', { timeout: 10000 });
  await page.screenshot({ path: "tmp/smoke/02-search-results.png" });

  const options = await page.locator('li[role="option"]').allTextContents();
  await page.click('li[role="option"]');
  await page.waitForSelector("#plant-name", { timeout: 10000 });
  await page.fill("#plant-name", "Smoke Monstera");
  await page.fill("#plant-location", "dev desk");
  await page.screenshot({ path: "tmp/smoke/03-add-form.png" });
  await page.click('button:has-text("Save plant")');

  // 3. Detail: plan + care information with attribution.
  await page.waitForSelector('section[aria-label="Care plan"]', { timeout: 10000 });
  await page.waitForSelector("text=Care information", { timeout: 15000 });
  await page.waitForSelector("text=Source:", { timeout: 15000 });
  await page.screenshot({ path: "tmp/smoke/04-plant-detail.png", fullPage: true });

  // 4. Back to overview: the new plant's tasks must be scheduled.
  await page.click('button:has-text("Today")');
  await page.waitForSelector('section[aria-label="Upcoming"]', { timeout: 10000 });
  await page.screenshot({ path: "tmp/smoke/05-overview-scheduled.png", fullPage: true });

  // 5. Phone-width overview (FR-017 spot check).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(250);
  await page.screenshot({ path: "tmp/smoke/06-mobile-overview.png", fullPage: true });

  console.log(
    JSON.stringify({ ok: true, searchOptions: options, consoleErrors: errors }, null, 2),
  );
} finally {
  await browser.close();
}
