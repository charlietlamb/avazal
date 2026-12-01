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

interface Listed {
  readonly items: readonly { readonly id: string; readonly kind?: string }[];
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
    data: { name: `Artifacts ${RUN}`, scopes: ["messages:read"] },
  });
  expect(key.status()).toBeLessThan(300);
  const { secret } = (await key.json()) as { readonly secret: string };
  for (const kind of KINDS) {
    const saved = await page.request.post("/v1/documents.save", {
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
    data: { name: `Artifacts bad ${RUN}`, scopes: ["messages:read"] },
  });
  const { secret } = (await key.json()) as { readonly secret: string };
  const saved = await page.request.post("/v1/documents.save", {
    headers: { "x-api-key": secret, [RUN_HEADER]: runId },
    data: { kind: "page", title: "Nope", files: files.images },
  });
  expect(saved.status()).toBe(400);
});

test("what the run saved lists, reads and searches as documents", async ({
  page,
}) => {
  const key = await page.request.post("/v1/agents/keys", {
    data: {
      name: `Artifacts read ${RUN}`,
      scopes: ["documents:read", "search:read"],
    },
  });
  const { secret } = (await key.json()) as { readonly secret: string };
  const call = async <A>(path: string, data: object) => {
    const response = await page.request.post(path, {
      headers: { "x-api-key": secret },
      data,
    });
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()) as A;
  };
  const idsOf = ({ items }: Listed) => items.map(({ id }) => id);

  const byRun = await call<Listed>("/v1/documents.list", { run: runId });
  expect(byRun.items.map(({ kind }) => kind).sort()).toEqual([...KINDS].sort());
  const reports = await call<Listed>("/v1/documents.list", {
    run: runId,
    kind: "report",
  });
  expect(idsOf(reports)).toEqual([idOf("report")]);
  const named = await call<Listed>("/v1/documents.list", {
    query: TITLES.page,
  });
  expect(idsOf(named)).toContain(idOf("page"));
  const report = await call<object>("/v1/documents.get", {
    id: idOf("report"),
  });
  expect(report).toMatchObject({ markdown: REPORT, run: runId });
  const found = await call<Listed>("/v1/search.query", {
    q: TITLES.report,
    types: ["document"],
  });
  expect(idsOf(found)).toContain(idOf("report"));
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
  const share = `/v1/viewables/${idOf("images")}/share`;
  expect((await page.request.get(share)).status()).toBe(404);
  expect((await page.request.put(share)).status()).toBe(404);
  expect((await page.request.delete(share)).status()).toBe(404);
  await context.close();
});

const SIGNED_OUT = { storageState: { cookies: [], origins: [] } };
const tokens = new Map<Kind, string>();
const sharedPath = (kind: Kind) => `/share/${tokens.get(kind) ?? ""}`;
const sharedApi = (kind: Kind) => `/v1/shared/${tokens.get(kind) ?? ""}`;
const UNAVAILABLE = "This link isn’t available";

const accessPill = (page: Page, kind: Kind) =>
  frame(page, kind).locator("[data-viewable-access]");

const sharePopover = (page: Page) => page.locator("[data-share-popover]");

const settled = (locator: Locator) =>
  locator.evaluate((node) =>
    Promise.all(
      node.getAnimations({ subtree: true }).map((motion) => motion.finished)
    )
  );

const choose = (page: Page, access: "Workspace" | "Anyone with the link") =>
  sharePopover(page).getByRole("radio", { name: access }).click();

const publish = async (page: Page, kind: Kind) => {
  await page.goto(pathOf(kind));
  await accessPill(page, kind).click();
  await choose(page, "Anyone with the link");
  await expect(accessPill(page, kind)).toHaveText("Public");
  const share = await page.request.get(`/v1/viewables/${idOf(kind)}/share`);
  const { token } = (await share.json()) as { readonly token: string };
  tokens.set(kind, token);
  await page.keyboard.press("Escape");
};

for (const theme of ["dark", "light"] as const) {
  test(`the more menu opens the Share popover · ${theme}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(pathOf("report"));
    await frame(page, "report")
      .getByRole("button", { name: "More actions" })
      .click();
    await page.getByRole("menuitem", { name: "Share…" }).click();
    const popover = sharePopover(page);
    await expect(
      popover.getByRole("radio", { name: "Workspace" })
    ).toBeChecked();
    await expect(
      popover.getByRole("button", { name: "Copy link" })
    ).toBeVisible();
    await settled(popover);
    await page.screenshot({
      path: info.outputPath(`share-popover-workspace-${theme}.png`),
    });
    await choose(page, "Anyone with the link");
    await expect(accessPill(page, "report")).toHaveText("Public");
    await expect(
      popover.getByRole("radio", { name: "Anyone with the link" })
    ).toBeChecked();
    await settled(popover);
    await page.screenshot({
      path: info.outputPath(`share-popover-public-${theme}.png`),
    });
    await choose(page, "Workspace");
    await expect(accessPill(page, "report")).toHaveText("Workspace");
    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
  });
}

test("each kind publishes a link that works signed out, with nothing of the workspace", async ({
  browser,
  page,
}) => {
  for (const kind of KINDS) {
    await publish(page, kind);
  }
  const context = await browser.newContext(SIGNED_OUT);
  const visitor = await context.newPage();
  for (const kind of KINDS) {
    await visitor.goto(sharedPath(kind));
    const shown = visitor.locator(`[data-shared-viewable=${kind}]`);
    await expect(
      shown.getByRole("heading", { name: TITLES[kind], exact: true })
    ).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
    await expect(visitor.locator("[data-viewable-access]")).toHaveCount(0);
    await expect(
      visitor.getByRole("button", { name: "More actions" })
    ).toHaveCount(0);
    await expect(visitor.getByText("Open run")).toHaveCount(0);
    await expect(visitor.getByText("Claude Code")).toHaveCount(0);
    await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, nofollow"
    );
  }
  await visitor.goto(sharedPath("report"));
  await expect(
    visitor.getByText("the slider has no accessible name")
  ).toBeVisible();
  await visitor.goto(sharedPath("file"));
  const downloaded = visitor.waitForEvent("download");
  await visitor.getByRole("link", { name: "Download" }).click();
  expect((await downloaded).suggestedFilename()).toBe("launch-checklist.pdf");
  const body = await visitor.request.get(sharedApi("report"));
  expect(body.status()).toBe(200);
  expect(body.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect(body.headers()["cache-control"]).toBe("no-store");
  expect(Object.keys(await body.json()).sort()).toEqual([
    "_tag",
    "items",
    "kind",
    "title",
  ]);
  const item = await visitor.request.get(
    `${sharedApi("file")}/items/0?download=1`
  );
  expect(item.status()).toBe(200);
  expect(item.headers()["content-type"]).toBe("application/pdf");
  expect(item.headers()["content-disposition"]).toContain("attachment");
  expect(item.headers()["content-security-policy"]).toBe("sandbox");
  expect(item.headers()["x-content-type-options"]).toBe("nosniff");
  expect(item.headers()["cache-control"]).toBe("no-store");
  await context.close();
});

for (const theme of ["dark", "light"] as const) {
  test(`a public page stays sandboxed from its visitor · ${theme}`, async ({
    browser,
  }, info) => {
    const context = await browser.newContext(SIGNED_OUT);
    const visitor = await context.newPage();
    await visitor.emulateMedia({ colorScheme: theme });
    await visitor.goto(sharedPath("page"));
    await visitor.evaluate(() =>
      localStorage.setItem("e2e-secret", "parent-only")
    );
    await visitor.reload();
    const inside = visitor.frameLocator("[data-artifact-frame]");
    await expect(inside.locator("#probe")).toHaveText(SANDBOXED, {
      timeout: SYNC_TIMEOUT_MS,
    });
    await expect(inside.locator("#network")).toHaveText("blocked");
    await expect(visitor.locator("[data-artifact-frame]")).toHaveAttribute(
      "sandbox",
      "allow-scripts"
    );
    await visitor.screenshot({
      path: info.outputPath(`public-page-${theme}.png`),
    });
    await visitor.goto(sharedPath("images"));
    await expect(
      visitor.locator("[data-artifact-images] img").first()
    ).toHaveJSProperty("complete", true);
    await visitor.screenshot({
      path: info.outputPath(`public-images-${theme}.png`),
    });
    await context.close();
  });
}

test("a public token reaches its own artifact and nothing else", async ({
  browser,
}) => {
  const context = await browser.newContext(SIGNED_OUT);
  const visitor = await context.newPage();
  const token = tokens.get("page") ?? "";
  const own = await visitor.request.get(`${sharedApi("page")}/items/0`);
  expect(own.status()).toBe(200);
  const past = await visitor.request.get(`${sharedApi("page")}/items/1`);
  expect(past.status()).toBe(404);
  const guessed = await visitor.request.get(`/v1/shared/${"x".repeat(32)}`);
  expect(guessed.status()).toBe(404);
  for (const path of [
    `/v1/agents/artifacts/${idOf("report")}/items/0`,
    `/v1/agents/artifacts/${idOf("page")}/items/0`,
    `/v1/viewables/${idOf("page")}/share`,
    "/v1/agents/runs",
  ]) {
    for (const headers of [
      { authorization: `Bearer ${token}` },
      { "x-api-key": token },
      { cookie: `token=${token}` },
    ] as Record<string, string>[]) {
      const response = await visitor.request.get(path, { headers });
      expect(response.ok(), path).toBe(false);
    }
  }
  await context.close();
});

test("turning the link off makes the old link fail at once", async ({
  browser,
  page,
}) => {
  const old = sharedPath("report");
  await page.goto(pathOf("report"));
  await accessPill(page, "report").click();
  await choose(page, "Workspace");
  await expect(accessPill(page, "report")).toHaveText("Workspace");
  const context = await browser.newContext(SIGNED_OUT);
  const visitor = await context.newPage();
  await visitor.goto(old);
  await expect(visitor.getByText(UNAVAILABLE)).toBeVisible();
  expect((await visitor.request.get(sharedApi("report"))).status()).toBe(404);
  await publish(page, "report");
  expect(sharedPath("report")).not.toBe(old);
  await visitor.goto(old);
  await expect(visitor.getByText(UNAVAILABLE)).toBeVisible();
  await context.close();
});
