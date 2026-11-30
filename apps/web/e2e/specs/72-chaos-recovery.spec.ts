import { expect, test } from "@playwright/test";
import {
  CHAOS_BUGS,
  CHAOS_SEED,
  type ChaosRoom,
  callsPerSecond,
  clearChaos,
  closeChaosRoom,
  expectSentOnce,
  expectShownOnce,
  inSlack,
  openChaosRoom,
  openRoom,
  postFrom,
  postMessage,
  RECOVER_MS,
  setChaos,
  shoot,
  slackCalls,
  stamp,
  watchCrashes,
} from "../chaos";
import { CHAT_STATE, chatSidebar, message } from "../chat";
import { SLACK, slackControl } from "../slack";

const LIVE_STREAM = "**/v1/chat/events?*";
const OUTAGE_MS = 15_000;
const MAX_STREAM_ATTEMPTS = 15;
const MAX_POSTS_PER_SECOND = 2;

let room: ChaosRoom;
let crashes: string[] = [];

test.use({ storageState: CHAT_STATE, actionTimeout: RECOVER_MS });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  room = await openChaosRoom(browser, "chaos-recovery", { fresh: true });
});

test.afterAll(async ({ browser }) => {
  await closeChaosRoom(browser);
});

test.beforeEach(async ({ page }) => {
  test.setTimeout(150_000);
  crashes = watchCrashes(page);
  await openRoom(page, room);
});

test.afterEach(async ({ page }) => {
  await shoot(page, "final");
  await clearChaos();
  expect(crashes, "uncaught page errors").toEqual([]);
});

test("going offline and back catches up on missed messages once", async ({
  page,
}) => {
  await page.context().setOffline(true);
  const text = stamp("while offline");
  await postFrom(room, SLACK.bob, text);
  await page.waitForTimeout(3000);
  await page.context().setOffline(false);
  await expectShownOnce(page, text);
});

test("a dropped live stream reconnects with backoff and catches up", async ({
  page,
}) => {
  let attempts = 0;
  await page.route(LIVE_STREAM, (route) => {
    attempts += 1;
    return route.abort("connectionreset");
  });
  await page.context().setOffline(true);
  await page.context().setOffline(false);
  const text = stamp("during outage");
  await postFrom(room, SLACK.bob, text);
  await page.waitForTimeout(OUTAGE_MS);
  expect(attempts, "live stream reconnect attempts").toBeLessThanOrEqual(
    MAX_STREAM_ATTEMPTS
  );
  await page.unroute(LIVE_STREAM);
  await expectShownOnce(page, text);
});

test("a dropped Slack socket reconnects and delivers later events", async ({
  page,
}) => {
  await slackControl("/disconnect-socket", {});
  const text = stamp("after socket drop");
  await postFrom(room, SLACK.bob, text);
  await expectShownOnce(page, text);
});

test("a send under constant 429s backs off and lands once", async ({
  page,
}) => {
  test.fixme(true, CHAOS_BUGS.sendNotRetriedAfter429);
  const since = Date.now();
  await setChaos("rate-limited", {
    seed: CHAOS_SEED,
    rateLimitRate: 1,
    methods: ["chat.postMessage"],
  });
  const text = stamp("rate limited");
  await postMessage(page, room, text);
  await page.waitForTimeout(OUTAGE_MS);
  const posts = (await slackCalls()).filter((call) => call.at >= since);
  expect(callsPerSecond(posts, "chat.postMessage")).toBeLessThanOrEqual(
    MAX_POSTS_PER_SECOND
  );
  await clearChaos();
  await expectSentOnce(page, room, text);
});

test("a token revoked mid-session shows reconnect and keeps reading", async ({
  page,
}) => {
  await setChaos("revoked", { seed: CHAOS_SEED, revokeAfterCalls: 1 });
  const text = stamp("after revoke");
  await postMessage(page, room, text);
  await expect(chatSidebar(page)).toContainText("Slack disconnected", {
    timeout: RECOVER_MS,
  });
  await expect(
    chatSidebar(page).getByRole("button", { name: "Reconnect" })
  ).toBeVisible();
  await expect(message(page, `Welcome to #${room.name}`)).toBeVisible();
  await expect(message(page, text)).toContainText(
    "Not sent. Reconnect Slack to keep going."
  );
  await expect(page.getByText("Reconnect Slack to send")).toBeVisible();
  expect(await inSlack(room.channel, text)).toEqual([]);
});
