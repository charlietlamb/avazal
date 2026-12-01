import { expect, type Page, test } from "@playwright/test";
import { EMAIL_CORPUS } from "../../src/mail/fixtures/emails";
import type { EmailFixture } from "../../src/mail/fixtures/emails/email-fixture";
import {
  layoutScore,
  outsideTabBar,
  recordShifts,
  settle,
  takeShifts,
} from "../layout-shift";

const UPDATES = new Set(["designed", "transactional", "images", "hostile"]);
const SHOW_QUOTED = "Show quoted text";

const corpusUrl = (fixture: Pick<EmailFixture, "category" | "slug">) =>
  `/dev/mail?state=corpus&tab=${UPDATES.has(fixture.category) ? "updates" : "other"}&thread=mthr_corpus_${fixture.slug}`;

const bySlug = (slug: string) => {
  const fixture = EMAIL_CORPUS.find((candidate) => candidate.slug === slug);
  if (fixture === undefined) {
    throw new Error(`no corpus fixture ${slug}`);
  }
  return fixture;
};

const body = (page: Page) =>
  page.locator("[data-testid=email-frame], [data-testid=message-plain]").last();

const openFixture = async (page: Page, fixture: EmailFixture) => {
  await page.goto(corpusUrl(fixture));
  await expect(body(page)).toBeAttached();
  await expect(
    page.locator("[data-testid=email-frame][data-measuring]")
  ).toHaveCount(0);
  await settle(page);
};

const frameFit = (page: Page) =>
  page.evaluate(() => {
    const iframe = [
      ...document.querySelectorAll<HTMLIFrameElement>(
        "[data-testid=email-frame] iframe"
      ),
    ].find((frame) => frame.style.visibility !== "hidden");
    const root = iframe?.contentDocument?.documentElement;
    return iframe && root
      ? Math.abs(iframe.clientHeight - root.scrollHeight)
      : 0;
  });

const pageOverflow = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth
  );

test.beforeEach(async ({ page }) => {
  await recordShifts(page);
});

for (const fixture of EMAIL_CORPUS) {
  test(`${fixture.slug} renders still, contained and safe`, async ({
    page,
  }) => {
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog.message());
      dialog.dismiss();
    });
    await openFixture(page, fixture);
    const shifts = (await takeShifts(page)).filter(outsideTabBar);
    expect(layoutScore(shifts), JSON.stringify(shifts)).toBe(0);
    expect(await pageOverflow(page)).toBe(0);
    expect(await frameFit(page)).toBeLessThan(2);
    expect(dialogs).toEqual([]);
    if (fixture.html === null) {
      await expect(
        page.locator("[data-testid=message-plain] a[target=_blank]")
      ).toHaveCount(fixture.expected.links.length);
      return;
    }
    await expect(page.getByTestId("email-frame")).toHaveAttribute(
      "data-surface",
      fixture.expected.surface.light
    );
    await expect(page.getByRole("button", { name: SHOW_QUOTED })).toHaveCount(
      fixture.expected.quoted ? 1 : 0
    );
  });
}

test("showing and hiding quoted history keeps the reply in place", async ({
  page,
}) => {
  await openFixture(page, bySlug("quoted-outlook-desktop-reply"));
  const frame = page.frameLocator("[data-testid=email-frame] iframe").last();
  await expect(frame.locator("body")).not.toContainText(
    "I have reviewed the revised indemnification clause"
  );
  const header = await page.locator("[data-subject]").boundingBox();
  await page.getByRole("button", { name: SHOW_QUOTED }).press("Enter");
  await expect(frame.locator("body")).toContainText(
    "I have reviewed the revised indemnification clause"
  );
  await settle(page);
  expect(await frameFit(page)).toBeLessThan(2);
  await page.getByRole("button", { name: "Hide quoted text" }).press("Enter");
  await expect(frame.locator("body")).not.toContainText(
    "I have reviewed the revised indemnification clause"
  );
  await settle(page);
  expect(await page.locator("[data-subject]").boundingBox()).toEqual(header);
  expect(await frameFit(page)).toBeLessThan(2);
});

test("text in an email frame can be selected and copied", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openFixture(page, bySlug("simple-gmail-composed"));
  const frame = page.frameLocator("[data-testid=email-frame] iframe").last();
  await frame.locator("body").click({ position: { x: 4, y: 4 } });
  await frame.locator("body").selectText();
  await page.keyboard.press("ControlOrMeta+C");
  expect(
    await frame
      .locator("body")
      .evaluate(() => window.getSelection()?.toString())
  ).toContain("I booked the back room at Harbour & Pine");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "I booked the back room at Harbour & Pine"
  );
});

test("a table wider than the column scrolls inside its frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 1000 });
  await openFixture(page, bySlug("designed-wide-800-table"));
  expect(await pageOverflow(page)).toBe(0);
  const scrolled = await page.evaluate(() => {
    const iframe = [
      ...document.querySelectorAll<HTMLIFrameElement>(
        "[data-testid=email-frame] iframe"
      ),
    ].find((frame) => frame.style.visibility !== "hidden");
    const view = iframe?.contentWindow;
    view?.scrollTo({ left: 10_000 });
    return view?.scrollX ?? 0;
  });
  expect(scrolled).toBeGreaterThan(0);
});

test("plain-text links open in a new tab", async ({ page }) => {
  await openFixture(page, bySlug("plain-many-urls"));
  const link = page.getByTestId("message-plain").getByRole("link", {
    name: "https://en.wikipedia.org/wiki/Rust_(programming_language)",
  });
  await expect(link).toHaveAttribute(
    "href",
    "https://en.wikipedia.org/wiki/Rust_(programming_language)"
  );
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("an HTML signature is set apart like a plain-text one", async ({
  page,
}) => {
  await openFixture(page, bySlug("simple-gmail-composed"));
  const frame = page.frameLocator("[data-testid=email-frame] iframe").last();
  const colorOf = (selector: string) =>
    frame
      .locator(selector)
      .first()
      .evaluate((element) => getComputedStyle(element).color);
  const quiet = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.className = "text-ink-muted";
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  expect(await colorOf(".gmail_signature")).toBe(quiet);
  expect(await colorOf("body")).not.toBe(quiet);
});
