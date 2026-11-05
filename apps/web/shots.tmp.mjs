import { chromium } from "@playwright/test";
const out = "/tmp/verify/shots";
const files = ["hero-banner.png", "walkthrough.mp4", "portrait-shot.jpg", "notes.pdf"].map((f) => `/tmp/hop/media/${f}`);
const browser = await chromium.launch();
for (const theme of ["dark", "light"]) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: theme, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.goto("http://localhost:3005/dev/chat?conversation=chcv_c0design", { waitUntil: "networkidle" });
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await page.waitForTimeout(2500);
  const card = page.locator("[data-composer-media]").first().locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]");
  await card.screenshot({ path: `${out}/${theme}-composer.png` });
  await page.locator("[data-composer-media=image]").first().hover();
  await card.screenshot({ path: `${out}/${theme}-composer-hover.png` });
  await page.locator("[data-composer-media=image] [data-media-open]").first().click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${theme}-lightbox-image.png` });
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${theme}-lightbox-video.png` });
  await page.mouse.click(40, 400);
  await page.waitForTimeout(600);
  console.log(theme, "lightbox after click-off:", await page.locator("[data-lightbox]").count());
  await page.screenshot({ path: `${out}/${theme}-after-close.png` });
  await page.close();
}
await browser.close();
