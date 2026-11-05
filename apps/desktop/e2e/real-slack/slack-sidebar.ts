import type { Browser } from "@playwright/test";
import { TEAM_ID } from "./connect-workspace";
import { type SlackState, slackCookieHeader, slackToken } from "./slack-state";

const SIDEBAR_ITEM = "[data-qa-channel-sidebar-channel-id]";
const SETTLE_MS = 6000;
const LOAD_MS = 60_000;

export type SlackSidebarBehavior =
  | ""
  | "hide_inactive_channels"
  | "hide_read_channels"
  | "show_mentions_only";

export const setSlackSidebarBehavior = async (
  state: SlackState,
  value: SlackSidebarBehavior
) => {
  const response = await fetch("https://slack.com/api/users.prefs.set", {
    method: "POST",
    headers: {
      cookie: slackCookieHeader(state),
      "user-agent": state.userAgent,
    },
    body: new URLSearchParams({
      token: (await slackToken(state)) ?? "",
      name: "sidebar_behavior",
      value,
    }),
  });
  const body = (await response.json()) as { ok: boolean; error?: string };
  if (!body.ok) {
    throw new Error(`users.prefs.set failed: ${body.error}`);
  }
};

export const slackSidebarIds = async (
  browser: Browser,
  state: SlackState,
  openChannel: string
) => {
  const context = await browser.newContext({
    storageState: { cookies: [...state.cookies], origins: [] },
    userAgent: state.userAgent,
  });
  try {
    const page = await context.newPage();
    await page.goto(`https://app.slack.com/client/${TEAM_ID}/${openChannel}`);
    await page.waitForSelector(SIDEBAR_ITEM, { timeout: LOAD_MS });
    await page.waitForTimeout(SETTLE_MS);
    const ids = await page.$$eval(SIDEBAR_ITEM, (items) =>
      items.map(
        (item) => item.getAttribute("data-qa-channel-sidebar-channel-id") ?? ""
      )
    );
    return {
      ids: [...new Set(ids)].toSorted(),
      screenshot: await page.screenshot(),
    };
  } finally {
    await context.close();
  }
};
