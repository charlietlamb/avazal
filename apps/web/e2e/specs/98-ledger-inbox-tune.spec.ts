import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  ledger,
  type Row,
  SEED_TIMEOUT_MS,
  seedBoard,
} from "../ledger/inbox-scenarios-seed";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1280, height: 800 } });

const ROUTINE = /update the handbook link/;
const ACME = /Acme says their webhook retries/;
const NOTE = "Skip code. Flag important emails and Slack.";
const HIDING_ONE = /^\d+ in Inbox · 1 hidden$/;
const HIDING_NONE = /^\d+ in Inbox · 0 hidden$/;

interface Item {
  readonly reason?: Row["reason"];
  readonly title: string;
}

const tuned = (page: Page) =>
  page.waitForResponse(
    (response) =>
      response.url().endsWith("/v1/inbox.tune") && response.status() === 200
  );

const openTune = async (page: Page) => {
  await page.getByRole("button", { name: "Tune Inbox" }).click();
  return page.getByRole("dialog");
};

const shown = (popover: Locator) =>
  popover.locator("[data-design=inbox-shown]");

const row = (page: Page, name: RegExp | string) =>
  page.locator("section").getByRole("link", { name });

test.beforeAll(async ({ browser }, testInfo) => {
  testInfo.setTimeout(SEED_TIMEOUT_MS);
  const page = await browser.newPage();
  await seedBoard(page);
  const source = new URL(page.url()).searchParams.get("source");
  const { status, body } = await ledger<{ url: string }>(
    page,
    "sources.connect",
    {
      kind: "slack",
      id: source,
      organization: true,
    }
  );
  expect(status).toBe(200);
  await page.goto(body.url);
  expect((await ledger(page, "inbox.settings")).body).toMatchObject({
    slackConnected: true,
  });
  await page.close();
});

test("keeps saved filtering without exposing sensitivity", async ({ page }) => {
  await page.goto("/inbox");
  await expect(row(page, "Cap Acme webhook retry backoff")).toBeVisible();
  await expect(row(page, ACME)).toHaveCount(0);
  await expect(row(page, ROUTINE)).toHaveCount(0);

  const popover = await openTune(page);
  await expect(popover.getByRole("radiogroup")).toHaveCount(0);
  await expect(shown(popover)).toHaveText(HIDING_ONE);

  expect(
    (await ledger(page, "inbox.tune", { sensitivity: "all", note: "" })).status
  ).toBe(200);
  await page.reload();
  await expect(row(page, ROUTINE)).toBeVisible();
  const tunedPopover = await openTune(page);
  await expect(shown(tunedPopover)).toHaveText(HIDING_NONE);

  const dms = tunedPopover.getByRole("switch", { name: "DM me in Slack" });
  const saved = tuned(page);
  await dms.click();
  await saved;
  await expect(dms).not.toBeChecked();
  const settings = await ledger(page, "inbox.settings");
  expect(settings.body).toMatchObject({ sensitivity: "all", slackDms: false });

  expect(
    (
      await ledger(page, "inbox.tune", {
        sensitivity: "quiet",
        note: "",
        slackDms: true,
      })
    ).status
  ).toBe(200);
});

test("a note that skips code hides the review and says how it was read", async ({
  page,
}) => {
  const listed = await ledger<{ items: readonly Item[] }>(page, "inbox.list", {
    group: "needsYou",
    limit: 50,
  });
  const review = listed.body.items.find((item) => item.reason === "review");
  if (review === undefined) {
    throw new Error("The board has no review to decide");
  }
  await page.goto("/inbox");
  await expect(row(page, review.title)).toBeVisible();

  const popover = await openTune(page);
  const note = popover.getByRole("textbox", { name: "Note" });
  await expect(popover.getByText("0/280")).toBeHidden();
  await note.focus();
  await expect(popover.getByText("0/280")).toBeVisible();
  await note.fill("x".repeat(263));
  await expect(popover.getByText("263/280")).toBeVisible();
  const saved = tuned(page);
  await note.fill(NOTE);
  await note.press("Tab");
  await saved;
  await expect(
    popover.getByText("Leaving out code · Flagging Slack and email")
  ).toBeVisible();
  await expect(row(page, review.title)).toHaveCount(0);
  await expect(row(page, ACME)).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the compact popover states, ${colorScheme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    expect(
      (
        await ledger(page, "inbox.tune", {
          sensitivity: "quiet",
          note: "",
          slackDms: true,
        })
      ).status
    ).toBe(200);
    await page.goto("/inbox");
    const popover = await openTune(page);
    const note = popover.getByRole("textbox", { name: "Note" });
    const capture = (state: string) =>
      popover.screenshot({
        path: info.outputPath(`inbox-tune-${colorScheme}-${state}.png`),
        animations: "disabled",
      });
    await expect(shown(popover)).toHaveText(HIDING_ONE);
    await expect(note).toHaveValue("");
    await capture("default");
    await note.focus();
    await note.fill("Skip code. Flag important emails");
    await expect(popover.getByText("32/280")).toBeVisible();
    await capture("focused");
    const saved = tuned(page);
    await note.fill(NOTE);
    await note.press("Tab");
    await saved;
    await expect(
      popover.getByText("Leaving out code · Flagging Slack and email")
    ).toBeVisible();
    await capture("saved");
  });
}

test("clearing the note restores the Inbox", async ({ page }) => {
  await page.goto("/inbox");
  const popover = await openTune(page);
  const note = popover.getByRole("textbox", { name: "Note" });
  const saved = tuned(page);
  await note.fill("");
  await note.press("Tab");
  await saved;
  await expect(
    popover.getByText("Leaving out code · Flagging Slack and email")
  ).toHaveCount(0);
  const counts = await ledger<{ hidden: number }>(page, "inbox.counts");
  expect(counts.body.hidden).toBe(1);
});

test("distinguishes the popover count from the empty Inbox wording", async ({
  page,
}) => {
  const counts = { needsYou: 0, waiting: 0, hidden: 2 };
  await page.route("**/v1/inbox.list", (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, counts } })
  );
  await page.route("**/v1/inbox.counts", (route) =>
    route.fulfill({ json: counts })
  );
  await page.goto("/inbox");
  await expect(page.getByText("2 quieter asks hidden")).toBeVisible();
  await expect(shown(await openTune(page))).toHaveText("0 in Inbox · 2 hidden");
});
