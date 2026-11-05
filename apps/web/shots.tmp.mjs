import { chromium } from "@playwright/test";
const out = "/tmp/verify/shots";
const files = ["hero-banner.png", "notes.pdf", "walkthrough.mp4", "portrait-shot.jpg"].map((f) => `/tmp/hop/media/${f}`);
const browser = await chromium.launch();
for (const theme of ["dark", "light"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: theme, deviceScaleFactor: 2 });
  await page.goto("http://localhost:3005/dev/chat?conversation=chcv_c0design&composer=focused", { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await page.waitForTimeout(3000);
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
