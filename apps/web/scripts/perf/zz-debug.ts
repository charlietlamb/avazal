import { chromium } from "@playwright/test";
import { CHAT } from "./areas/chat";

const WANT = new RegExp(process.argv[2] ?? "close thread");
const browser = await chromium.launch();
const context = await browser.newContext({
  baseURL: "http://127.0.0.1:3075",
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
await page.goto("/");
await page.evaluate(() => fetch("/api/dev/sign-in", { method: "POST" }));

for (const scenario of CHAT.filter((each) => WANT.test(each.name))) {
  try {
    await scenario.setup(page);
    await scenario.act(page);
    await page.waitForTimeout(2000);
    console.log(scenario.name, "ok", page.url());
  } catch (error) {
    console.log(scenario.name, "FAILED", String(error).split("\n")[0], page.url());
  }
  await page.screenshot({
    path: `/tmp/perfchat/${scenario.name.replaceAll(/\W+/g, "-")}.png`,
  });
}
await browser.close();
