import { expect, test } from "@playwright/test";
import {
  emailFrame,
  openThread,
  remoteImageOf,
  serveRemoteImages,
} from "../support";

const PNG_DATA_URI = /^data:image\/png;base64,/;
const MORE_MESSAGES = /more messages/;
const IMAGE_PROXY = /\/v1\/mail\/image\//;
const BODY_BEFORE_IMAGES_MS = 3000;

test("hostile mail runs no script and keeps no forms, frames or js links", async ({
  page,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    dialog.dismiss();
  });
  await openThread(page, "updates", "Security alert: new sign-in on macOS");
  const frame = emailFrame(page);
  await expect(frame.locator("body")).toContainText(
    "New sign-in to your account"
  );
  expect(
    await page.evaluate(
      () => (window as { __mailScriptRan?: boolean }).__mailScriptRan
    )
  ).toBeUndefined();
  await expect(page).toHaveTitle("Avazal");
  await expect(
    frame.locator(
      "script, form, input, iframe, [onerror], a[href^='javascript']"
    )
  ).toHaveCount(0);
  await expect(
    page.locator("[data-testid=email-frame] iframe")
  ).toHaveAttribute(
    "sandbox",
    "allow-same-origin allow-popups allow-popups-to-escape-sandbox"
  );
  expect(dialogs).toEqual([]);
});

test("remote images load through the proxy, trackers never load, cid images always show", async ({
  page,
}) => {
  const proxied: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/v1/mail/image/")) {
      proxied.push(remoteImageOf(request.url()) ?? "");
    }
  });
  await serveRemoteImages(page);
  await openThread(page, "updates", "Your weekly PostHog digest");
  const frame = emailFrame(page);
  await expect(frame.locator("img[alt=PostHog]")).toHaveAttribute(
    "src",
    PNG_DATA_URI
  );
  await expect
    .poll(() =>
      frame
        .locator("img[alt^='Hedgehogs']")
        .evaluate((image: HTMLImageElement) => image.naturalWidth)
    )
    .toBe(600);
  expect(proxied).toContain(
    "https://images.avazal.test/posthog/hero-week-42.png"
  );
  expect(proxied.filter((url) => url.includes("t.posthog.example"))).toEqual(
    []
  );
  await expect(page.getByRole("button", { name: "Show images" })).toHaveCount(
    0
  );
  await expect(frame.locator("img[width='1']")).toHaveCount(0);
});

test("an HTML body shows before its sized remote images arrive", async ({
  page,
}) => {
  await serveRemoteImages(page);
  let release: () => void = () => undefined;
  const arrived = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(IMAGE_PROXY, async (route) => {
    await arrived;
    await route.fallback();
  });
  await openThread(page, "updates", "Your weekly PostHog digest");
  await expect(
    page.locator("[data-testid=email-frame]:not([data-measuring])")
  ).toBeVisible({ timeout: BODY_BEFORE_IMAGES_MS });
  release();
  await expect
    .poll(() =>
      emailFrame(page)
        .locator("img[alt^='Hedgehogs']")
        .evaluate((image: HTMLImageElement) => image.naturalWidth)
    )
    .toBe(600);
});

test("simple HTML with a tracking pixel takes the app surface and typography", async ({
  browser,
}) => {
  const context = await browser.newContext({ colorScheme: "dark" });
  await context.addInitScript(() => localStorage.setItem("theme", "dark"));
  const page = await context.newPage();
  const remote: string[] = [];
  page.on("request", (request) => {
    const target = remoteImageOf(request.url());
    if (target) {
      remote.push(target);
    }
  });
  await openThread(page, "other", "Personal Slashy Vid (pls open)");
  const frameBox = page.locator("[data-testid=email-frame]");
  await expect(frameBox).toHaveAttribute("data-surface", "app");
  await expect(page.getByText("remote image hidden")).toHaveCount(0);
  const paragraph = emailFrame(page).locator("p").first();
  await expect(paragraph).toHaveText("Hey Charlie,");
  await expect(emailFrame(page).locator("img")).toHaveCount(0);
  const style = await paragraph.evaluate((element) => {
    const computed = getComputedStyle(element);
    return {
      family: computed.fontFamily,
      size: computed.fontSize,
      lineHeight: computed.lineHeight,
    };
  });
  expect(style.family).toContain("Geist Variable");
  expect([style.size, style.lineHeight]).toEqual(["14px", "22px"]);
  const header = await page.locator("article header").first().boundingBox();
  const body = await frameBox.boundingBox();
  expect(Math.round(body?.x ?? 0)).toBe(Math.round((header?.x ?? 0) + 26));
  expect(remote).toEqual([]);
  await context.close();
});

test("the paper surface pads designed mail", async ({ page }) => {
  await openThread(page, "updates", "Your weekly PostHog digest");
  const paper = page.locator("[data-testid=email-frame]");
  await expect(paper).toHaveAttribute("data-surface", "paper");
  await expect(paper).toHaveCSS("padding", "24px");
});

test("links open in a new tab without an opener or referrer", async ({
  page,
}) => {
  await openThread(page, "updates", "Your weekly PostHog digest");
  const links = emailFrame(page).locator("a[href]");
  await expect(links.first()).toBeVisible();
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
});

test("designed mail sits on paper in dark mode unless it supports dark", async ({
  browser,
}) => {
  const context = await browser.newContext({ colorScheme: "dark" });
  await context.addInitScript(() => localStorage.setItem("theme", "dark"));
  const page = await context.newPage();
  await openThread(page, "updates", "Your weekly PostHog digest");
  await expect(page.locator("[data-testid=email-frame]")).toHaveAttribute(
    "data-surface",
    "paper"
  );
  await openThread(page, "updates", "Linear weekly digest: Cycle 42");
  await expect(page.locator("[data-testid=email-frame]")).toHaveAttribute(
    "data-surface",
    "native"
  );
  await openThread(page, "needs_reply", "RE: Security questionnaire");
  await expect(page.locator("[data-testid=email-frame]")).toHaveAttribute(
    "data-surface",
    "app"
  );
  await context.close();
});

test("the frame grows to fit the whole email", async ({ page }) => {
  await openThread(page, "updates", "Your weekly PostHog digest");
  await expect
    .poll(() =>
      emailFrame(page)
        .locator("html")
        .evaluate((root) => Math.abs(root.clientHeight - root.scrollHeight))
    )
    .toBeLessThan(2);
});

test("quoted history folds in HTML replies", async ({ page }) => {
  await openThread(page, "needs_reply", "Launch date and depot rollout");
  const frame = emailFrame(page);
  await expect(frame.locator("body")).toContainText("Sent the photos over");
  await expect(frame.locator(".gmail_quote")).toHaveCount(0);
  await page.getByRole("button", { name: "••• Show quoted text" }).click();
  await expect(frame.locator(".gmail_quote")).toHaveCount(2);
  await expect(frame.locator("body")).toContainText(
    "Landscape please, the case study layout is wide."
  );
});

test("forwarded content is not folded as a quote", async ({ page }) => {
  await openThread(page, "needs_reply", "Fwd: Northwind diligence list");
  await expect(emailFrame(page).locator("body")).toContainText(
    "Here's the diligence list for Avazal"
  );
  await expect(
    page.getByRole("button", { name: "••• Show quoted text" })
  ).toHaveCount(0);
});

test("plain text sets the signature apart", async ({ page }) => {
  await openThread(page, "other", "Dinner on the 28th");
  await expect(page.getByTestId("message-signature")).toHaveText(
    "Priya Raman\nCommunity, Foundry Club\n+44 20 7946 0958"
  );
});

test("plain text folds quoted history", async ({ page }) => {
  await openThread(page, "needs_reply", "Launch date and depot rollout");
  await page.getByRole("button", { name: MORE_MESSAGES }).click();
  await page
    .locator("button")
    .filter({ hasText: "Daniel Ortiz" })
    .filter({
      hasText: "Will do.",
    })
    .click();
  const plain = page
    .getByTestId("message-plain")
    .filter({ hasText: "Will do." });
  await expect(plain).not.toContainText("Perfect, thank you.");
  await plain.getByRole("button", { name: "••• Show quoted text" }).click();
  await expect(plain.locator("blockquote")).toContainText(
    "> Perfect, thank you."
  );
});

test("j from inside an email frame still moves through the list", async ({
  page,
}) => {
  await openThread(page, "updates", "Your weekly PostHog digest");
  const before = page.url();
  await emailFrame(page)
    .locator("body")
    .click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("j");
  await expect.poll(() => page.url()).not.toBe(before);
});
