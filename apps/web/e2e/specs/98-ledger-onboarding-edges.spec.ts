import { expect, type Page, test } from "@playwright/test";
import { GITHUB_INSTALLATION } from "../ledger/support/github-sources-fixture";
import {
  CHANNELS,
  dialog,
  freshOnboarding,
  LIVE_GITHUB,
  LOADED,
  type Provider,
  pickOnly,
  relayState,
  SLACK_SOURCE,
  shot,
  TEAMS,
  useOnboardingFixture,
} from "../ledger/support/onboarding-fixture";
import { skipOnboarding } from "../support";

test.skip(
  !process.env.VITE_LEDGER_API_URL,
  "needs a stack started with E2E_LEDGER_LIVE=1"
);
test.setTimeout(150_000);

const GITHUB_PAGE = /github\.com/;
const SOURCES = /\/sources$/;
const ACME_GITHUB = /acme-inc/;
const ACME_SLACK = /Acme Slack/;
const CHANNEL_17 = /channel-17\b/;
const PARTNER_CHANNEL = /acme-partner/;
const API_FAILED = /^Something went wrong \(\w+ [\w./]+ failed\)$/;

const REGION: Record<Provider, string> = {
  slack: "Slack channels",
  github: "GitHub repositories",
  linear: "Linear teams",
};

const ALL_CONNECTED = {
  outcomes: { slack: "connected", github: "connected", linear: "connected" },
};

test.use({ colorScheme: "dark", viewport: { width: 1440, height: 900 } });

let errors: string[] = [];
let allowed: RegExp | undefined;

test.beforeEach(async ({ page }) => {
  errors = [];
  allowed = undefined;
  await freshOnboarding(page);
});

test.afterEach(() => {
  expect(errors.filter((error) => !allowed?.test(error))).toEqual([]);
});

const fixture = async (
  page: Page,
  options: Parameters<typeof useOnboardingFixture>[1] = {}
) => {
  const state = await useOnboardingFixture(page, options);
  errors = state.errors;
  return state;
};

const recordStep = async (page: Page) => {
  const record = dialog(page);
  await expect(
    record.getByRole("heading", { name: "What to record" })
  ).toBeVisible({ timeout: LOADED });
  return record;
};

const opening = (page: Page, name: string) =>
  expect(dialog(page).getByText(`Opening ${name}`)).toBeVisible({
    timeout: LOADED,
  });

for (const kinds of [
  ["slack"],
  ["github"],
  ["linear"],
  ["slack", "github"],
  ["slack", "linear"],
  ["github", "linear"],
] as const satisfies readonly (readonly Provider[])[]) {
  test(`connecting only ${kinds.join(" and ")} records exactly those`, async ({
    page,
  }) => {
    const state = await fixture(page, ALL_CONNECTED);
    await page.goto("/log");
    await pickOnly(page, kinds);
    const record = await recordStep(page);
    for (const kind of ["slack", "github", "linear"] as const) {
      await expect(
        record.getByRole("region", { name: REGION[kind] })
      ).toHaveCount((kinds as readonly Provider[]).includes(kind) ? 1 : 0);
    }
    if ((kinds as readonly Provider[]).includes("github")) {
      const github = record.getByRole("region", { name: REGION.github });
      await expect(github.getByText("12", { exact: true })).toBeVisible();
      await expect(github.getByText("+ 9 more")).toBeVisible();
      await expect(
        github.getByRole("link", { name: "Manage on GitHub" })
      ).toHaveAttribute("href", GITHUB_INSTALLATION.manageUrl);
      await shot(page, "edge-github-manage");
    }
    await record.getByRole("button", { name: "Start recording" }).click();
    await expect(
      record.getByRole("heading", { name: "You’re live" })
    ).toBeVisible({ timeout: LOADED });
    expect(state.saved.map(({ kind }) => kind).sort()).toEqual(
      [...kinds].sort()
    );
  });
}

const halted = async (page: Page, name: string, reason: string) => {
  await expect(
    dialog(page).getByRole("heading", { name: `Connect ${name}` })
  ).toBeVisible({ timeout: LOADED });
  await expect(dialog(page).getByText(reason)).toBeVisible();
  const url = page.url();
  await page.waitForTimeout(4500);
  expect(page.url()).toBe(url);
  await expect(
    dialog(page).getByRole("heading", { name: `Connect ${name}` })
  ).toBeVisible();
  await expect(
    dialog(page).getByRole("button", { name: "Try again" })
  ).toBeEnabled();
};

test("cancelled and owner-only returns stop the relay until you skip", async ({
  page,
}) => {
  await fixture(page, { outcomes: { slack: "cancelled", github: "owner" } });
  await page.goto("/log");
  await pickOnly(page, ["slack", "github", "linear"]);
  await halted(page, "Slack", "Slack setup was cancelled");
  await dialog(page).getByRole("button", { name: "Skip Slack" }).click();
  await halted(
    page,
    "GitHub",
    "Only the GitHub account or organization owner can connect it"
  );
  await shot(page, "edge-relay-owner");
  await dialog(page).getByRole("button", { name: "Skip GitHub" }).click();
  const record = await recordStep(page);
  await expect(record.getByRole("region")).toHaveCount(1);
  await expect(
    record.getByRole("region", { name: REGION.linear })
  ).toBeVisible();
});

test("a failed return holds the relay on that provider with a retry", async ({
  page,
}) => {
  const state = await fixture(page, {
    outcomes: { slack: "failed", github: "connected" },
  });
  await page.goto("/log");
  await pickOnly(page, ["slack", "github"]);
  await halted(page, "Slack", "Couldn’t finish Slack setup");
  await shot(page, "edge-relay-failed");
  expect(JSON.parse((await relayState(page)) ?? "{}").steps).toEqual([
    { kind: "slack", error: "failed" },
    { kind: "github" },
  ]);
  await page.keyboard.press("Enter");
  await halted(page, "Slack", "Couldn’t finish Slack setup");
  await dialog(page).getByRole("button", { name: "Skip Slack" }).click();
  const record = await recordStep(page);
  await expect(record.getByRole("region")).toHaveCount(1);
  await expect(
    record.getByRole("region", { name: REGION.github })
  ).toBeVisible();
  expect(state.saved).toEqual([]);
});

test("a relay where nothing connects closes once the failure is skipped", async ({
  page,
}) => {
  await fixture(page, { outcomes: { slack: "failed" } });
  await page.goto("/log");
  await pickOnly(page, ["slack"]);
  await halted(page, "Slack", "Couldn’t finish Slack setup");
  await dialog(page).getByRole("button", { name: "Skip Slack" }).click();
  await expect(dialog(page)).toHaveCount(0);
  expect(await relayState(page)).toBeNull();
});

test("a failed provider start stops the relay instead of opening the next one", async ({
  page,
}) => {
  allowed = API_FAILED;
  await fixture(page, { slackStartStatus: 500 });
  await page.goto("/log");
  await pickOnly(page, ["slack", "github"]);
  await halted(page, "Slack", "Couldn’t finish Slack setup");
  await dialog(page).getByRole("button", { name: "Skip Slack" }).click();
  await opening(page, "GitHub");
});

test("a replayed or stale return neither double-counts nor reopens the dialog", async ({
  page,
}) => {
  await fixture(page, { githubPage: true });
  await page.goto("/log");
  await pickOnly(page, ["slack", "github"]);
  await opening(page, "GitHub");
  await page.goto("/sources?slack=connected&source=src_slack");
  await opening(page, "GitHub");
  await expect(page).toHaveURL(SOURCES);
  const relay = JSON.parse((await relayState(page)) ?? "{}");
  expect(relay.steps).toEqual([
    { kind: "slack", outcome: "connected", id: "src_slack" },
    { kind: "github" },
  ]);
  await page.goto("/sources?linear=connected&source=src_lin_other");
  await opening(page, "GitHub");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  expect(await relayState(page)).toBeNull();
  await page.goto("/sources?slack=connected&source=src_slack");
  await expect(page.getByText("Slack connected")).toBeVisible();
  await expect(dialog(page)).toHaveAccessibleName("Choose channels");
  expect(await relayState(page)).toBeNull();
});

test("a refresh mid-queue keeps the queue and its progress", async ({
  page,
}) => {
  await fixture(page);
  await page.goto("/log");
  await pickOnly(page, ["slack", "github", "linear"]);
  await opening(page, "GitHub");
  await page.reload();
  await opening(page, "GitHub");
  await expect(
    dialog(page).getByRole("listitem", { name: "Slack" })
  ).toBeVisible();
  await opening(page, "Linear");
  await recordStep(page);
  await page.reload();
  const record = await recordStep(page);
  await expect(
    record.getByRole("region", { name: REGION.slack }).getByText("4 of 7")
  ).toBeVisible();
});

test("going back from a provider page doesn't bounce you back to it", async ({
  page,
}) => {
  await fixture(page, { githubPage: true });
  await page.goto("/log");
  await pickOnly(page, ["slack", "github", "linear"]);
  await expect(page).toHaveURL(GITHUB_PAGE, { timeout: LOADED });
  await page.goBack();
  await opening(page, "GitHub");
  await page.waitForTimeout(4500);
  await expect(page).toHaveURL(SOURCES);
  await expect(
    dialog(page).getByRole("button", { name: "Open now" })
  ).toBeEnabled();
  await page.goForward();
  await expect(page).toHaveURL(GITHUB_PAGE);
  await page.goBack();
  await dialog(page)
    .getByRole("button", { name: "Skip GitHub" })
    .click({ timeout: LOADED });
  await recordStep(page);
});

test("double clicks start one relay and save once", async ({ page }) => {
  const state = await fixture(page, { outcomes: { github: "connected" } });
  await page.goto("/log");
  await expect(
    dialog(page).getByRole("heading", { name: "Pick your sources" })
  ).toBeVisible({ timeout: LOADED });
  await dialog(page).getByRole("button", { name: "Connect 3" }).dblclick();
  const record = await recordStep(page);
  expect(JSON.parse((await relayState(page)) ?? "{}").steps).toHaveLength(3);
  await record.getByRole("button", { name: "Start recording" }).dblclick();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  expect(state.saved.map(({ kind }) => kind)).toEqual([
    "slack",
    "github",
    "linear",
  ]);
});

test("GitHub approval arriving later, and a skipped source added from Sources", async ({
  page,
}) => {
  const state = await fixture(page);
  await page.goto("/log");
  await pickOnly(page, ["slack", "github", "linear"]);
  await opening(page, "GitHub");
  await page.keyboard.press("Enter");
  await opening(page, "Linear");
  await dialog(page).getByRole("button", { name: "Skip Linear" }).click();
  const record = await recordStep(page);
  await expect(record.getByRole("region", { name: REGION.linear })).toHaveCount(
    0
  );
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(record.getByText("Waiting on owner")).toBeVisible({
    timeout: LOADED,
  });
  await record.getByRole("button", { name: "Open Workspace" }).click();
  await expect(dialog(page)).toHaveCount(0);

  state.github = [LIVE_GITHUB];
  await page.goto("/sources?view=grid");
  await expect(page.getByRole("link", { name: ACME_GITHUB })).toBeVisible({
    timeout: LOADED,
  });
  await expect(
    page.getByRole("button", { name: "GitHub", exact: true })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Linear", exact: true }).click();
  await page.getByRole("button", { name: "Connect 1" }).click();
  const added = await recordStep(page);
  await expect(added.getByRole("region")).toHaveCount(1);
  await expect(
    added.getByRole("region", { name: REGION.linear }).getByText("All 3")
  ).toBeVisible();
});

test("already-connected sources skip first run, and a disconnected one can reconnect", async ({
  page,
}) => {
  await fixture(page, {
    sources: [{ ...SLACK_SOURCE, status: "live" }],
    github: [{ ...LIVE_GITHUB, status: "disconnected" }],
    outcomes: { github: "connected" },
  });
  await page.goto("/log");
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible({
    timeout: LOADED,
  });
  await expect(dialog(page)).toHaveCount(0);
  await page.goto("/sources?view=grid");
  await expect(page.getByRole("link", { name: ACME_SLACK })).toBeVisible({
    timeout: LOADED,
  });
  await expect(
    page.getByRole("button", { name: "Slack", exact: true })
  ).toHaveCount(0);
  await page.getByRole("button", { name: "GitHub", exact: true }).click();
  await page.getByRole("button", { name: "Connect 1" }).click();
  const record = await recordStep(page);
  await expect(
    record.getByRole("region", { name: REGION.github }).getByText("12")
  ).toBeVisible();
});

test("Slack with no channels shows 0 of 0 and an empty picker", async ({
  page,
}) => {
  await fixture(page, { channels: [] });
  await page.goto("/log");
  await pickOnly(page, ["slack"]);
  const slack = (await recordStep(page)).getByRole("region", {
    name: REGION.slack,
  });
  await expect(slack.getByText("0 of 0")).toBeVisible();
  await slack.getByRole("button", { name: "Add channel" }).click();
  await expect(page.getByText("No channels", { exact: true })).toBeVisible();
});

test("Slack with many channels searches the whole list", async ({ page }) => {
  const channels = Array.from({ length: 600 }, (_, index) => ({
    id: `C_${index}`,
    name: `channel-${index}`,
    members: index,
    recorded: false,
  }));
  const state = await fixture(page, { channels });
  await page.goto("/log");
  await pickOnly(page, ["slack"]);
  const record = await recordStep(page);
  const slack = record.getByRole("region", { name: REGION.slack });
  await expect(slack.getByText("4 of 600")).toBeVisible();
  await slack.getByRole("button", { name: "Add channel" }).click();
  await page
    .getByRole("combobox", { name: "Search channels" })
    .fill("channel-17");
  await page.getByRole("option", { name: CHANNEL_17 }).first().click();
  await page.keyboard.press("Escape");
  await expect(slack.getByText("5 of 600")).toBeVisible();
  await shot(page, "edge-many-channels");
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  expect(state.saved[0]?.body).toEqual({
    sourceId: "src_slack",
    ids: ["C_599", "C_598", "C_597", "C_596", "C_17"],
  });
});

test("deselecting every channel saves an empty selection", async ({ page }) => {
  const state = await fixture(page);
  await page.goto("/log");
  await pickOnly(page, ["slack"]);
  const record = await recordStep(page);
  const slack = record.getByRole("region", { name: REGION.slack });
  for (const name of ["general", "random", "eng", "incidents"]) {
    await slack.getByRole("button", { name: `Remove #${name}` }).click();
  }
  await expect(slack.getByText("0 of 7")).toBeVisible();
  await shot(page, "edge-no-channels-picked");
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  expect(state.saved).toEqual([
    {
      kind: "slack",
      body: { sourceId: "src_slack", ids: [] },
    },
  ]);
});

test("Select all picks every channel, members-only ones included, and the default pick skips them", async ({
  page,
}) => {
  const state = await fixture(page, {
    channels: [
      ...CHANNELS,
      {
        id: "C_PARTNER",
        name: "acme-partner",
        recorded: false,
        members: 40,
        restricted: true,
      },
    ],
  });
  await page.goto("/log");
  await pickOnly(page, ["slack"]);
  const record = await recordStep(page);
  const slack = record.getByRole("region", { name: REGION.slack });
  await expect(slack.getByText("4 of 8")).toBeVisible();
  await slack.getByRole("button", { name: "Add channel" }).click();
  await expect(
    page.getByRole("option", { name: PARTNER_CHANNEL })
  ).toBeEnabled();
  await shot(page, "edge-select-partial");
  await page.getByRole("checkbox", { name: "Select all" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Select all" })
  ).toBeChecked();
  await expect(slack.getByText("8 of 8")).toBeVisible();
  await expect(slack.getByText("+ 4 more")).toBeVisible();
  await shot(page, "edge-select-all");
  await page.getByRole("combobox", { name: "Search channels" }).fill("de");
  const matching = page.getByRole("checkbox", { name: "Select 3 matching" });
  await expect(matching).toBeChecked();
  await matching.click();
  await expect(matching).not.toBeChecked();
  await shot(page, "edge-select-matching");
  await page.keyboard.press("Escape");
  await expect(slack.getByText("4 of 8")).toBeVisible();
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  const saved = state.saved[0]?.body as { ids: string[] };
  expect(saved.ids.toSorted()).toEqual([
    "C_ENG",
    "C_GENERAL",
    "C_RANDOM",
    "C_RELEASES",
  ]);
});

test("a slow channel list reserves its row and holds the primary button", async ({
  page,
}) => {
  await fixture(page, { channelDelayMs: 2500 });
  await page.goto("/log");
  await pickOnly(page, ["slack"]);
  const record = await recordStep(page);
  const slack = record.getByRole("region", { name: REGION.slack });
  await expect(slack).toHaveAttribute("aria-busy", "true");
  await expect(
    record.getByRole("button", { name: "Start recording" })
  ).toBeDisabled();
  await shot(page, "edge-channels-loading");
  const loadingBox = await slack.boundingBox();
  await expect(slack.getByText("4 of 7")).toBeVisible({ timeout: LOADED });
  expect((await slack.boundingBox())?.height).toBe(loadingBox?.height);
  await expect(
    record.getByRole("button", { name: "Start recording" })
  ).toBeEnabled();
});

test("a failed channel list offers a retry and doesn't block the others", async ({
  page,
}) => {
  allowed = API_FAILED;
  const state = await fixture(page, { channelFailures: 100 });
  await page.goto("/log");
  await pickOnly(page, ["slack", "linear"]);
  const record = await recordStep(page);
  const slack = record.getByRole("region", { name: REGION.slack });
  await expect(slack.getByText("Couldn’t load")).toBeVisible({
    timeout: LOADED,
  });
  await shot(page, "edge-channels-failed");
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  state.channelFailures = 0;
  await slack.getByRole("button", { name: "Retry" }).click();
  await expect(slack.getByText("4 of 7")).toBeVisible({ timeout: LOADED });
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  expect(state.saved).toHaveLength(2);
});

test("a failed save keeps the choices and succeeds on retry", async ({
  page,
}) => {
  allowed = API_FAILED;
  const state = await fixture(page, { saveFailures: 1 });
  await page.goto("/log");
  await pickOnly(page, ["slack"]);
  const record = await recordStep(page);
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(page.getByText("Couldn’t save. Try again.")).toBeVisible();
  await expect(
    record.getByRole("heading", { name: "What to record" })
  ).toBeVisible();
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  expect(state.saved).toHaveLength(1);
});

test("a single Linear team and a reconnected Slack keep their scopes", async ({
  page,
}) => {
  const state = await fixture(page, {
    teams: TEAMS.slice(0, 1),
    channels: CHANNELS.map((channel) =>
      channel.id === "C_DESIGN" ? { ...channel, recorded: true } : channel
    ),
  });
  await page.goto("/log");
  await pickOnly(page, ["slack", "linear"]);
  const record = await recordStep(page);
  await expect(
    record.getByRole("region", { name: REGION.linear }).getByText("All 1")
  ).toBeVisible();
  const slack = record.getByRole("region", { name: REGION.slack });
  await expect(slack.getByText("1 of 7")).toBeVisible();
  await expect(slack.getByText("# design")).toBeVisible();
  await record.getByRole("button", { name: "Start recording" }).click();
  await expect(
    record.getByRole("heading", { name: "You’re live" })
  ).toBeVisible({ timeout: LOADED });
  expect(state.saved.map(({ body }) => body)).toEqual([
    { sourceId: "src_slack", ids: ["C_DESIGN"] },
    { sourceId: "src_lin_acme", ids: ["t_ava"] },
  ]);
});

test("keyboard only: Tab and Space pick, Enter connects, Esc closes", async ({
  page,
}) => {
  await fixture(page, { githubPage: true });
  await page.goto("/log");
  const pick = dialog(page);
  await expect(
    pick.getByRole("heading", { name: "Pick your sources" })
  ).toBeVisible({ timeout: LOADED });
  await page.keyboard.press("Tab");
  await expect(pick.getByRole("button", { name: "Slack" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(pick.getByRole("button", { name: "Slack" })).toHaveAttribute(
    "aria-pressed",
    "false"
  );
  await page.keyboard.press("Tab");
  await expect(pick.getByRole("button", { name: "GitHub" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(pick.getByRole("button", { name: "Later" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(pick.getByRole("button", { name: "Connect 2" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Log" })).toBeVisible({
    timeout: LOADED,
  });
  await expect(dialog(page)).toHaveCount(0);

  await page.goto("/sources?view=grid");
  await page
    .getByRole("button", { name: "Linear", exact: true })
    .click({ timeout: LOADED });
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(SOURCES, {
    timeout: LOADED,
  });
  await recordStep(page);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  expect(await relayState(page)).toBeNull();
});

for (const theme of ["light", "dark"] as const) {
  test(`fits a 375px viewport in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await freshOnboarding(page, theme);
    await fixture(page, { githubPage: true });
    await page.goto("/log");
    const pick = dialog(page);
    await expect(
      pick.getByRole("heading", { name: "Pick your sources" })
    ).toBeVisible({ timeout: LOADED });
    const fits = () =>
      pick.evaluate((node) => node.scrollWidth <= node.clientWidth);
    expect(await fits()).toBe(true);
    await shot(page, `edge-375-${theme}-pick`);
    await pick.getByRole("button", { name: "Linear" }).click();
    await pick.getByRole("button", { name: "Connect 2" }).click();
    await expect(page).toHaveURL(GITHUB_PAGE, { timeout: LOADED });
    await page.goBack();
    await opening(page, "GitHub");
    expect(await fits()).toBe(true);
    await shot(page, `edge-375-${theme}-relay`);
    await dialog(page).getByRole("button", { name: "Skip GitHub" }).click();
    await recordStep(page);
    expect(await fits()).toBe(true);
    await shot(page, `edge-375-${theme}-record`);
  });
}

test("the Sources grid holds its layout when the relay is cleared", async ({
  page,
}) => {
  await fixture(page);
  await skipOnboarding(page);
  await page.goto("/sources?view=grid");
  await page
    .getByRole("button", { name: "Slack", exact: true })
    .click({ timeout: LOADED });
  await expect(page.getByText("1 picked")).toBeVisible();
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByText("1 picked")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Slack", exact: true })
  ).toHaveAttribute("aria-pressed", "false");
});

test("a stale source or organization link leaves Sources usable", async ({
  page,
}) => {
  await fixture(page);
  await skipOnboarding(page);
  await page.goto("/sources?source=src_gone");
  await expect(page.getByRole("heading", { name: "Sources" })).toBeVisible({
    timeout: LOADED,
  });
  await expect(dialog(page)).toHaveCount(0);
});
