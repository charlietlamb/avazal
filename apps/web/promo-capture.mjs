import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const openDesign = async (page) => {
  await page.goto("/chat");
  await page.waitForTimeout(3000);
  await page.getByRole("link").filter({ has: page.getByText("design", { exact: true }) }).first().click();
  await page.waitForURL(/conversation=/);
  await page.waitForTimeout(2500);
  return page.url();
};

const composer = (page) => page.getByRole("textbox").last();

const markDone = (page, item) =>
  page.getByRole("row").filter({ hasText: item }).getByLabel("Mark done").click();

const SHOTS = {
  slack: {
    resolve: openDesign,
    ready: "main article",
    clip: { x: 302, y: 300, w: 1130, h: 590 },
    duration: 7,
    events: [
      { at: 0.8, fire: "slack-design", changes: "main article >> nth=-1" },
      { at: 4.0, fire: "slack-reply-design", changes: "main" },
    ],
  },
  todo: {
    resolve: async (page) => `${await openDesign(page)}&panel=list%3AF0LAUNCHLIST`,
    ready: "text=Invoice layout v3 to production",
    clip: { x: 302, y: 42, w: 1130, h: 400 },
    duration: 6,
    events: [
      { at: 1.2, act: (page) => markDone(page, "Invoice layout v3 to production") },
      { at: 3.4, act: (page) => markDone(page, "Credit balance on pilot dashboard") },
    ],
  },
  agent: {
    resolve: openDesign,
    ready: "main article",
    clip: { x: 302, y: 400, w: 1130, h: 490 },
    duration: 8.5,
    events: [
      { at: 0.3, act: (page) => composer(page).click() },
      { at: 0.7, act: (page) => page.keyboard.press("Tab") },
      { at: 1.1, type: "Add the credit balance with a dollar total to the pilot dashboard", cps: 20 },
      { at: 4.8, act: (page) => page.keyboard.press("Enter") },
    ],
  },
  newtab: {
    resolve: openDesign,
    ready: "main article",
    clip: { x: 302, y: 0, w: 1130, h: 620 },
    duration: 6.5,
    events: [
      { at: 0.5, act: (page) => page.locator("[data-tab-new]").first().click() },
      { at: 3.2, type: "pilot", cps: 9 },
    ],
  },
};

const name = process.env.SHOT;
const shot = SHOTS[name];
const out = join(process.env.OUT ?? "frames", name);
const fps = 60;
const dpr = 2;
const cscale = 1.5;
const ts = Number(process.env.TS ?? 0.5);
const web = "http://127.0.0.1:3040";
const api = "http://127.0.0.1:3041/api/dev/demo";
mkdirSync(out, { recursive: true });

const fire = (preset) =>
  fetch(`${api}/fire`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ preset }),
  }).then((r) => {
    if (!r.ok) throw new Error(`fire ${preset}: ${r.status}`);
  });

const browser = await chromium.launch({
  args: ["--hide-scrollbars", `--force-device-scale-factor=${dpr}`, "--force-color-profile=srgb", "--font-render-hinting=none"],
});
const context = await browser.newContext({
  baseURL: web,
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: dpr,
  colorScheme: process.env.THEME ?? "dark",
  reducedMotion: "no-preference",
});
await context.addInitScript((t) => localStorage.setItem("theme", t), process.env.THEME ?? "dark");
const auth = await context.newPage();
for (let attempt = 1; ; attempt++) {
  await auth.goto("/");
  await auth.waitForTimeout(4000);
  const sidebar = auth.locator("[data-design=sidebar]");
  if (!(await sidebar.isVisible())) {
    await auth.getByRole("button", { name: "Use test org" }).click({ timeout: 60_000 }).catch(() => {});
  }
  if (await sidebar.waitFor({ timeout: 20_000 }).then(() => true, () => false)) break;
  if (attempt === 5) throw new Error("sign-in failed");
}
await auth.waitForTimeout(1500);
const target = await shot.resolve(auth);
console.log(name, "opens", target);
await auth.close();

const page = await context.newPage();
await page.addInitScript({ path: process.env.VT });
await page.goto(target, { waitUntil: "domcontentloaded", timeout: 90_000 });
const pump = async (ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await page.evaluate(() => window.__vt.advance(16));
    await page.waitForTimeout(16);
  }
};
const pumpUntil = async (check, timeout = 30_000) => {
  const end = Date.now() + timeout;
  while (!(await check())) {
    if (Date.now() > end) throw new Error("timed out waiting");
    await page.evaluate(() => window.__vt.advance(16));
    await page.waitForTimeout(50);
  }
};
await pumpUntil(() => page.locator(shot.ready).first().isVisible(), 90_000);
await pump(3000);
await page.addStyleTag({ content: "*{cursor:none!important} ::-webkit-scrollbar{display:none}" });
await page.evaluate(() => document.fonts.ready);
await page.mouse.move(1439, 899);
await pump(500);

const cdp = await context.newCDPSession(page);
await cdp.send("Animation.enable");
await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });

const total = Math.round(shot.duration * fps);
const dt = (1000 / fps) * ts;
const pending = shot.events.map((event) => ({ ...event, frame: Math.round(event.at * fps) }));
let typed = null;
const started = Date.now();
for (let i = 0; i < total; i++) {
  for (const event of pending.filter((e) => e.frame === i)) {
    if (event.fire) {
      const watched = page.locator(event.changes);
      const before = await watched.innerText().catch(() => "");
      await fire(event.fire);
      await pumpUntil(async () => (await watched.innerText().catch(() => "")) !== before);
      console.log("event", event.fire, "landed at frame", i);
    }
    if (event.act) await event.act(page);
    if (event.type) typed = { text: event.type, from: i, cps: event.cps, done: 0 };
  }
  if (typed !== null) {
    const due = Math.min(typed.text.length, Math.floor(((i - typed.from) / fps) * typed.cps));
    if (due > typed.done) {
      await page.keyboard.insertText(typed.text.slice(typed.done, due));
      typed.done = due;
    }
  }
  await page.evaluate((ms) => window.__vt.advance(ms), dt);
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "jpeg",
    quality: 94,
    optimizeForSpeed: true,
    clip: { x: shot.clip.x, y: shot.clip.y, width: shot.clip.w, height: shot.clip.h, scale: cscale },
  });
  writeFileSync(join(out, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(data, "base64"));
  if (i % 60 === 0) console.log(name, "frame", i, "/", total, `${((Date.now() - started) / (i + 1)).toFixed(0)}ms/f`);
}
console.log(name, "done", total, "frames in", (Date.now() - started) / 1000, "s");
await browser.close();
