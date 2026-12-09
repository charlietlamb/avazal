import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { InboxItem } from "@avazal/ledger/schema/inbox";
import { expect, type Page } from "@playwright/test";

const run = promisify(execFile);

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const SEED = "packages/ledger/tests/scenarios/seed/seed-stack.ts";
const SEED_MS = 480_000;
export const SEED_TIMEOUT_MS = SEED_MS + 60_000;
const CONNECTED = /[?&]source=src_/;

export interface Row {
  readonly action?: InboxItem["action"];
  readonly ask: string;
  readonly cause?: string;
  readonly chain?: string;
  readonly reason?: InboxItem["reason"];
  readonly shownAs?: string;
}

export interface Seeded {
  readonly asks: Readonly<Record<string, string>>;
  readonly expected: Readonly<
    Record<"needsYou" | "waiting" | "done", readonly Row[]>
  >;
}

export const ledger = async <A>(page: Page, operation: string, body = {}) => {
  const response = await page.request.post(`/api/ledger/v1/${operation}`, {
    data: body,
  });
  return { status: response.status(), body: (await response.json()) as A };
};

export const connectSlack = async (page: Page) => {
  const { body } = await ledger<{ url: string }>(page, "sources.connect", {
    kind: "slack",
  });
  await page.goto(body.url);
  await expect(page).toHaveURL(CONNECTED);
};

export const seedWith = async <A>(
  page: Page,
  script: string,
  ...args: readonly string[]
): Promise<A> => {
  const cookies = await page
    .context()
    .cookies(process.env.E2E_WEB_URL ?? page.url());
  const { stdout } = await run("bun", ["run", script, ...args], {
    cwd: ROOT,
    timeout: SEED_MS,
    env: {
      ...process.env,
      SCENARIO_COOKIE: cookies
        .map(({ name, value }) => `${name}=${value}`)
        .join("; "),
    },
  });
  return JSON.parse(stdout) as A;
};

export const seedBoard = async (page: Page, state?: string) => {
  if (state === undefined) {
    await connectSlack(page);
  }
  return seedWith<Seeded>(page, SEED, ...(state === undefined ? [] : [state]));
};
