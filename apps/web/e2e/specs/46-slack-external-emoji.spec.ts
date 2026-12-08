import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  message,
  prepareChat,
  threadPane,
} from "../chat";
import { expectHydrated } from "../hydration";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const PARTNER_CHANNEL = "C0PARTNER";
const PARTNER = /^acme-partner\b/;
const NAME = "bufo-wave";
const HINT = "Right-click to add to your organisation";
const ADD = "Add to your organisation";
const SHORTCODE = `:${NAME}:`;
const DISPLAY_URL = `https://emoji.slack-edge.com/T0PARTNER/${NAME}/4f2a9c.png`;
const CONFLICT_URL = DISPLAY_URL.replace(NAME, "partyparrot");
const LEAD = "Partner says hi";
const REACTED = "Partner reacted to this";
const THREAD_ROOT = "Partner thread root";
const THREAD_REPLY = "Partner thread reply";
const UNLISTED_REPLIES_WAIT_MS = 2 * SYNC_TIMEOUT_MS;
const REACTION_IMAGE_WAIT_MS = 10_000;
const BUFO = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="18" r="13" fill="#6ab04c"/><circle cx="10" cy="10" r="5" fill="#fff"/><circle cx="22" cy="10" r="5" fill="#fff"/><circle cx="10" cy="10" r="2.4" fill="#222"/><circle cx="22" cy="10" r="2.4" fill="#222"/><path d="M9 22 Q16 27 23 22" stroke="#222" stroke-width="1.6" fill="none"/></svg>`;

let workspaceId = "";

const external = (lead?: string) => ({
  type: "rich_text",
  block_id: lead === undefined ? "jumbo" : "inline",
  elements: [
    {
      type: "rich_text_section",
      elements: [
        ...(lead === undefined
          ? []
          : [
              { type: "text", text: `${lead} ` },
              { type: "emoji", name: "wave" },
              { type: "text", text: " " },
              { type: "emoji", name: "partyparrot", display_url: CONFLICT_URL },
              { type: "text", text: " " },
              { type: "emoji", name: "bufo-unresolved" },
              { type: "text", text: " " },
            ]),
        { type: "emoji", name: NAME, display_url: DISPLAY_URL },
      ],
    },
  ],
});

const post = (text: string, lead?: string) =>
  slackControl("/post", {
    channel: PARTNER_CHANNEL,
    user: SLACK.bob,
    text,
    blocks: [external(lead)],
  });

const openPartner = async (page: Page) => {
  await page.route("https://emoji.slack-edge.com/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: BUFO })
  );
  await page.goto(`/w/chat?workspace=${workspaceId}&tab=all`);
  const partner = chatSidebar(page).getByRole("link", { name: PARTNER });
  await expect(partner).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  const href = new URL((await partner.getAttribute("href")) ?? "", page.url());
  const conversationId = href.searchParams.get("open");
  expect(conversationId).not.toBeNull();
  await page.goto(
    `/w/chat?workspace=${workspaceId}&tab=all&conversation=${conversationId}`
  );
  return conversationId;
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 180_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await post(SHORTCODE);
  await post(`${LEAD} ${SHORTCODE}`, LEAD);
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  await page.request.put(`/v1/chat/workspaces/${workspaceId}/import`, {
    data: { mode: "all" },
  });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("Slack Connect custom emoji render as their image, inline and jumbo", async ({
  page,
}) => {
  await openPartner(page);
  const inline = message(page, LEAD);
  await expect(inline).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await page.screenshot({ path: test.info().outputPath("external-emoji.png") });
  const images = page.locator(`img[alt="${SHORTCODE}"]`);
  await expect(images).toHaveCount(2);
  await expect(inline.locator(`img[alt="${SHORTCODE}"]`)).toHaveAttribute(
    "src",
    DISPLAY_URL
  );
  await expect(images.first()).toHaveJSProperty("naturalWidth", 32);
  await expect(page.getByText(SHORTCODE, { exact: true })).toHaveCount(0);
  await inline.locator(`img[alt="${SHORTCODE}"]`).hover();
  await expect(page.getByText(HINT)).toBeVisible();
  const name = page.getByText(SHORTCODE, { exact: true });
  await expect(name).toBeVisible();
  const preview = name.locator("..").locator(`img[alt="${SHORTCODE}"]`);
  await expect(preview).toHaveAttribute("src", DISPLAY_URL);
  await expect.poll(async () => (await preview.boundingBox())?.width).toBe(64);
  await page.screenshot({
    path: test.info().outputPath("external-emoji-hover.png"),
  });
});

test("Slack Connect custom emoji reactions render as their image", async ({
  page,
}) => {
  await openPartner(page);
  const { ts } = await slackControl<{ ts: string }>("/post", {
    channel: PARTNER_CHANNEL,
    user: SLACK.bob,
    text: REACTED,
  });
  const reacted = message(page, REACTED);
  await expect(reacted).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  await slackControl("/react", {
    channel: PARTNER_CHANNEL,
    ts,
    name: NAME,
    user: SLACK.bob,
    url: DISPLAY_URL,
  });
  const pill = reacted.getByRole("button", { name: `${SHORTCODE} 1` });
  await expect(pill.locator(`img[alt="${SHORTCODE}"]`)).toHaveAttribute(
    "src",
    DISPLAY_URL,
    { timeout: REACTION_IMAGE_WAIT_MS }
  );
  await expect(pill.locator(`img[alt="${SHORTCODE}"]`)).toHaveJSProperty(
    "naturalWidth",
    32
  );
  await pill.hover();
  await expect(page.getByText(HINT)).toBeVisible();
  await pill.click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: ADD })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pill).toHaveAttribute("aria-pressed", "false");
  await pill.click();
  await expect(
    reacted.getByRole("button", { name: `${SHORTCODE} 2` })
  ).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({
    path: test.info().outputPath("external-emoji-reaction.png"),
  });
});

test("Slack Connect custom emoji reactions on a thread reply render as their image", async ({
  page,
}) => {
  await openPartner(page);
  const root = await slackControl<{ ts: string }>("/post", {
    channel: PARTNER_CHANNEL,
    user: SLACK.bob,
    text: THREAD_ROOT,
  });
  const { ts } = await slackControl<{ ts: string }>("/post", {
    channel: PARTNER_CHANNEL,
    user: SLACK.bob,
    text: THREAD_REPLY,
    threadTs: root.ts,
  });
  await message(page, THREAD_ROOT)
    .getByRole("link", { name: "1 reply" })
    .click({ timeout: UNLISTED_REPLIES_WAIT_MS });
  const reply = message(threadPane(page), THREAD_REPLY);
  await expect(reply).toBeVisible({ timeout: UNLISTED_REPLIES_WAIT_MS });
  await slackControl("/react", {
    channel: PARTNER_CHANNEL,
    ts,
    name: NAME,
    user: SLACK.bob,
    url: DISPLAY_URL,
  });
  const pill = reply.getByRole("button", { name: `${SHORTCODE} 1` });
  await expect(pill.locator(`img[alt="${SHORTCODE}"]`)).toHaveAttribute(
    "src",
    DISPLAY_URL,
    { timeout: REACTION_IMAGE_WAIT_MS }
  );
  await page.screenshot({
    path: test.info().outputPath("external-emoji-thread-reaction.png"),
  });
});

test("external emoji import is local, validated and idempotent", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  const conversationId = await openPartner(page);
  const inline = message(page, LEAD);
  await expectHydrated(inline);
  const emoji = inline.locator(`[data-emoji="${NAME}"]`);
  const add = page.getByRole("menuitem", { name: ADD });
  const menu = page.getByRole("menu");

  for (const name of ["wave", "partyparrot", "bufo-unresolved"]) {
    const other = inline.locator(`[data-emoji="${name}"]`);
    await other.hover();
    await expect(other).toHaveAttribute("data-popup-open", "");
    await expect(page.getByText(HINT)).toHaveCount(0);
    await other.click({ button: "right" });
    await expect(menu.getByText("Copy text", { exact: true })).toBeVisible();
    await expect(add).toHaveCount(0);
    await page.keyboard.press("Escape");
  }

  const path = `/v1/chat/workspaces/${workspaceId}/emoji`;
  const input = {
    conversationId,
    messageId: await inline.getAttribute("data-message"),
    name: NAME,
    url: DISPLAY_URL,
  };
  await slackControl("/chaos", { errorRate: 1, methods: ["reactions.get"] });
  try {
    expect((await page.request.post(path, { data: input })).status()).toBe(404);
    const { stats } = await slackControl<{ stats: { errors: number } }>(
      "/chaos"
    );
    expect(stats.errors).toBeGreaterThan(0);
  } finally {
    await slackControl("/chaos", {});
  }

  const wrongFile = { ...input, url: DISPLAY_URL.replace("4f2a9c", "other") };
  expect((await page.request.post(path, { data: wrongFile })).status()).toBe(
    404
  );
  const wrongHost = {
    ...input,
    url: DISPLAY_URL.replace("emoji.slack-edge.com", "example.invalid"),
  };
  expect((await page.request.post(path, { data: wrongHost })).status()).toBe(
    400
  );

  const conflict = { ...input, name: "partyparrot", url: CONFLICT_URL };
  expect((await page.request.post(path, { data: conflict })).status()).toBe(
    409
  );

  await emoji.click({ button: "right" });
  await expect(add).toBeVisible();
  await expect(menu.getByText("Copy text", { exact: true })).toHaveCount(0);
  await page.screenshot({
    path: test.info().outputPath("external-emoji-add-menu.png"),
  });
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith(path) && response.request().method() === "POST"
  );
  await add.click();
  expect((await saved).status()).toBe(204);
  await expect(page.getByText("Emoji available in your picker")).toBeVisible();
  expect((await page.request.post(path, { data: input })).status()).toBe(204);
  const catalog = await page.request.get(path);
  expect(catalog.ok()).toBe(true);
  expect(
    (await catalog.json()).filter(
      (entry: { name: string }) => entry.name === NAME
    )
  ).toEqual([{ name: NAME, url: DISPLAY_URL, aliasFor: null }]);

  await inline.hover();
  await inline.getByRole("button", { name: "Add reaction" }).click();
  await page.getByRole("textbox", { name: "Search emoji" }).fill(NAME);
  const pickerEmoji = page.getByRole("button", {
    name: SHORTCODE,
    exact: true,
  });
  await expect(pickerEmoji.locator("img")).toHaveAttribute("src", DISPLAY_URL);
  await page.screenshot({
    path: test.info().outputPath("external-emoji-picker.png"),
  });

  await page.reload();
  await expectHydrated(inline);
  await emoji.hover();
  await expect(emoji).toHaveAttribute("data-popup-open", "");
  await expect(page.getByText(HINT)).toHaveCount(0);
  await emoji.click({ button: "right" });
  await expect(menu.getByText("Copy text", { exact: true })).toBeVisible();
  await expect(add).toHaveCount(0);
});
