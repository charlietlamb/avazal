import { expect, type Locator, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

mockOnly();
test.use({ viewport: { width: 1100, height: 620 }, deviceScaleFactor: 2 });

const SLACK_ROW = /Source: Slack.*retries are flaky again/;

const LINEAR_ROW = /Source: Linear.*Backfill/;

const GITHUB_ROW = /Source: GitHub.*1201/;

const VERCEL_ROW = /Vercel.*production/;

const SLACK_SOURCE = /Source: Slack/;

const VERCEL_ACTOR = /^Vercel/;

const INSET_1PX = /0px 0px 0px 1px inset|inset 0px 0px 0px 1px/;

const SVG_MASK = /^url\("data:image\/svg\+xml/;

const TOP_CUTOUT = / M(\d+) (\d+)H\d+A(\d+) \d+ /;

const events = [
  "evt_04owen0930slackposted",
  "evt_04owen1105githubopened",
  "evt_01log1020linearmoved418",
  "evt_01log1051vercelapiproduction",
];

const boxShadow = (node: Locator, pseudo?: string) =>
  node.evaluate(
    (element, value) => getComputedStyle(element, value).boxShadow,
    pseudo ?? null
  );

const expectSoftSeam = async (avatar: Locator, provider: Locator) => {
  const face = await avatar.boundingBox();
  const tile = avatar.locator(":scope > :first-child");
  const glyph = avatar.locator("svg");
  const badge = glyph.locator("..");
  expect(face).toMatchObject({ width: 18, height: 18 });
  expect(await badge.boundingBox()).toMatchObject({
    x: (face?.x ?? 0) + 10,
    y: (face?.y ?? 0) + 10,
    width: 10,
    height: 10,
  });
  expect(await glyph.boundingBox()).toMatchObject({
    x: (face?.x ?? 0) + 11.5,
    y: (face?.y ?? 0) + 11.5,
    width: 7,
    height: 7,
  });
  await expect(badge).toHaveCSS("border-top-left-radius", "3px");
  await expect(tile).toHaveCSS("border-top-left-radius", "5px");
  const mask = await tile.evaluate(
    (element) => getComputedStyle(element).maskImage
  );
  expect(mask).toMatch(SVG_MASK);
  const [, start, top, radius] =
    TOP_CUTOUT.exec(decodeURIComponent(mask)) ?? [];
  expect([10 - Number(top), 10 - (Number(start) - Number(radius))]).toEqual([
    1, 1,
  ]);

  await expect(badge).toHaveCSS("border-top-width", "0px");
  await expect(badge).toHaveCSS("outline-style", "none");
  await expect(badge).toHaveCSS("padding", "0px");
  const outline = await boxShadow(badge);
  expect(outline).toMatch(INSET_1PX);
  expect(await boxShadow(tile, "::after")).toBe(outline);
  expect(await boxShadow(provider)).toBe(outline);
  return face;
};

const closeUp = (
  page: Page,
  face: { x: number; y: number } | null,
  path: string
) =>
  page.screenshot({
    path,
    clip: {
      x: (face?.x ?? 0) - 90,
      y: (face?.y ?? 0) - 40,
      width: 360,
      height: 100,
    },
  });

for (const theme of ["light", "dark"] as const) {
  test(`Log avatars show the event source without shifting rows · ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await openLedger(page, "/log", { bulk: false, events });

    const log = page.getByTestId("log-scroll");
    const slack = log.getByRole("button", {
      name: SLACK_ROW,
    });
    const avatar = slack.getByTitle("Source: Slack");
    await expect(avatar.locator("img")).toBeVisible();

    const linear = log.getByRole("button", {
      name: LINEAR_ROW,
    });
    await expect(linear.getByTitle("Source: Linear")).toContainText("D");
    const github = log.getByRole("button", { name: GITHUB_ROW });
    await expect(
      github.getByTitle("Source: GitHub").locator("img")
    ).toHaveCount(0);
    const vercel = log.getByRole("button", { name: VERCEL_ROW });
    await expect(vercel.getByTitle("Source: Vercel")).toHaveCount(0);
    expect((await slack.boundingBox())?.height).toBe(
      (await vercel.boundingBox())?.height
    );
    const face = await expectSoftSeam(
      avatar,
      vercel.locator("svg").first().locator("..")
    );

    await page.screenshot({
      path: info.outputPath(`log-sources-${theme}.png`),
    });
    await closeUp(page, face, info.outputPath(`log-closeup-${theme}.png`));
    await slack.hover();
    await closeUp(
      page,
      face,
      info.outputPath(`log-closeup-hover-${theme}.png`)
    );
    if (theme === "light") {
      await slack.press("Enter");
    } else {
      await page.mouse.click((face?.x ?? 0) + 19, (face?.y ?? 0) + 19);
    }

    const pane = page.getByRole("complementary", { name: "Event" });
    await expect(pane.getByText("retries are flaky again")).toBeVisible();
    await expect(slack).toHaveAttribute("aria-expanded", "true");
    await expect(pane.getByTitle("Source: Slack")).toHaveCount(0);
    await closeUp(
      page,
      face,
      info.outputPath(`log-closeup-selected-${theme}.png`)
    );
  });

  test(`Chain timeline avatars reuse the Log source badge · ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await openLedger(page, "/chains/ENG-412");

    const timeline = page.locator("main ol").first();
    const slack = timeline.getByRole("button", { name: SLACK_SOURCE }).first();
    const deploy = timeline.getByRole("button", { name: VERCEL_ACTOR }).first();
    await expect(deploy.locator("[title^='Source:']")).toHaveCount(0);
    await expect(deploy.locator("svg").first()).toBeVisible();
    const face = await expectSoftSeam(
      slack.getByTitle("Source: Slack"),
      deploy.locator("svg").first().locator("..")
    );
    expect((await slack.boundingBox())?.height).toBe(32);

    await page.screenshot({
      path: info.outputPath(`chain-sources-${theme}.png`),
    });
    await closeUp(page, face, info.outputPath(`chain-closeup-${theme}.png`));
    await slack.focus();
    await slack.press("Enter");
    await expect(slack).toHaveAttribute("aria-current", "true");
    await closeUp(
      page,
      face,
      info.outputPath(`chain-closeup-selected-${theme}.png`)
    );
  });
}
