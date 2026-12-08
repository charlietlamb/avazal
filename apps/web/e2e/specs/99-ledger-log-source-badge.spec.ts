import { expect, test } from "@playwright/test";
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

const events = [
  "evt_04owen0930slackposted",
  "evt_04owen1105githubopened",
  "evt_01log1020linearmoved418",
  "evt_01log1051vercelapiproduction",
];

for (const theme of ["light", "dark"] as const) {
  test(`Log avatars show the event source without shifting rows · ${theme}`, async ({
    page,
  }, info) => {
    await page.addInitScript(
      (value) => localStorage.setItem("theme", value),
      theme
    );
    await openLedger(page, "/", { bulk: false, events });

    const log = page.getByTestId("log-scroll");
    const slack = log.getByRole("button", {
      name: SLACK_ROW,
    });
    const avatar = slack.getByTitle("Source: Slack");
    const photo = avatar.locator("img");
    const glyph = avatar.locator("svg");
    const badge = glyph.locator("..");
    await expect(photo).toBeVisible();
    await expect(glyph).toBeVisible();
    await expect(badge).toHaveCSS(
      "border-top-left-radius",
      await photo.evaluate(
        (image) => getComputedStyle(image).borderTopLeftRadius
      )
    );

    const face = await photo.boundingBox();
    expect(face).toMatchObject({ width: 18, height: 18 });
    expect(await badge.boundingBox()).toMatchObject({
      x: (face?.x ?? 0) + 12,
      y: (face?.y ?? 0) + 12,
      width: 12,
      height: 12,
    });
    expect(await glyph.boundingBox()).toMatchObject({
      x: (face?.x ?? 0) + 14,
      y: (face?.y ?? 0) + 14,
      width: 8,
      height: 8,
    });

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

    await page.screenshot({
      path: info.outputPath(`log-sources-${theme}.png`),
    });
    if (theme === "light") {
      await slack.press("Enter");
    } else {
      await page.mouse.click((face?.x ?? 0) + 20, (face?.y ?? 0) + 20);
    }

    const pane = page.getByRole("complementary", { name: "Event" });
    await expect(pane.getByText("retries are flaky again")).toBeVisible();
    await expect(slack).toHaveAttribute("aria-expanded", "true");
    await expect(pane.getByTitle("Source: Slack")).toHaveCount(0);
    if (theme === "dark") {
      await page.screenshot({
        path: info.outputPath("log-sources-pane-dark.png"),
      });
    }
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
    const avatar = slack.getByTitle("Source: Slack");
    const face = await avatar.locator(":scope > :first-child").boundingBox();
    expect(face).toMatchObject({ width: 18, height: 18 });
    expect(
      await avatar.locator("svg").locator("..").boundingBox()
    ).toMatchObject({
      x: (face?.x ?? 0) + 12,
      y: (face?.y ?? 0) + 12,
      width: 12,
      height: 12,
    });
    expect((await slack.boundingBox())?.height).toBe(32);

    const deploy = timeline.getByRole("button", { name: VERCEL_ACTOR }).first();
    await expect(deploy.locator("[title^='Source:']")).toHaveCount(0);
    await expect(deploy.locator("svg").first()).toBeVisible();

    await page.screenshot({
      path: info.outputPath(`chain-sources-${theme}.png`),
    });
    await slack.focus();
    await slack.press("Enter");
    await expect(slack).toHaveAttribute("aria-current", "true");
    await page.screenshot({
      path: info.outputPath(`chain-sources-selected-${theme}.png`),
    });
  });
}
