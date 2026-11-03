import { chmodSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import {
  checkSlackState,
  SLACK_DOMAIN,
  type SlackState,
  slackCookies,
} from "./slack-state";

const SIGN_IN_TIMEOUT_MS = 15 * 60 * 1000;
const POLL_MS = 1000;
const CLIENT_BOOT_MS = 8000;
const TEAM_ID = process.env.SLACK_TEST_TEAM ?? "T0CB9435L4X";
const TEST_USERS: Readonly<Record<string, string>> = {
  parity: "charlielambdev@gmail.com",
  jimbob: "charlielambdev+tester2@gmail.com",
};
const who = process.argv[2] ?? "parity";
const expectedEmail = TEST_USERS[who];
const out = resolve(import.meta.dirname, "../../../../.e2e");

const browser = await chromium.launch({ headless: false });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  if (expectedEmail === undefined) {
    throw new Error(`unknown test user ${who}; use parity or jimbob`);
  }
  await page.goto(`https://${SLACK_DOMAIN}.slack.com/`);
  process.stdout.write(
    `Sign in to ${SLACK_DOMAIN}.slack.com as ${expectedEmail} with the email code (not Sign in with Google) in the window that opened.\n`
  );
  const deadline = Date.now() + SIGN_IN_TIMEOUT_MS;
  while (
    !(await context.cookies("https://slack.com")).some(
      (cookie) => cookie.name === "d"
    )
  ) {
    if (Date.now() > deadline) {
      throw new Error("timed out waiting for the Slack sign-in");
    }
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  const client = await context.newPage();
  await client
    .goto(`https://app.slack.com/client/${TEAM_ID}`)
    .catch(() => undefined);
  await client.waitForTimeout(CLIENT_BOOT_MS);
  const token = await client
    .evaluate((team) => {
      const config = JSON.parse(localStorage.getItem("localConfig_v2") ?? "{}");
      return (config.teams?.[team]?.token as string | undefined) ?? null;
    }, TEAM_ID)
    .catch(() => null);
  const storage = await context.storageState();
  const state: SlackState = {
    capturedAt: new Date().toISOString(),
    ...(token === null ? {} : { token }),
    userAgent: await context
      .newPage()
      .then((blank) => blank.evaluate(() => navigator.userAgent)),
    cookies: slackCookies(storage.cookies),
  };
  mkdirSync(out, { recursive: true, mode: 0o700 });
  const path = join(out, `slack-${who}-state.json`);
  writeFileSync(path, JSON.stringify(state), { mode: 0o600 });
  chmodSync(path, 0o600);
  const check = await checkSlackState(state);
  if (!check.ok) {
    throw new Error(`captured session does not work: ${check.reason}`);
  }
  if (check.email !== expectedEmail) {
    rmSync(path, { force: true });
    throw new Error(
      `signed in as ${check.email || check.user}, not the ${who} test user ${expectedEmail}; nothing was kept`
    );
  }
  process.stdout.write(
    `Captured a session for ${check.user} on ${check.team}. Saved to ${path}; store it in Infisical dev /e2e as SLACK_${who.toUpperCase()}_STATE.\n`
  );
} finally {
  await browser.close();
}
