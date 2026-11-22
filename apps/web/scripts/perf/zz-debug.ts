import { chromium } from "@playwright/test";

const BASE = "http://127.0.0.1:3075";
const browser = await chromium.launch();
const context = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto("/");
console.log(await page.evaluate(async () => (await fetch("/api/dev/sign-in", { method: "POST" })).status));
await page.goto("/chat?tab=all");
await page.waitForTimeout(8000);
await page.screenshot({ path: "/tmp/perfchat/debug.png" });
await page.locator("[data-design=chat-sidebar]").getByRole("link", { name: /^general/ }).click(); await page.waitForTimeout(3000); console.log(page.url()); const links: string[] = [];
console.log(links.slice(0).map((t) => JSON.stringify(t)).join("\n"));
await browser.close();
