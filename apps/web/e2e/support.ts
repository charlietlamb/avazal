import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";
import { Client } from "pg";
import { visualLines } from "./visual-lines";

export type Tab = "needs_reply" | "waiting" | "updates" | "other";

const HERO_PNG = readFileSync(
  new URL("./fixtures/remote.png", import.meta.url)
);
const SIGN_IN_ATTEMPTS = 5;
const SEED_TIMEOUT_MS = 120_000;
const INBOX_URL = /\/inbox/;
const REMOTE_IMAGE = /^https:\/\/(images|t)\.(avazal\.test|posthog\.example)\//;

export const signInWithTestOrg = async (page: Page) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const button = page.getByRole("button", { name: "Use test org" });
  for (let attempt = 0; attempt < SIGN_IN_ATTEMPTS; attempt++) {
    if (INBOX_URL.test(page.url())) {
      return;
    }
    await button.click({ timeout: 5000 }).catch(() => undefined);
    await page
      .waitForURL(INBOX_URL, { timeout: SEED_TIMEOUT_MS, waitUntil: "commit" })
      .catch(() => undefined);
  }
  throw new Error("Use test org never reached the inbox");
};

const IMAGE_PROXY = "/v1/mail/image";

export const remoteImageOf = (url: string) => {
  const parsed = new URL(url);
  if (parsed.pathname.startsWith(`${IMAGE_PROXY}/`)) {
    const encoded = parsed.pathname.split("/").at(-1) ?? "";
    return Buffer.from(encoded, "base64url").toString();
  }
  return parsed.protocol === "https:" ? url : undefined;
};

export const serveRemoteImages = (page: Page) =>
  page.route(
    (url) => REMOTE_IMAGE.test(remoteImageOf(url.href) ?? ""),
    (route) => route.fulfill({ body: HERO_PNG, contentType: "image/png" })
  );

export const threadRow = (page: Page, subject: string) =>
  page.locator("[data-thread]").filter({ hasText: subject }).first();

export const openTab = async (page: Page, tab: Tab) => {
  await page.goto(`/inbox?tab=${tab}`, { waitUntil: "commit" });
  await expect(page.locator("[data-thread]").first()).toBeVisible();
};

export const openThread = async (page: Page, tab: Tab, subject: string) => {
  await openTab(page, tab);
  await threadRow(page, subject).click();
  await expect(page.locator("article h1")).toContainText(subject);
};

export const emailFrame = (page: Page) =>
  page.frameLocator("[data-testid=email-frame] iframe").last();

export const newestBody = (page: Page): Locator =>
  page
    .locator(
      ":is([data-testid=email-frame], [data-testid=message-plain]):not([data-skeleton] *)"
    )
    .last();

export const visibleText = async (page: Page) => {
  const body = newestBody(page);
  await expect(body).toBeVisible();
  if ((await body.getAttribute("data-testid")) === "email-frame") {
    await expect(body.locator("iframe")).not.toHaveCSS("height", "0px");
    return emailFrame(page).locator("body").evaluate(visualLines);
  }
  return body.evaluate(visualLines);
};

export const unreadDots = (row: Locator) => row.locator(".bg-unread");

const TRAILING_COUNT = /(\d+)\s*$/;

export const sidebarCount = async (page: Page, label: string) => {
  const link = page
    .getByRole("link")
    .filter({ hasText: new RegExp(`^${label}`) })
    .first();
  const count = TRAILING_COUNT.exec(await link.innerText())?.[1];
  return count === undefined ? 0 : Number(count);
};

export const sentThreadId = async (subject: string) => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const result = await client.query<{ thread_id: string }>(
      "SELECT thread_id FROM mail_messages WHERE subject = $1 AND 'SENT' = ANY(provider_labels) LIMIT 1",
      [subject]
    );
    return result.rows[0]?.thread_id;
  } finally {
    await client.end();
  }
};

const query = async <Row extends Record<string, unknown>>(
  sql: string,
  values: readonly unknown[]
) => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query<Row>(sql, [...values])).rows;
  } finally {
    await client.end();
  }
};

export interface OutboxRow {
  readonly attempts: number;
  readonly from: string;
  readonly id: string;
  readonly lastError: unknown;
  readonly sendAt: Date;
  readonly status: string;
}

export const outboxRows = async (
  subject: string
): Promise<readonly OutboxRow[]> => {
  const rows = await query<{
    id: string;
    attempts: number;
    from_email: string;
    last_error: unknown;
    send_at: Date;
    status: string;
  }>(
    "SELECT id, status, attempts, last_error, send_at, message->'from'->>'email' AS from_email FROM mail_outbox WHERE message->>'subject' = $1 ORDER BY created_at",
    [subject]
  );
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    attempts: row.attempts,
    lastError: row.last_error,
    sendAt: row.send_at,
    from: row.from_email,
  }));
};

export const toasts = (page: Page) => page.locator("[data-sonner-toast]");

export const setMailboxStatus = async (email: string, status: string) => {
  await query("UPDATE mail_accounts SET status = $2 WHERE email = $1", [
    email,
    status,
  ]);
};

export const backdateTokenFailures = async (minutes: number) => {
  await query(
    "UPDATE mail_sync_states SET token_failing_since = token_failing_since - make_interval(mins => $1) WHERE token_failing_since IS NOT NULL",
    [minutes]
  );
};

export const gmailControl = async (path: string, body?: unknown) => {
  const response = await fetch(`${process.env.E2E_GMAIL_CONTROL_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return response.status === 204 ? undefined : response.json();
};
