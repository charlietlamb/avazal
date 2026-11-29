import { chromium } from "../apps/web/node_modules/playwright-core/index.mjs";

const browser = await chromium.connectOverCDP("http://127.0.0.1:39337");
const page = browser.contexts()[0].pages()[0];
const text = page.getByText("any new avazal features ppl want :nerd_face:", {
  exact: true,
});
console.log(await text.count());
await text.click({ button: "right" });
console.log(await page.locator("body").innerText());
await browser.close();
