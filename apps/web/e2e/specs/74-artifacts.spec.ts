import { expect, type Locator, type Page, test } from "@playwright/test";
import { prepareAgentChat, runCard } from "../agent-chat";
import { base64, PDF, PROBE_PAGE, REPORT, screenshotPng } from "../artifacts";
import { CHAT_STATE, message } from "../chat";
import {
  disconnectSlack,
  openGeneral,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
} from "../slack";

type Kind = "page" | "images" | "report" | "file";

interface Saved {
  readonly id: string;
  readonly url: string;
}

const RUN = Date.now().toString(36);
const CLAUDE_ID = "U0CLAUDE";
const ASKED = `build the pricing preview ${RUN}`;
const RUN_HEADER = "x-avazal-run";
const TITLES: Readonly<Record<Kind, string>> = {
  page: "Pricing page preview",
  images: "Screenshots",
  report: "Accessibility report",
  file: "Launch checklist",
};
const KINDS = Object.keys(TITLES) as Kind[];
const SANDBOXED = JSON.stringify({
  cookie: "blocked",
  storage: "blocked",
  parent: "blocked",
  origin: "null",
});

const paths = new Map<Kind, string>();
let runId = "";
let chatWorkspace = "";

const pathOf = (kind: Kind) => paths.get(kind) ?? "";
const idOf = (kind: Kind) => pathOf(kind).split("/").at(-1) ?? "";

const frame = (scope: Page | Locator, kind: Kind) =>
  scope.locator(`[data-viewable=${kind}]`);

const paneOf = (page: Page, kind: Kind) =>
  page.locator("[data-pane-card]", { has: frame(page, kind) });

const cardRow = (page: Page, kind: Kind) =>
  runCard(message(page, ASKED)).locator(`[data-run-artifact=${kind}]`);

const files: Readonly<Record<Kind, readonly object[]>> = {
  page: [
    { name: "index.html", mimeType: "text/html", data: base64(PROBE_PAGE) },
  ],
  images: [
    {
      name: "desktop.png",
      mimeType: "image/png",
      data: screenshotPng(1440, 900, [18, 0, 255]),
    },
    {
      name: "mobile.png",
      mimeType: "image/png",
      data: screenshotPng(390, 844, [4, 120, 87]),
    },
  ],
  report: [
    { name: "report.md", mimeType: "text/markdown", data: base64(REPORT) },
  ],
  file: [
    { name: "launch-checklist.pdf", mimeType: "application/pdf", data: PDF },
  ],
};

const openChannelCard = async (page: Page) => {
  await openGeneral(page, chatWorkspace);
  await expect(cardRow(page, "page")).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 180_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await slackControl("/agent", {
    id: CLAUDE_ID,
    name: "Claude",
    reply: `On it: https://claude.ai/code/session_${RUN}`,
  });
  await slackControl("/join", { channel: SLACK.general, user: CLAUDE_ID });
  chatWorkspace = await prepareAgentChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  const box = await openGeneral(page, chatWorkspace);
  await box.click();
  await box.pressSequentially("@Claud");
  await expect(page.getByRole("option", { name: "Claude" })).toBeVisible();
  await box.press("Enter");
  await box.pressSequentially(` ${ASKED}`);
  await box.press("Enter");
  await expect(message(page, ASKED)).toBeVisible();
  const card = runCard(message(page, ASKED));
  await expect(card).toHaveCount(1, { timeout: SYNC_TIMEOUT_MS });
  runId = (await card.getAttribute("data-run-card")) ?? "";
  const key = await page.request.post("/v1/agents/keys", {
    data: { name: `Artifacts ${RUN}`, scopes: ["chat:read"] },
  });
  expect(key.status()).toBeLessThan(300);
  const { secret } = (await key.json()) as { readonly secret: string };
  for (const kind of KINDS) {
    const saved = await page.request.post("/v1/runs.artifact", {
      headers: { "x-api-key": secret, [RUN_HEADER]: runId },
      data: { kind, title: TITLES[kind], files: files[kind] },
    });
    expect(saved.status(), await saved.text()).toBe(200);
    const { url }: Saved = await saved.json();
    paths.set(kind, new URL(url).pathname);
  }
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("an artifact the run saves rejects a page that is not HTML", async ({
  page,
}) => {
  const key = await page.request.post("/v1/agents/keys", {
    data: { name: `Artifacts bad ${RUN}`, scopes: ["chat:read"] },
  });
  const { secret } = (await key.json()) as { readonly secret: string };
  const saved = await page.request.post("/v1/runs.artifact", {
    headers: { "x-api-key": secret, [RUN_HEADER]: runId },
    data: { kind: "page", title: "Nope", files: files.images },
  });
  expect(saved.status()).toBe(400);
});

for (const theme of ["dark", "light"] as const) {
  test(`the run card lists what the run made, and each opens in the side panel · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await openChannelCard(page);
    for (const kind of KINDS) {
      await expect(cardRow(page, kind)).toContainText(TITLES[kind]);
    }
    await expect(cardRow(page, "images")).toContainText("2 images");
    await message(page, ASKED).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath(`run-card-${theme}.png`) });

    await cardRow(page, "page").click();
    const pagePane = paneOf(page, "page");
    await expect(pagePane).toHaveCount(1);
    await expect(
      pagePane.getByRole("heading", { name: TITLES.page, exact: true })
    ).toBeVisible();
    const probe = pagePane
      .frameLocator("[data-artifact-frame]")
      .locator("#probe");
    await expect(probe).toHaveText(SANDBOXED);
    await page.screenshot({ path: info.outputPath(`panel-page-${theme}.png`) });

    await cardRow(page, "images").click();
    const images = paneOf(page, "images");
    await expect(images).toHaveCount(1);
    await expect(images.getByText("1 of 2")).toBeVisible();
    await images.getByRole("button", { name: "mobile.png" }).click();
    await expect(images.getByText("2 of 2")).toBeVisible();
    await expect(images.getByRole("img", { name: "mobile.png" })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`panel-images-${theme}.png`),
    });

    await cardRow(page, "report").click();
    const report = paneOf(page, "report");
    await expect(
      report.getByRole("heading", { name: "Pricing page · accessibility" })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(
      report.getByText("the slider has no accessible name")
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`panel-report-${theme}.png`),
    });

    await cardRow(page, "file").click();
    const file = paneOf(page, "file");
    await expect(file.getByText("launch-checklist.pdf").first()).toBeVisible();
    await expect(file.getByText("PDF ·")).toBeVisible();
    await page.screenshot({ path: info.outputPath(`panel-file-${theme}.png`) });
    await expect(page.locator("[data-pane-card]")).toHaveCount(2);
  });
}

test("a page runs sandboxed: no cookies, storage, parent or network", async ({
  page,
}) => {
  await page.goto(pathOf("page"));
  await page.evaluate(() => localStorage.setItem("e2e-secret", "parent-only"));
  await page.reload();
  const sandbox = page.locator("[data-artifact-frame]");
  await expect(sandbox).toHaveAttribute("sandbox", "allow-scripts");
  const inside = page.frameLocator("[data-artifact-frame]");
  await expect(inside.locator("#probe")).toHaveText(SANDBOXED, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(inside.locator("#network")).toHaveText("blocked");
  expect(await page.evaluate(() => localStorage.getItem("e2e-secret"))).toBe(
    "parent-only"
  );
  expect((await page.context().cookies()).length).toBeGreaterThan(0);
});

test("the page toolbar reloads and switches to a phone width", async ({
  page,
}) => {
  await page.goto(pathOf("page"));
  const sandbox = page.locator("[data-artifact-frame]");
  await expect(sandbox).toHaveAttribute("data-artifact-frame", "desktop");
  await page.getByRole("button", { name: "Mobile" }).click();
  await expect(sandbox).toHaveAttribute("data-artifact-frame", "mobile");
  expect((await sandbox.boundingBox())?.width).toBe(390);
  await page.getByRole("button", { name: "Reload" }).click();
  await expect(
    page.frameLocator("[data-artifact-frame]").locator("#probe")
  ).toHaveText(SANDBOXED);
  await expect(page.locator("[data-artifact-address]")).toHaveText(
    "index.html"
  );
});

test("⌘-click on a run output opens its web link in a new tab", async ({
  context,
  page,
}) => {
  await openChannelCard(page);
  const [opened] = await Promise.all([
    context.waitForEvent("page"),
    cardRow(page, "report").click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(opened).toHaveURL(new RegExp(`${pathOf("report")}$`));
  await expect(page.locator("[data-pane-card]")).toHaveCount(1);
});

test("the run pane lists the outputs and opens them in the side panel", async ({
  page,
}) => {
  await page.goto(`/agents?run=${runId}`);
  const outputs = page.locator("[data-run-pane] [data-run-artifact]");
  await expect(outputs).toHaveCount(KINDS.length, { timeout: SYNC_TIMEOUT_MS });
  await page.locator("[data-run-pane] [data-run-artifact=report]").click();
  await expect(frame(page, "report")).toBeVisible();
});

for (const theme of ["dark", "light"] as const) {
  test(`every kind's web link renders the same frame full width · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    for (const kind of KINDS) {
      await page.goto(pathOf(kind));
      const shown = frame(page, kind);
      await expect(
        shown.getByRole("heading", { name: TITLES[kind], exact: true })
      ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
      await expect(shown.getByRole("link", { name: "Open run" })).toBeVisible();
      await expect(shown.getByText("Claude Code · # general")).toBeVisible();
      await expect(
        shown.locator("[data-viewable-access=workspace]")
      ).toHaveText("Workspace");
      await page.screenshot({
        path: info.outputPath(`web-${kind}-${theme}.png`),
      });
    }
    const downloaded = page.waitForEvent("download");
    await frame(page, "file").getByRole("link", { name: "Download" }).click();
    expect((await downloaded).suggestedFilename()).toBe("launch-checklist.pdf");
  });
}

test("the header's more menu opens the run and downloads a single file", async ({
  page,
}) => {
  await page.goto(pathOf("file"));
  await frame(page, "file")
    .getByRole("button", { name: "More actions" })
    .click();
  await expect(page.getByRole("menuitem", { name: "Download" })).toBeVisible();
  await page.getByRole("menuitem", { name: "Open run" }).click();
  await expect(page).toHaveURL(new RegExp(`run=${runId}`));
});

test("a signed-out visitor gets nothing of an artifact", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  for (const kind of KINDS) {
    await page.goto(pathOf(kind));
    await expect(page.locator("body")).toBeVisible();
    await expect(frame(page, kind)).toHaveCount(0);
    const item = await page.request.get(
      `/v1/agents/artifacts/${idOf(kind)}/items/0`
    );
    expect(item.ok()).toBe(false);
  }
  await context.close();
});

test("someone outside the workspace is denied every artifact and its bytes", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin },
    data: {
      email: `outsider.${Date.now()}@elsewhere.example`,
      password: "correct-horse-battery-staple",
      name: "Outside Olive",
    },
  });
  expect(signedUp.status()).toBe(200);
  const resolved = await page.request.post("/v1/refs/resolve", {
    data: { urls: KINDS.map(pathOf) },
  });
  expect(resolved.ok()).toBe(true);
  expect(Object.keys(await resolved.json())).toEqual([]);
  for (const kind of KINDS) {
    const item = await page.request.get(
      `/v1/agents/artifacts/${idOf(kind)}/items/0`
    );
    expect(item.status()).toBe(404);
    await page.goto(pathOf(kind));
    await expect(frame(page, kind)).toHaveCount(0);
  }
  await context.close();
});
