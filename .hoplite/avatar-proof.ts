import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const version = process.argv[2];
for (const theme of ["light", "dark"]) {
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1100, height: 740 } });
  await page.clock.setFixedTime(new Date("2026-12-03T10:55:00Z"));
  await page.addInitScript((theme) => {
    localStorage.setItem("theme", theme);
    window.__LEDGER_FIXTURE__ = { bulk: false };
  }, theme);
  await page.route(url => !["127.0.0.1", "localhost"].includes(url.hostname) && !url.hostname.endsWith(".localhost"), route => route.abort());
  for (const [surface, path] of Object.entries({log: "/", chain: "/chains/ENG-412", inbox: "/inbox?open=ask_01acmewebhookretriescharli"})) {
    await page.goto("http://127.0.0.1:3000" + path);
    await page.locator("main h1").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    if (surface !== "inbox") {
      await page.locator('[title^="Source:"]').first().waitFor({ timeout: 20_000 });
    }
    const avatars = page.locator('[title^="Source:"]:has(> span > svg)');
    const badges = await avatars.evaluateAll(nodes => nodes.map(avatar => {
      const [tile, badge] = Array.from(avatar.children);
      const box = badge.getBoundingClientRect();
      const tileBox = tile.getBoundingClientRect();
      const style = getComputedStyle(badge);
      const mask = getComputedStyle(tile).maskImage;
      const svg = decodeURIComponent(mask.slice(mask.indexOf(",") + 1, -2));
      const origin = / M[\d.]+ ([\d.]+)H/.exec(svg);
      return { title: avatar.getAttribute("title"), tile: tileBox.width, badge: box.width, left: box.left-tileBox.left, top: box.top-tileBox.top, gap: box.top-tileBox.top-Number(origin?.[1]), shadow: style.boxShadow, border: style.borderTopWidth, outline: style.outlineStyle, padding: style.padding, radius: style.borderTopLeftRadius };
    }));
    console.log(JSON.stringify({ theme, surface, dpr: await page.evaluate(() => devicePixelRatio), badgeStyles: [...new Set(badges.map(({ title, ...style }) => JSON.stringify(style)))], providers: [...new Set(badges.map(b => b.title))] }));
    const github = avatars.filter({ hasText: "Source: GitHub" });
    const slackPhoto = avatars.filter({ has: page.locator("img") }).filter({ hasText: "Source: Slack" });
    const avatar = (await github.count() ? github : await slackPhoto.count() ? slackPhoto : avatars).first();
    if (await avatar.count()) {
      await avatar.scrollIntoViewIfNeeded();
      const box = await avatar.boundingBox();
      if (!box) throw new Error("Avatar not visible");
      await page.screenshot({ path: `.hoplite/artifacts/avatar-${version}/${surface}-${theme}.png`, clip: { x: box.x - 6, y: box.y - 6, width: box.width + 14, height: box.height + 14 }, animations: "disabled" });
    }
  }
  await page.close();
}
await browser.close();
