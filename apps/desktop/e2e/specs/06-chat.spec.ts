import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";

const CONVERSATION_URL = /conversation=/;
const THREADS_URL = /tab=threads/;
const CALENDAR_URL = /\/calendar/;
const CHAT_URL = /\/chat/;
const INBOX_URL = /^app:\/\/avazal\/(\?.*)?$/;
const TRAFFIC_LIGHTS_BOTTOM = 28;
const TRAFFIC_LIGHTS_RIGHT = 68;
const GO_TO_EMAIL = /^Go to Email (?:⌘|Ctrl ?)3$/;
const SLACK_AUTHORIZE = "http://127.0.0.1:9/slack/authorize";

let desktop: Desktop;

test.beforeEach(async ({ browser }) => {
  desktop = await launchDesktop();
  await signInDesktop(desktop, browser);
  await desktop.window.goto("app://avazal/chat");
  await expect(
    desktop.window.locator("[data-design=chat-sidebar]")
  ).toBeVisible();
});

test.afterEach(async () => {
  await desktop.app.close();
});

const chatSidebar = () => desktop.window.locator("[data-design=chat-sidebar]");

const openChannel = async (name: string) => {
  await chatSidebar().getByText(name, { exact: true }).click();
  await expect(desktop.window).toHaveURL(CONVERSATION_URL);
  await expect(
    desktop.window.getByRole("button", { name: `Close ${name}`, exact: true })
  ).toBeVisible();
};

const clickMenuItem = (id: string) =>
  desktop.app.evaluate(({ Menu }, itemId) => {
    const item = Menu.getApplicationMenu()?.getMenuItemById(itemId);
    if (!item) {
      throw new Error(`menu item ${itemId} missing`);
    }
    item.click();
  }, id);

test("chat opens the seeded workspace clear of the traffic lights", async () => {
  const { window } = desktop;
  await expect(chatSidebar().getByText("Brindle").first()).toBeVisible();
  const logo = await window
    .locator("nav[aria-label=Apps] > span")
    .first()
    .boundingBox();
  expect(logo?.y ?? 0).toBeGreaterThanOrEqual(TRAFFIC_LIGHTS_BOTTOM);
  const workspaceButton = await chatSidebar()
    .locator("button")
    .first()
    .boundingBox();
  expect(workspaceButton?.y ?? 0).toBeGreaterThanOrEqual(TRAFFIC_LIGHTS_BOTTOM);
  const firstTab = await window
    .locator("[data-tab-strip] a[href]")
    .first()
    .boundingBox();
  expect(firstTab?.x ?? 0).toBeGreaterThanOrEqual(TRAFFIC_LIGHTS_RIGHT);
  expect(
    await window.evaluate(() =>
      [...document.querySelectorAll("header.titlebar")].map((header) =>
        getComputedStyle(header).getPropertyValue("-webkit-app-region")
      )
    )
  ).toContain("drag");
});

test("an inactive chat tab stays clickable through its close slot on Calendar", async () => {
  const { window } = desktop;
  await openChannel("design");
  await window.goto("app://avazal/calendar");
  const tab = window.locator("[data-tab-id]").filter({ hasText: "design" });
  await expect(tab).toHaveCSS("-webkit-app-region", "no-drag");
  await tab.getByRole("link").hover();
  const close = tab.getByRole("button", { name: "Close design", exact: true });
  await expect(close).toBeVisible();
  await close.click();
  await expect(tab).toHaveCount(0);
  await expect(window).toHaveURL(CALENDAR_URL);
  await window.reload();
  await expect(tab).toHaveCount(0);
});

test("the native menu carries chat's commands on the chat page", async () => {
  const menus = await desktop.app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()?.items.map((item) => item.label)
  );
  expect(menus).toEqual(expect.arrayContaining(["Go", "Compose"]));
  expect(menus).not.toContain("Thread");
  await clickMenuItem("chat.threads");
  await expect(desktop.window).toHaveURL(THREADS_URL);
});

test("⌘B and View > Toggle sidebar collapse and expand the chat sidebar", async () => {
  const sidebar = desktop.window.locator('[data-slot="sidebar"][data-state]');
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
  await desktop.window.keyboard.press("Meta+b");
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
  await clickMenuItem("sidebar.toggle");
  await expect(sidebar).toHaveAttribute("data-state", "expanded");
});

test("⌘W closes the chat tab, not the window", async () => {
  const { window, app } = desktop;
  await openChannel("design");
  await window.keyboard.press("Meta+w");
  await expect(window).not.toHaveURL(CONVERSATION_URL);
  expect(
    await app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length
    )
  ).toBe(1);
});

test("tab shortcuts reopen, pick and step back through tabs", async () => {
  const { window } = desktop;
  await openChannel("design");
  await window.keyboard.press("Meta+w");
  await expect(window).not.toHaveURL(CONVERSATION_URL);
  await window.keyboard.press("Meta+Shift+t");
  await expect(window).toHaveURL(CONVERSATION_URL);
  await window.keyboard.press("Control+1");
  await expect(window).not.toHaveURL(CONVERSATION_URL);
  await window.keyboard.press("Meta+BracketLeft");
  await expect(window).toHaveURL(CONVERSATION_URL);
});

test("open tabs and the sidebar stay when switching between spaces", async () => {
  const { window } = desktop;
  await openChannel("design");
  await window.locator("nav[aria-label=Apps] a[href='/']").click();
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  const chatTab = window.locator("[data-tab-strip] [data-design=chat-tab]");
  await expect(chatTab.getByText("design")).toBeVisible();
  await chatTab.getByText("design").click();
  await expect(window).toHaveURL(CONVERSATION_URL);
  await expect(chatSidebar()).toBeVisible();
});

const holdFeatures = () =>
  desktop.app.evaluate(() => {
    const original = globalThis.fetch;
    const held = Promise.withResolvers<void>();
    Object.assign(globalThis, {
      releaseFeatures: held.resolve,
      fetch: (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
        new URL(input.toString()).pathname === "/v1/features"
          ? held.promise.then(() => original(input, init))
          : original(input, init),
    });
  });

const releaseFeatures = () =>
  desktop.app.evaluate(() => Reflect.get(globalThis, "releaseFeatures")());

const expectSpace = async (space: string, url: RegExp) => {
  await expect(desktop.window).toHaveURL(url);
  await expect(
    desktop.window.locator(`nav[aria-label=Apps] a[aria-label^="${space}"]`)
  ).toHaveAttribute("aria-current", "page");
};

test("command 1 right after loading Mail directly opens chat", async () => {
  const { window } = desktop;
  await window.goto("app://avazal/");
  await expect(
    window.locator("nav[aria-label=Apps] a[aria-label=Home]")
  ).toBeVisible();
  await window.keyboard.press("Meta+1");
  await expect(window).toHaveURL(CHAT_URL);
  await expect(chatSidebar()).toBeVisible();
});

for (const { key, space, url } of [
  { key: "Meta+1", space: "Home", url: CHAT_URL },
  { key: "Meta+3", space: "Email", url: INBOX_URL },
]) {
  test(`${key} pressed before features load on Settings opens ${space}`, async () => {
    const { window } = desktop;
    await holdFeatures();
    await window.goto("app://avazal/settings/appearance");
    await expect(
      window.locator("nav[aria-label=Apps] a[aria-label=Home]")
    ).toBeVisible();
    await window.keyboard.press(key);
    await releaseFeatures();
    await expectSpace(space, url);
  });
}

test("command 1, 3 and 4 switch spaces and holding command shows the hints", async () => {
  const { window } = desktop;
  const active = (label: string) =>
    window.locator(`nav[aria-label=Apps] a[aria-label^="${label}"]`);
  await window.keyboard.press("Meta+3");
  await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  await expect(active("Email")).toHaveAttribute("aria-current", "page");
  await window.keyboard.press("Meta+1");
  await expect(window).toHaveURL(CHAT_URL);
  await expect(chatSidebar()).toBeVisible();
  await window.keyboard.press("Meta+4");
  await expect(window).toHaveURL(CALENDAR_URL);
  await expect(window.locator("[data-design=calendar-sidebar]")).toBeVisible();
  await window.keyboard.press("Meta+3");
  await expect(active("Email")).toHaveAttribute("aria-current", "page");
  await window.keyboard.press("Meta+1");
  await expect(window).toHaveURL(CHAT_URL);
  const hint = window.locator(
    "nav[aria-label=Apps] a[href='/calendar'] > span[aria-hidden]"
  );
  await window.keyboard.down("Meta");
  await expect(hint).toHaveCSS("opacity", "1");
  await window.keyboard.up("Meta");
  await expect(hint).toHaveCSS("opacity", "0");
});

test("⌘K opens the command menu in chat and jumps to a conversation", async () => {
  const { window } = desktop;
  await window.keyboard.press("Meta+k");
  const menu = window.getByRole("dialog", { name: "Command menu" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option", { name: GO_TO_EMAIL })).toBeVisible();
  await menu.getByRole("combobox").fill("design");
  await expect(menu.getByRole("option").first()).toHaveText("designChannel↵");
  await window.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(window).toHaveURL(CONVERSATION_URL);
});

test("⌘N starts a new message", async () => {
  await desktop.window.keyboard.press("Meta+n");
  await expect(
    desktop.window.getByRole("dialog").or(desktop.window.getByText("To:"))
  ).toBeVisible();
});

test("a sent message shows in the conversation", async () => {
  const { window } = desktop;
  await openChannel("general");
  const text = `desktop e2e ${Date.now()}`;
  const composer = window.locator("[contenteditable=true]").last();
  await composer.click();
  await composer.pressSequentially(text);
  await composer.press("Enter");
  await expect(window.getByText(text)).toBeVisible();
});

test("connecting another workspace runs in the browser with a ticket", async ({
  browser,
}) => {
  const { window, nextExternalUrl } = desktop;
  await chatSidebar().locator("[data-design=workspace-menu-trigger]").click();
  await window
    .getByRole("menuitem", { name: "Connect another workspace" })
    .click();
  const linkUrl = await nextExternalUrl();
  expect(linkUrl).toContain("/api/auth/desktop/link?ticket=");

  const context = await browser.newContext();
  const started = await context.request.get(linkUrl, { maxRedirects: 0 });
  expect(started.status()).toBe(302);
  const authorize = new URL(started.headers().location ?? "");
  expect(`${authorize.origin}${authorize.pathname}`).toBe(SLACK_AUTHORIZE);
  expect(authorize.searchParams.get("client_id")).toBe("e2e");

  const replay = await context.request.get(linkUrl, { maxRedirects: 0 });
  expect(replay.status()).toBe(404);
  await context.close();
});
