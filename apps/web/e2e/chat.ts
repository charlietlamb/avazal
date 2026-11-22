import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { authStatePath } from "./auth-state";
import { expectHydrated } from "./hydration";
import { signInWithTestOrg } from "./support";

const SEED_SCRIPT = fileURLToPath(
  new URL("../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../..", import.meta.url));

const SIGN_IN_TIMEOUT_MS = 180_000;
const NOTIFICATIONS = /^Notifications/;

export const CHAT_STATE = authStatePath("chat-state.json");

const reseedChat = () => {
  if (!process.env.DATABASE_URL) {
    throw new Error(
      "reseedChat needs the e2e stack's DATABASE_URL, or bun falls back to .env.local"
    );
  }
  execFileSync("bun", ["run", SEED_SCRIPT, "canonical"], {
    cwd: ROOT,
    env: process.env,
    stdio: "pipe",
  });
};

export const prepareChat = async (browser: Browser) => {
  test.setTimeout(SIGN_IN_TIMEOUT_MS);
  reseedChat();
  const context = await browser.newContext({
    reducedMotion: "reduce",
    storageState: { cookies: [], origins: [] },
  });
  await signInWithTestOrg(await context.newPage());
  await context.storageState({ path: CHAT_STATE });
  await context.close();
};

export const chatSidebar = (page: Page) =>
  page.locator("[data-design=chat-sidebar]");

export const openChat = async (page: Page, path?: string) => {
  await page.goto(path ?? "/chat");
  await expectHydrated(chatSidebar(page));
  await expect(chatSidebar(page)).toBeVisible();
  if (path === undefined) {
    await page
      .getByRole("navigation", { name: "Apps" })
      .getByRole("link", { name: "Home" })
      .click();
    await expect(chatSidebar(page).getByRole("link").first()).toBeVisible();
  }
};

export const openNotifications = async (page: Page, tab?: string) => {
  await openChat(page);
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: NOTIFICATIONS })
    .click();
  if (tab !== undefined) {
    await page
      .getByRole("navigation", { name: "Notifications" })
      .getByRole("link", { name: new RegExp(`^${tab}`) })
      .click();
  }
};

export const sidebarLink = (page: Page, name: string) =>
  chatSidebar(page).getByRole("link", {
    name: new RegExp(`^${name}( \\d+)?( (Command|Control) J)?$`),
  });

export const conversationHref = async (page: Page, name: string) => {
  const href = await sidebarLink(page, name).getAttribute("href");
  expect(href, `sidebar link ${name}`).not.toBeNull();
  return href ?? "";
};

export const message = (scope: Page | Locator, text: string) =>
  scope.getByRole("article").filter({ hasText: text }).last();

export const composer = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true });

export const threadPane = (page: Page) =>
  page.getByRole("complementary").filter({ hasText: "Thread" });
