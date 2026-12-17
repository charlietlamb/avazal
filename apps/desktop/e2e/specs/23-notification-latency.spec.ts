import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { prepareChat } from "../../../web/e2e/chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../../../web/e2e/slack";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";
import {
  type Hops,
  noticeTimes,
  recordHops,
  stats,
} from "../notification-hops";

const DM = "D0ALICEBOB";
const SAMPLES = Number(process.env.E2E_NOTIFY_SAMPLES ?? 12);
const SHOWN_WITHIN_MS = 10_000;
const SETTLE_MS = 400;
const P95_BUDGET_MS = 1000;
const RESULTS = join(
  import.meta.dirname,
  "../test-results/notification-latency"
);

const SCENARIOS = [
  "unfocused",
  "hidden",
  "minimized",
  "woken",
  "elsewhere",
] as const;
type Scenario = (typeof SCENARIOS)[number];
const BACKGROUND_STATE = { visible: true, minimized: false, focused: false };
const WINDOW_STATES = {
  unfocused: BACKGROUND_STATE,
  hidden: { visible: false },
  minimized: { minimized: true },
  woken: BACKGROUND_STATE,
  elsewhere: { visible: true, minimized: false, focused: true },
};

let desktop: Desktop;
let workspaceId = "";

const enterScenario = (scenario: Scenario) =>
  desktop.app.evaluate(({ BrowserWindow }, mode) => {
    const [window] = BrowserWindow.getAllWindows();
    if (window === undefined) {
      return;
    }
    window.show();
    if (mode === "hidden") {
      window.hide();
    }
    if (mode === "minimized") {
      window.minimize();
    }
    if (mode === "elsewhere") {
      window.focus();
    }
    if (mode === "unfocused" || mode === "woken") {
      window.blur();
    }
  }, scenario);

const windowState = () =>
  desktop.app.evaluate(({ BrowserWindow }) => {
    const [window] = BrowserWindow.getAllWindows();
    return {
      focused: window?.isFocused(),
      minimized: window?.isMinimized(),
      visible: window?.isVisible(),
    };
  });

const sleepAndWake = () =>
  desktop.app.evaluate(({ powerMonitor }) => {
    powerMonitor.emit("suspend");
    powerMonitor.emit("resume");
  });

type SampleAttempt = WebhookAttempt & {
  readonly messageTs: string;
  readonly deliveryId: string;
  readonly dispatchAt?: number;
  readonly shownAt?: number;
};

interface WebhookAttempt {
  readonly ackAt: number;
  readonly sentAt: number;
  readonly status: number;
  readonly traceId: string;
  readonly transport: "webhook";
}

const postDm = (text: string) =>
  slackControl<{
    readonly ts: string;
    readonly deliveryId: string;
    readonly delivery: WebhookAttempt;
  }>("/post", {
    channel: DM,
    user: SLACK.bob,
    text,
  });

const shownNotice = async (text: string) =>
  (await noticeTimes(desktop.app)).find((notice) => notice.body.includes(text));

const measure = async (page: Page, hops: Hops, scenario: Scenario) => {
  const totals: number[] = [];
  const attempts: SampleAttempt[] = [];
  let missed = 0;
  for (let sample = 0; sample < SAMPLES; sample += 1) {
    if (scenario === "woken") {
      await sleepAndWake();
    }
    const text = `${scenario} ping ${sample} ${Date.now()}`;
    const sentAt = Date.now();
    const { ts, deliveryId, delivery } = await postDm(text);
    expect(delivery).toMatchObject({ transport: "webhook", status: 200 });
    expect(delivery.ackAt).toBeGreaterThanOrEqual(delivery.sentAt);
    const shown = await expect
      .poll(() => shownNotice(text), {
        timeout: SHOWN_WITHIN_MS,
        intervals: [25],
      })
      .toBeDefined()
      .then(
        () => shownNotice(text),
        () => undefined
      );
    attempts.push({
      messageTs: ts,
      deliveryId,
      ...delivery,
      dispatchAt: shown?.dispatchAt,
      shownAt: shown?.at,
    });
    if (shown === undefined) {
      missed += 1;
    } else {
      totals.push(shown.at - sentAt);
      hops.mark(ts, sentAt, shown.at);
    }
    await page.waitForTimeout(SETTLE_MS);
  }
  return { attempts, totals, missed };
};

const importEverything = async (page: Page) => {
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
  await expect
    .poll(
      async () => {
        const response = await page.request.get(
          `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
        );
        const sidebar: {
          readonly rows: readonly {
            readonly conversation: { readonly externalId: string };
          }[];
        } = response.ok() ? await response.json() : { rows: [] };
        return sidebar.rows.some((row) => row.conversation.externalId === DM);
      },
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe(true);
};

test.describe.configure({ mode: "serial", timeout: 900_000 });

let hops: Hops;

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext();
  const page = await context.newPage();
  const origin = process.env.E2E_WEB_URL ?? process.env.BETTER_AUTH_URL ?? "";
  await page.request.post(`${origin}/api/dev/sign-in`, { headers: { origin } });
  await page.goto(origin);
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  await importEverything(page);
  await context.close();
  desktop = await launchDesktop();
  expect(
    await desktop.app.evaluate(({ Notification }) =>
      Notification.isSupported()
    ),
    "Electron native notifications must be available; on Linux use Xvfb and libnotify"
  ).toBe(true);
  await signInDesktop(desktop, browser);
  hops = await recordHops(desktop);
});

test.afterAll(async ({ browser }) => {
  await desktop?.app.close();
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

const openScreen = async (scenario: Scenario) => {
  const { window } = desktop;
  await enterScenario("unfocused");
  if (scenario === "elsewhere") {
    await window.goto("app://avazal/w");
    await expect(window.locator("[data-design=sidebar]")).toBeVisible();
  } else {
    await window.goto(`app://avazal/w/chat?workspace=${workspaceId}`);
    await expect(window.locator("[data-design=chat-sidebar]")).toBeVisible();
  }
  await window.waitForTimeout(2000);
  await enterScenario(scenario);
  await expect.poll(windowState).toMatchObject(WINDOW_STATES[scenario]);
};

for (const scenario of SCENARIOS) {
  test(`a Slack DM reaches a desktop notification fast: ${scenario}`, async () => {
    await openScreen(scenario);
    const { attempts, totals, missed } = await measure(
      desktop.window,
      hops,
      scenario
    );
    const result = {
      scenario,
      samples: SAMPLES,
      missed,
      attempts,
      total: stats(totals),
      hops: await hops.drain(),
    };
    mkdirSync(RESULTS, { recursive: true });
    const label = process.env.E2E_NOTIFY_LABEL ?? "run";
    writeFileSync(
      join(RESULTS, `${label}-${scenario}.json`),
      `${JSON.stringify(result, null, 2)}\n`
    );
    console.log(JSON.stringify(result));
    expect(missed).toBe(0);
    if (process.env.E2E_NOTIFY_BUDGET !== "off") {
      expect(result.total?.p95).toBeLessThan(P95_BUDGET_MS);
    }
  });
}
