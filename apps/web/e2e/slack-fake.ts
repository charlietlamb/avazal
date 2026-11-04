import { existsSync } from "node:fs";
import { type Browser, expect, type Page } from "@playwright/test";
import { CHAT_STATE } from "./chat";

export const SLACK_SYNC_TIMEOUT_MS = 60_000;

export const SLACK_CONTROL = process.env.E2E_SLACK_CONTROL_URL;
export const SLACK = {
  alice: "U0ALICE",
  bob: "U0BOB",
  general: "C0GENERAL",
  random: "C0RANDOM",
} as const;

interface WorkspaceRow {
  readonly account: { readonly id: string };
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

export const linkSlack = async (page: Page) => {
  await page.goto("/");
  const started = await page.evaluate(async () => {
    const response = await fetch("/api/auth/oauth2/link", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "slack", callbackURL: "/chat" }),
    });
    return { status: response.status, body: await response.text() };
  });
  expect(started.status, started.body).toBe(200);
  const { url }: { readonly url: string } = JSON.parse(started.body);
  const consent = await fetch(url, { redirect: "manual" });
  const callback = consent.headers.get("location");
  expect(callback, "slack consent redirect").not.toBeNull();
  await page.goto(callback ?? "");
};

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
  }).toPass({ timeout: SLACK_SYNC_TIMEOUT_MS });
  return id;
};

export const disconnectSlack = async (browser: Browser) => {
  if (!existsSync(CHAT_STATE)) {
    return;
  }
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await page.goto("/");
  for (const row of await slackConnections(page)) {
    await page.evaluate(async (accountId) => {
      await fetch(`/v1/chat/accounts/${accountId}`, {
        method: "DELETE",
        credentials: "include",
      });
    }, row.account.id);
  }
  await expect.poll(async () => (await slackConnections(page)).length).toBe(0);
  await context.close();
};
