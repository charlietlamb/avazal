import type { Browser } from "@playwright/test";
import { TEAM_ID } from "./connect-workspace";
import { type SlackState, slackCookieHeader, slackToken } from "./slack-state";

const SECTION_HEADING = "[data-qa^='channel_sidebar__section_heading_label']";

const SIDEBAR_ITEM = "[data-qa-channel-sidebar-channel-id]";
const SETTLE_MS = 6000;
const LOAD_MS = 60_000;

export type SlackSidebarBehavior =
  | ""
  | "hide_inactive_channels"
  | "hide_read_channels"
  | "show_mentions_only";

export const slackCall = async <A>(
  state: SlackState,
  method: string,
  params: Record<string, string> = {}
): Promise<A> => {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      cookie: slackCookieHeader(state),
      "user-agent": state.userAgent,
    },
    body: new URLSearchParams({
      token: (await slackToken(state)) ?? "",
      ...params,
    }),
  });
  const body = (await response.json()) as { ok: boolean; error?: string };
  if (!body.ok) {
    throw new Error(`${method} failed: ${body.error}`);
  }
  return body as A;
};

export const setSlackSidebarBehavior = async (
  state: SlackState,
  value: SlackSidebarBehavior
) => {
  await slackCall(state, "users.prefs.set", {
    name: "sidebar_behavior",
    value,
  });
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

export interface SidebarLayoutSection {
  readonly ids: readonly string[];
  readonly label: string;
}

const BADGE = "p-channel_sidebar__channel--has-badge";

export const slackSidebarLayout = async (
  browser: Browser,
  state: SlackState,
  openChannel: string
) => {
  const context = await browser.newContext({
    storageState: { cookies: [...state.cookies], origins: [] },
    userAgent: state.userAgent,
    viewport: { width: 1280, height: 1000 },
  });
  try {
    const page = await context.newPage();
    await page.goto(`https://app.slack.com/client/${TEAM_ID}/${openChannel}`);
    await page.waitForSelector(SIDEBAR_ITEM, { timeout: LOAD_MS });
    await page.waitForTimeout(SETTLE_MS);
    const sections = await page.$$eval(
      `${SECTION_HEADING}, ${SIDEBAR_ITEM}`,
      (items) => {
        const found: { ids: string[]; label: string }[] = [];
        for (const item of items) {
          const id = item.getAttribute("data-qa-channel-sidebar-channel-id");
          if (id === null) {
            found.push({ label: (item.textContent ?? "").trim(), ids: [] });
          } else if (found.at(-1)?.ids.at(-1) !== id) {
            found.at(-1)?.ids.push(id);
          }
        }
        return found;
      }
    );
    const badged = await page.$$eval(`${SIDEBAR_ITEM}.${BADGE}`, (items) =>
      items.map(
        (item) => item.getAttribute("data-qa-channel-sidebar-channel-id") ?? ""
      )
    );
    return {
      badged: new Set(badged),
      sections: sections as readonly SidebarLayoutSection[],
      screenshot: await page.screenshot(),
    };
  } finally {
    await context.close();
  }
};
