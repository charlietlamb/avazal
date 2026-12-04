import { existsSync } from "node:fs";
import { SLACK_SIGNIN_PROVIDER_ID } from "@avazal/slack/auth/scopes";
import { type Browser, expect, type Page } from "@playwright/test";
import { CHAT_STATE, chatSidebar, composer, prepareChat } from "./chat";

const OPEN_ATTEMPT_MS = 10_000;
const GENERAL = /^general\b/;

export const SLACK_CONTROL = process.env.E2E_SLACK_CONTROL_URL;
export const SYNC_TIMEOUT_MS = 60_000;
export const SLACK = {
  alice: "U0ALICE",
  bob: "U0BOB",
  general: "C0GENERAL",
  random: "C0RANDOM",
} as const;

interface WorkspaceRow {
  readonly account: { readonly id: string; readonly status: string };
  readonly workspace: { readonly id: string; readonly provider: string };
}

export const slackControl = async <A>(
  path: string,
  body?: unknown
): Promise<A> => {
  const response = await fetch(`${SLACK_CONTROL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return response.json();
};

const followSlackConsent = async (
  page: Page,
  endpoint: string,
  providerId: string,
  callbackURL: string
) => {
  const started = await page.evaluate(
    async ({ body, path }) => {
      const response = await fetch(path, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.text() };
    },
    { body: { providerId, callbackURL }, path: endpoint }
  );
  expect(started.status, started.body).toBe(200);
  const { url }: { readonly url: string } = JSON.parse(started.body);
  const consent = await fetch(url, { redirect: "manual" });
  const callback = consent.headers.get("location");
  expect(callback, "slack consent redirect").not.toBeNull();
  await page.goto(callback ?? "");
};

export const linkSlack = async (page: Page, providerId = "slack") => {
  await page.goto("/");
  await followSlackConsent(page, "/api/auth/oauth2/link", providerId, "/chat");
};

export const linkSlackSignIn = async (page: Page) => {
  await slackControl("/consent-as", { user: SLACK.alice });
  await linkSlack(page, SLACK_SIGNIN_PROVIDER_ID);
  await expect(page).toHaveURL((url) => url.pathname === "/chat");
};

export const signInWithSlack = async (page: Page, returnPath: string) => {
  await followSlackConsent(
    page,
    "/api/auth/sign-in/oauth2",
    SLACK_SIGNIN_PROVIDER_ID,
    returnPath
  );
  await expect(page).toHaveURL(returnPath);
};

const isLive = (row: WorkspaceRow) => row.account.status !== "revoked";

const slackConnections = async (page: Page) => {
  const response = await page.request.get("/v1/chat/workspaces");
  const rows: readonly WorkspaceRow[] = response.ok()
    ? await response.json()
    : [];
  return rows.filter((row) => row.workspace.provider === "slack");
};

export const slackWorkspaceId = async (page: Page) => {
  let id = "";
  await expect(async () => {
    id = (await slackConnections(page))[0]?.workspace.id ?? "";
    expect(id).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  return id;
};

const importAllSlack = async (page: Page, workspaceId: string) => {
  const imported = await page.evaluate(
    async (id) =>
      (
        await fetch(`/v1/chat/workspaces/${id}/import`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        })
      ).status,
    workspaceId
  );
  expect(imported).toBe(204);
};

export const importAllSlackViaRequest = (page: Page, workspaceId: string) =>
  page.request.put(`/v1/chat/workspaces/${workspaceId}/import`, {
    data: { mode: "all" },
  });

export const prepareSlackChat = async (
  browser: Browser,
  {
    seedBeforeLink,
    importAll = importAllSlack,
  }: {
    readonly seedBeforeLink?: () => Promise<unknown>;
    readonly importAll?: (page: Page, workspaceId: string) => Promise<unknown>;
  } = {}
) => {
  await disconnectSlack(browser);
  await prepareChat(browser);
  if (seedBeforeLink !== undefined) {
    await seedBeforeLink();
  }
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  await importAll(page, workspaceId);
  await context.close();
  return workspaceId;
};

export const openGeneral = async (page: Page, workspaceId: string) => {
  const general = chatSidebar(page).getByRole("link", { name: GENERAL });
  await expect(async () => {
    await page.goto(`/chat?workspace=${workspaceId}&tab=all`);
    await expect(general).toBeVisible({ timeout: OPEN_ATTEMPT_MS });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const href = new URL((await general.getAttribute("href")) ?? "", page.url());
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${href.searchParams.get("open")}`
  );
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
  return composer(page, "Message #general");
};

export const disconnectSlack = async (browser: Browser) => {
  if (!existsSync(CHAT_STATE)) {
    return;
  }
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await page.goto("/");
  await disconnectSlackOf(page);
  await context.close();
};

export const disconnectSlackOf = async (page: Page) => {
  for (const row of await slackConnections(page)) {
    await page.evaluate(async (accountId) => {
      await fetch(`/v1/chat/accounts/${accountId}`, {
        method: "DELETE",
        credentials: "include",
      });
    }, row.account.id);
  }
  await expect
    .poll(async () => (await slackConnections(page)).filter(isLive).length)
    .toBe(0);
};
