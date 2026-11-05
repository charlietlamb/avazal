import { chromium } from "@playwright/test";
const out = "/tmp/verify/shots";
const files = ["hero-banner.png", "notes.pdf", "walkthrough.mp4", "portrait-shot.jpg"].map((f) => `/tmp/hop/media/${f}`);
const browser = await chromium.launch();
for (const theme of ["dark", "light"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: theme, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.goto("http://localhost:3005/dev/chat?conversation=chcv_c0design&composer=focused", { waitUntil: "networkidle" });
  await page.locator("[data-primary-input]").waitFor();
  await page.waitForTimeout(1500);
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await page.locator("[data-composer-media=video]").waitFor({ timeout: 15000 });
  await page.waitForTimeout(3000);
  console.log(theme, "order", await page.locator("[data-composer] [data-composer-media], [data-composer] [data-file-chip]").evaluateAll((n) => n.map((e) => e.dataset.composerMedia ?? "chip")));
  await page.locator("[data-composer]").first().screenshot({ path: `${out}/${theme}-composer.png` });
  await page.locator("[data-composer-media=video] [data-media-open]").first().click();
  await page.waitForTimeout(1200);
  console.log(theme, "lightbox", await page.locator("[data-lightbox]").count());
  await page.mouse.click(30, 450);
  await page.waitForTimeout(600);
  console.log(theme, "after click-off", await page.locator("[data-lightbox]").count());
  await page.close();
}
await browser.close();
