import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { expect, type Page } from "@playwright/test";

const run = promisify(execFile);

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));
const SEED = "packages/ledger/tests/scenarios/seed/seed-stack.ts";
const SEED_MS = 300_000;

export type BoardAsks = Readonly<
  Record<"globex" | "halcyon" | "eu" | "northwind" | "review" | "acme", string>
>;

export const ledger = async <A>(page: Page, operation: string, body = {}) => {
  const response = await page.request.post(`/api/ledger/v1/${operation}`, {
    data: body,
  });
  return { status: response.status(), body: (await response.json()) as A };
};

const connectSlack = async (page: Page) => {
  const { body } = await ledger<{ url: string }>(page, "slack/start");
  await page.goto(body.url);
  await expect(page).toHaveURL(/slack=connected/);
};

export const seedBoard = async (page: Page): Promise<BoardAsks> => {
  await connectSlack(page);
  const cookies = await page.context().cookies(page.url());
  const { stdout } = await run("bun", ["run", SEED], {
    cwd: ROOT,
    timeout: SEED_MS,
    env: {
      ...process.env,
      SCENARIO_COOKIE: cookies
        .map(({ name, value }) => `${name}=${value}`)
        .join("; "),
    },
  });
  return JSON.parse(stdout) as BoardAsks;
};
