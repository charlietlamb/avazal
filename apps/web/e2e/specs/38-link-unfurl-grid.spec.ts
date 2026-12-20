import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  message,
  openChat,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";

const ROOT = "Northwind signed page is live";
const TWO = "Export script for Harbor is up";
const THREE = "Call notes attached";
const REPLY = "Copy on the hero needs one more pass";
const SINGLE_REPLY =
  "Thanks both. Let's walk Northwind through it on Thursday.";

const unfurl = (slug: string, title: string, extra: object) => ({
  _tag: "Unfurl",
  url: `https://example.com/${slug}`,
  title,
  text: "Migrate a c15t or @c15t/* app to @inth/* packages, InthProvider, folding ConsentBanner, hooks, callbacks, and themes while keeping stored choices across every surface.",
  imageUrl: null,
  imageSize: null,
  service: "Inth",
  serviceIconUrl: "/dev/logos/autumn.svg",
  ...extra,
});

const DOCS = unfurl("docs", "Migrate from c15t – Inth SDK", {
  imageUrl: "/dev/logos/autumn.svg",
  imageSize: { width: 1200, height: 630 },
});
const POST = unfurl("post", "Christopher Burns (@BurnedChris) on X", {
  imageUrl: "/dev/logos/brindle.svg",
  video: true,
  service: "X (formerly Twitter)",
  text: "introducing the inth SDKs, would you trust Claude to handle consent on your site?",
});
const GUIDE = unfurl("guide", "Pricing models", {
  thumbUrl: "/dev/logos/autumn.svg",
  text: "Usage, credits, seats and hybrid plans with one API.",
});
const SINGLE = unfurl("forecast", "Northwind planning and forecasting guide", {
  imageUrl: "/dev/logos/autumn.svg",
  imageSize: { width: 1200, height: 630 },
  service: "Northwind Docs",
  text: "Build forecasts, compare scenarios, and share reports with your team.",
});

const INJECTED: Record<string, readonly object[]> = {
  [TWO]: [DOCS, POST],
  [THREE]: [DOCS, POST, GUIDE],
  [REPLY]: [DOCS, POST],
  [SINGLE_REPLY]: [SINGLE],
};

const withUnfurls = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(withUnfurls);
  }
  if (value === null || typeof value !== "object") {
    return value;
  }
  const entry = Object.fromEntries(
    Object.entries(value).map(([key, field]) => [key, withUnfurls(field)])
  );
  const content = JSON.stringify("content" in value ? value.content : null);
  const match = Object.keys(INJECTED).find((text) => content.includes(text));
  return match === undefined
    ? entry
    : { ...entry, attachments: INJECTED[match] };
};

const injectUnfurls = (page: Page) =>
  page.route(
    (url) =>
      url.pathname.startsWith("/v1/chat/") &&
      url.pathname !== "/v1/chat/events",
    async (route) => {
      const response = await route.fetch();
      const json = response.headers()["content-type"]?.includes("json");
      await route.fulfill(
        json
          ? { response, json: withUnfurls(await response.json()) }
          : { response }
      );
    }
  );

const card = (scope: Locator, title: string) =>
  scope.getByRole("link").filter({ hasText: title });

const boxes = async (scope: Locator, titles: readonly string[]) =>
  Promise.all(
    titles.map(async (title) => {
      const box = await card(scope, title).boundingBox();
      expect(box, title).not.toBeNull();
      return box ?? { x: 0, y: 0, width: 0, height: 0 };
    })
  );

const openDesign = async (page: Page) => {
  await injectUnfurls(page);
  await openChat(page);
  await sidebarLink(page, "design").click();
  await expect(card(message(page, THREE), GUIDE.title)).toBeVisible();
};

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => prepareChat(browser));
test.afterEach(({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

test("two or more link previews sit side by side, one keeps its own width", async ({
  page,
}, info) => {
  await openDesign(page);
  const two = message(page, TWO);
  const three = message(page, THREE);
  await two.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("channel-two.png") });
  await three.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("channel-three.png") });
  await message(page, ROOT).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("channel-one.png") });

  const [docs, post] = await boxes(two, [DOCS.title, POST.title]);
  expect(post.y).toBe(docs.y);
  expect(post.height).toBe(docs.height);
  expect(post.width).toBe(docs.width);
  expect(post.x).toBeGreaterThan(docs.x + docs.width);

  const [first, second, third] = await boxes(three, [
    DOCS.title,
    POST.title,
    GUIDE.title,
  ]);
  expect(second.y).toBe(first.y);
  expect(third.x).toBe(first.x);
  expect(third.y).toBeGreaterThan(first.y + first.height);
  expect(third.width).toBe(first.width);

  const [single] = await boxes(message(page, ROOT), [
    "Northwind pilot — success criteria",
  ]);
  expect(single.width).toBe(480);

  const text = two.getByText("introducing the inth SDKs");
  await expect(text).toHaveCSS("-webkit-line-clamp", "3");
});

test("link previews stack in the thread panel", async ({ page }, info) => {
  await openDesign(page);
  await message(page, ROOT).getByRole("link", { name: "3 replies" }).click();
  const pane = threadPane(page);
  const reply = message(pane, REPLY);
  await expect(card(reply, POST.title)).toBeVisible();
  await reply.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("thread-two.png") });
  const [docs, post] = await boxes(reply, [DOCS.title, POST.title]);
  expect(post.x).toBe(docs.x);
  expect(post.y).toBeGreaterThan(docs.y + docs.height);
});

for (const colorScheme of ["dark", "light"] as const) {
  test(`single image link preview fits the thread panel (${colorScheme})`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme });
    await openDesign(page);
    await message(page, ROOT).getByRole("link", { name: "3 replies" }).click();
    const pane = threadPane(page);
    const reply = message(pane, SINGLE_REPLY);
    const preview = card(reply, SINGLE.title);
    const media = preview.getByRole("img", { name: SINGLE.title });
    await expect(media).toBeVisible();
    await expect(media).toHaveJSProperty("complete", true);
    await reply.scrollIntoViewIfNeeded();
    const content = await reply.locator("[data-message-content]").boundingBox();
    const [single] = await boxes(reply, [SINGLE.title]);
    await pane.screenshot({ path: info.outputPath("thread-single.png") });
    await preview.hover({ position: { x: 24, y: 125 } });
    await pane.screenshot({ path: info.outputPath("thread-single-hover.png") });
    expect(content).not.toBeNull();
    expect(single.width).toBeCloseTo(content?.width ?? 0);
    expect(await preview.boundingBox()).toEqual(single);
  });
}

test("link previews stack at narrow widths", async ({ page }, info) => {
  await page.setViewportSize({ width: 820, height: 900 });
  await openDesign(page);
  const two = message(page, TWO);
  await two.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("narrow-two.png") });
  const [narrowDocs, narrowPost] = await boxes(two, [DOCS.title, POST.title]);
  expect(narrowPost.x).toBe(narrowDocs.x);
  expect(narrowPost.y).toBeGreaterThan(narrowDocs.y + narrowDocs.height);
});
