import { expect, test } from "@playwright/test";
import {
  dialog,
  freshOnboarding,
  LOADED,
  shot,
  useOnboardingFixture,
} from "../ledger/support/onboarding-fixture";
import { catalogOf } from "../ledger/support/source-fixtures";
import { skipOnboarding } from "../support";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with E2E_LEDGER_LIVE=1"
);
test.setTimeout(120_000);

const SOURCES = /\/sources$/;
const CHAT = /\/w\/chat(?:\?|$)/;
const RELEASES = /releases/;

test.use({ colorScheme: "dark", viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await freshOnboarding(page);
});

test("a manager picks Slack, GitHub and Linear, relays through each sign-in and chooses what to record", async ({
  page,
}) => {
  const { saved } = await useOnboardingFixture(page);
  await page.goto("/log");

  const pick = dialog(page);
  await expect(
    pick.getByRole("heading", { name: "Pick your sources" })
  ).toBeVisible({ timeout: LOADED });
  for (const name of ["Slack", "GitHub", "Linear"]) {
    await expect(pick.getByRole("button", { name })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  }
  await expect(pick.getByRole("img", { name: "Jira soon" })).toBeVisible();
  await shot(page, "o1-pick");
  await pick.getByRole("button", { name: "Linear" }).click();
  await expect(pick.getByText("2 picked")).toBeVisible();
  await pick.getByRole("button", { name: "Linear" }).click();
  await pick.getByRole("button", { name: "Connect 3" }).click();

  const relay = dialog(page);
  await expect(relay.getByText("Opening GitHub")).toBeVisible({
    timeout: LOADED,
  });
  await expect(page).toHaveURL(SOURCES);
  await shot(page, "o2-relay");
  await page.keyboard.press("Enter");

  await expect(relay.getByText("Opening Linear")).toBeVisible({
    timeout: LOADED,
  });
  await expect(
    relay.getByText("GitHub waiting on an organization owner")
  ).toBeVisible();
  await shot(page, "o2b-relay-approval");
  await relay.getByRole("button", { name: "Open now" }).click();

  const record = dialog(page);
  await expect(
    record.getByRole("heading", { name: "What to record" })
  ).toBeVisible({ timeout: LOADED });
  const slack = record.getByRole("region", { name: "Slack channels" });
  await expect(slack.getByText("4 of 7")).toBeVisible();
  for (const name of ["general", "random", "eng", "incidents"]) {
    await expect(slack.getByText(`# ${name}`)).toBeVisible();
  }
  await expect(
    record
      .getByRole("region", { name: "GitHub repositories" })
      .getByText("Waiting on an organization owner")
  ).toBeVisible();
  await expect(
    record.getByRole("region", { name: "Linear teams" }).getByText("All 3")
  ).toBeVisible();
  await shot(page, "o3-record");

  await slack.getByRole("button", { name: "Remove #random" }).click();
  await expect(slack.getByText("3 of 7")).toBeVisible();
  await slack.getByRole("button", { name: "Add channel" }).click();
  const search = page.getByRole("combobox", { name: "Search channels" });
  await search.fill("billing");
  await expect(page.getByText("No channels match “billing”")).toBeVisible();
  await shot(page, "o3c-no-match");
  await search.fill("rel");
  await page.getByRole("option", { name: RELEASES }).click();
  await shot(page, "o3b-add-channel");
  await page.keyboard.press("Escape");
  await expect(slack.getByText("4 of 7")).toBeVisible();

  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  await shot(page, "o4-live");
  expect(saved).toEqual([
    {
      kind: "slack",
      body: {
        sourceId: "src_slack",
        ids: ["C_GENERAL", "C_ENG", "C_INCIDENTS", "C_RELEASES"],
      },
    },
    {
      kind: "linear",
      body: { sourceId: "src_lin_acme", ids: ["t_ava", "t_des", "t_led"] },
    },
  ]);
  await record.getByRole("button", { name: "Open Workspace" }).click();
  await expect(page).toHaveURL(CHAT);
  await expect(dialog(page)).toHaveCount(0);
});

test("a skipped source is left out and the relay keeps moving", async ({
  page,
}) => {
  await useOnboardingFixture(page, { outcomes: { github: "connected" } });
  await page.goto("/log");
  const pick = dialog(page);
  await pick
    .getByRole("button", { name: "Connect 3" })
    .click({ timeout: LOADED });
  await expect(pick.getByText("Opening GitHub")).toBeVisible({
    timeout: LOADED,
  });
  await pick.getByRole("button", { name: "Skip GitHub" }).click();
  await expect(pick.getByText("Opening Linear")).toBeVisible();
  await page.keyboard.press("Enter");
  const record = dialog(page);
  await expect(
    record.getByRole("heading", { name: "What to record" })
  ).toBeVisible({ timeout: LOADED });
  await expect(
    record.getByRole("region", { name: "GitHub repositories" })
  ).toHaveCount(0);
  await expect(
    record.getByRole("region", { name: "Linear teams" })
  ).toBeVisible();
});

test("the Sources grid picks unconnected providers and starts the same relay", async ({
  page,
}) => {
  await useOnboardingFixture(page);
  await skipOnboarding(page);
  await page.goto("/sources?view=grid");
  const slack = page.getByRole("button", { name: "Slack", exact: true });
  await slack.click({ timeout: LOADED });
  await page.getByRole("button", { name: "Linear", exact: true }).click();
  await expect(page.getByText("2 picked")).toBeVisible();
  await shot(page, "o5-sources-grid");
  await page.getByRole("button", { name: "Connect 2" }).click();
  await expect(dialog(page).getByText("Opening Linear")).toBeVisible({
    timeout: LOADED,
  });
});

for (const scheme of ["light", "dark"] as const) {
  test(`every source tile fits the dialog on a phone (${scheme})`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((theme) => {
      localStorage.setItem("theme", theme);
    }, scheme);
    await useOnboardingFixture(page);
    await page.goto("/log");
    const pick = dialog(page);
    await expect(pick.getByRole("img", { name: "Jira soon" })).toBeVisible({
      timeout: LOADED,
    });
    const frame = await pick.boundingBox();
    const tiles = pick.locator("button[aria-pressed], [role=img]");
    expect(await tiles.count()).toBe(6);
    for (const box of await tiles.evaluateAll((all) =>
      all.map((tile) => tile.getBoundingClientRect().toJSON())
    )) {
      expect(box.left).toBeGreaterThanOrEqual(frame?.x ?? 0);
      expect(box.right).toBeLessThanOrEqual(
        (frame?.x ?? 0) + (frame?.width ?? 0)
      );
    }
    await page.screenshot({ path: info.outputPath(`o1-phone-${scheme}.png`) });
  });
}

test("with two sources to pick, the soon row still starts on its own line", async ({
  page,
}) => {
  await useOnboardingFixture(page);
  await page.route("**/api/ledger/v1/sources.catalog", (route) =>
    route.fulfill({ json: catalogOf("webhook", "github", "slack") })
  );
  await page.goto("/log");
  const pick = dialog(page);
  const notion = pick.getByRole("img", { name: "Notion soon" });
  await expect(notion).toBeVisible({ timeout: LOADED });
  await expect(pick.getByRole("button", { name: "Linear" })).toHaveCount(0);
  const slack = await pick.getByRole("button", { name: "Slack" }).boundingBox();
  const soon = await notion.boundingBox();
  expect(soon?.x).toBe(slack?.x);
  expect(soon?.y).toBeGreaterThan((slack?.y ?? 0) + (slack?.height ?? 0));
});

test("a member is asked to get an admin to connect sources", async ({
  page,
}) => {
  await useOnboardingFixture(page, { member: true });
  await page.goto("/log");
  await expect(
    dialog(page).getByRole("heading", {
      name: "Ask an admin to connect your sources",
    })
  ).toBeVisible({ timeout: LOADED });
  await shot(page, "o1-member");
  await dialog(page).getByRole("button", { name: "Got it" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Pick your sources" })
  ).toHaveCount(0);
});
