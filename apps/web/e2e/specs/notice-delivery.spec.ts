import { expect, test } from "@playwright/test";
import { toasts } from "../support";

const CLAIM_ENDPOINT = /\/v1\/notices\/claim(?:\/(?:ack|release))?$/;

test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async ({ context }) => {
  const response = await context.request.post("/api/dev/sign-in");
  expect(response.ok(), "test org sign-in failed").toBe(true);
});

interface Recorder {
  __attempts?: string[];
  __nativeOutcome?: "show" | "throw" | "error" | "silent";
  __notices?: string[];
  __offers?: number;
  __permission?: string;
  __subscribed?: boolean;
}

const recordNotices = (permission: string) => {
  const target = window as Window & Recorder;
  const notices: string[] = [];
  target.__notices = notices;
  target.__attempts = [];
  target.__subscribed = false;
  target.__offers = 0;
  target.__permission = permission;
  class RecordedChannel extends BroadcastChannel {
    constructor(name: string) {
      super(name);
      if (name.startsWith("avazal:notices:")) {
        target.__subscribed = true;
        this.addEventListener("message", (event) => {
          if (JSON.parse(event.data)._tag === "NoticeOffered") {
            target.__offers = (target.__offers ?? 0) + 1;
          }
        });
      }
    }
  }
  Object.defineProperty(window, "BroadcastChannel", { value: RecordedChannel });
  class RecordedNotification extends EventTarget {
    static get permission() {
      return target.__permission;
    }
    constructor(title: string) {
      super();
      const outcome = target.__nativeOutcome;
      target.__attempts?.push(title);
      if (outcome === "throw") {
        throw new TypeError("Notifications require a service worker");
      }
      if (outcome === "silent") {
        return;
      }
      setTimeout(() => {
        if (outcome === "error") {
          this.dispatchEvent(new Event("error"));
          return;
        }
        this.dispatchEvent(new Event("show"));
        notices.push(title);
      }, 0);
    }
    close() {
      setTimeout(() => this.dispatchEvent(new Event("close")), 0);
    }
  }
  Object.defineProperty(window, "Notification", {
    value: RecordedNotification,
  });
};

test("a new tab waits for the legacy notice leader to close", async ({
  context,
  page,
}) => {
  const legacy = await context.newPage();
  await legacy.route("**/notice-leader-fixture", (route) =>
    route.fulfill({ body: "", contentType: "text/html" })
  );
  await legacy.goto("/notice-leader-fixture");
  await legacy.evaluate(
    () =>
      new Promise<void>((ready) => {
        navigator.locks
          .request("avazal:notices", async () => {
            ready();
            await new Promise(() => undefined);
          })
          .catch(() => undefined);
      })
  );
  await page.goto("/");
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await navigator.locks.query()).pending?.map(({ name }) => name)
      )
    )
    .toContain("avazal:notices");

  const connected = page.waitForRequest("**/v1/notices/events?claim=client");
  await legacy.close();
  await connected;
});

test("an ineligible stream leader lets a second tab deliver a native-only notice", async ({
  context,
  page: leader,
}) => {
  const claimants: string[] = [];
  const title = "Native-only delivery";
  const offer = {
    id: "delivery-eligible-peer",
    reason: "reply",
    title,
    body: "A reply that is not configured for in-app delivery",
    path: "/chat",
    place: null,
    delivery: "native",
    inApp: false,
    offered: true,
    at: new Date().toISOString(),
  };
  const { promise, resolve } = Promise.withResolvers<void>();
  const stream = "**/v1/notices/events?claim=client";
  await context.route(stream, async (route) => {
    await promise;
    await route.fulfill({
      body: `id: terminal\nevent: notice\ndata: ${JSON.stringify(offer)}\n\n`,
      contentType: "text/event-stream",
    });
  });
  await context.route("**/v1/notices/claim", (route) => {
    const from = route.request().frame().page() === leader ? "leader" : "peer";
    claimants.push(from);
    return route.fulfill({ json: claimants.length === 1 });
  });

  await leader.addInitScript(recordNotices, "denied");
  const opened = leader.waitForRequest(stream);
  await leader.goto("/");
  await opened;

  const peer = await context.newPage();
  await peer.addInitScript(recordNotices, "granted");
  await peer.goto("/");
  await peer.waitForFunction(() => (window as Window & Recorder).__subscribed);
  resolve();

  const shown = (page: typeof peer) =>
    page.evaluate(() => (window as Window & Recorder).__notices);
  await expect.poll(() => shown(peer)).toEqual([title]);
  expect(await shown(leader)).toEqual([]);
  expect(claimants).toEqual(["peer"]);
});

for (const failure of ["permission changes", "throw", "error"] as const) {
  test(`a browser hands off its claim if ${failure} during dispatch`, async ({
    context,
    page: leader,
  }) => {
    const attempts: string[] = [];
    const title = "Handed-off notification";
    const stream = "**/v1/notices/events?claim=client";
    const subscribed = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    const peerPending = Promise.withResolvers<void>();
    const payload = JSON.stringify({
      id: "handoff",
      reason: "reply",
      title,
      body: title,
      path: "/chat",
      place: null,
      delivery: "native",
      inApp: false,
      offered: true,
      at: new Date().toISOString(),
    });

    await context.route(stream, async (route) => {
      await (route.request().headers()["last-event-id"]
        ? released.promise
        : subscribed.promise);
      await route.fulfill({
        body: `id: handoff\nevent: notice\ndata: ${payload}\n\n`,
        contentType: "text/event-stream",
      });
    });

    await leader.addInitScript(recordNotices, "granted");
    const opened = leader.waitForRequest(stream);
    await leader.goto("/");
    await opened;
    const peer = await context.newPage();
    await peer.addInitScript(recordNotices, "granted");
    await peer.goto("/");
    await peer.waitForFunction(
      () => (window as Window & Recorder).__subscribed
    );

    let ownerId: string | undefined;
    await context.route("**/v1/notices/claim", async (route) => {
      const isLeader = route.request().frame().page() === leader;
      if (isLeader) {
        attempts.push("leader claim");
        ownerId = route.request().postDataJSON().clientId;
        await peerPending.promise;
        await leader.evaluate((failure) => {
          const target = window as Window & Recorder;
          if (failure === "permission changes") {
            target.__permission = "denied";
          } else {
            target.__nativeOutcome = failure;
          }
        }, failure);
        await route.fulfill({ json: true });
        return;
      }
      attempts.push("peer claim");
      if (
        attempts.indexOf("peer claim") === attempts.lastIndexOf("peer claim")
      ) {
        peerPending.resolve();
        await peer.waitForFunction(
          () => (window as Window & Recorder).__offers === 2
        );
        await route.fulfill({ json: false });
      } else {
        await route.fulfill({ json: true });
      }
    });
    await context.route("**/v1/notices/claim/release", async (route) => {
      expect(route.request().frame().page()).toBe(leader);
      expect(route.request().postDataJSON()).toEqual({
        id: "handoff",
        clientId: ownerId,
      });
      attempts.push("leader release");
      await route.fulfill({ json: true });
      released.resolve();
    });
    subscribed.resolve();

    const shown = (page: typeof peer) =>
      page.evaluate(() => (window as Window & Recorder).__notices);
    await expect.poll(() => shown(peer)).toEqual([title]);
    expect(await shown(leader)).toEqual([]);
    expect(
      await leader.evaluate(() => (window as Window & Recorder).__attempts)
    ).toEqual(failure === "permission changes" ? [] : [title]);
    expect(attempts.slice(2)).toEqual(["leader release", "peer claim"]);
    expect(attempts.slice(0, 2).toSorted()).toEqual([
      "leader claim",
      "peer claim",
    ]);
  });
}

test("a browser can deliver a released offer once it is eligible again", async ({
  page,
}) => {
  const title = "Permission restored";
  const payload = JSON.stringify({
    id: "restored-permission",
    reason: "reply",
    title,
    body: title,
    path: "/chat",
    place: null,
    delivery: "native",
    inApp: false,
    offered: true,
    at: new Date().toISOString(),
  });
  const released = Promise.withResolvers<void>();
  let claims = 0;
  let acknowledgments = 0;
  await page.addInitScript(recordNotices, "granted");
  await page.route("**/v1/notices/events?claim=client", async (route) => {
    if (route.request().headers()["last-event-id"]) {
      await released.promise;
    }
    await route.fulfill({
      body: `id: restored-permission\nevent: notice\ndata: ${payload}\n\n`,
      contentType: "text/event-stream",
    });
  });
  await page.route("**/v1/notices/claim", async (route) => {
    claims += 1;
    if (claims === 1) {
      await page.evaluate(() => {
        (window as Window & Recorder).__permission = "denied";
      });
    }
    await route.fulfill({ json: true });
  });
  await page.route("**/v1/notices/claim/release", async (route) => {
    await page.evaluate(() => {
      (window as Window & Recorder).__permission = "granted";
    });
    await route.fulfill({ json: true });
    released.resolve();
  });
  await page.route("**/v1/notices/claim/ack", async (route) => {
    acknowledgments += 1;
    await route.fulfill({ json: true });
  });
  await page.goto("/");
  await expect.poll(() => acknowledgments).toBe(1);
  expect(claims).toBe(2);
  expect(
    await page.evaluate(() => (window as Window & Recorder).__notices)
  ).toEqual([title]);
});

test("a dropped claim response retries the same claim and acknowledges one display", async ({
  page,
}) => {
  const title = "Recovered claim";
  const claims: unknown[] = [];
  const acknowledgments: unknown[] = [];
  const notice = {
    at: new Date().toISOString(),
    body: title,
    delivery: "native",
    id: "lost-claim-response",
    inApp: false,
    path: "/chat",
    place: null,
    reason: "reply",
    title,
  };
  const offer = { ...notice, offered: true } as const;
  const frame = (value: typeof notice & { readonly offered?: true }) =>
    `id: ${value.id}\nevent: notice\ndata: ${JSON.stringify(value)}\n\n`;
  const replayMarker = "Replay processed";
  const acknowledged = Promise.withResolvers<void>();
  const stream = "**/v1/notices/events?claim=client";
  await page.route(stream, async (route) => {
    const replay = route.request().headers()["last-event-id"] !== undefined;
    if (replay) {
      await acknowledged.promise;
    }
    await route.fulfill({
      body: replay
        ? frame(offer) +
          frame({
            ...notice,
            id: "replay-marker",
            title: replayMarker,
          })
        : frame(offer).repeat(2),
      contentType: "text/event-stream",
    });
  });
  await page.route("**/v1/notices/claim", (route) => {
    claims.push(route.request().postDataJSON());
    return claims.length === 1
      ? route.abort("connectionreset")
      : route.fulfill({ json: true });
  });
  await page.route("**/v1/notices/claim/ack", async (route) => {
    acknowledgments.push(route.request().postDataJSON());
    await route.fulfill({ json: true });
    acknowledged.resolve();
  });
  await page.addInitScript(recordNotices, "granted");
  await page.goto("/");

  await expect
    .poll(() => page.evaluate(() => (window as Window & Recorder).__notices))
    .toEqual([title, replayMarker]);
  expect(claims).toHaveLength(2);
  expect(claims[0]).toEqual(claims[1]);
  expect(acknowledgments).toEqual([claims[0]]);
});

test("a replay after failed acknowledgments settles without a second notification", async ({
  page,
}) => {
  const title = "Acknowledge without redisplaying";
  const payload = JSON.stringify({
    at: new Date().toISOString(),
    body: title,
    delivery: "native",
    id: "failed-ack-response",
    inApp: false,
    offered: true,
    path: "/chat",
    place: null,
    reason: "reply",
    title,
  });
  const firstAttempt = Promise.withResolvers<void>();
  let acknowledgments = 0;
  let claims = 0;
  await page.route("**/v1/notices/events?claim=client", async (route) => {
    if (route.request().headers()["last-event-id"]) {
      await firstAttempt.promise;
    }
    await route.fulfill({
      body:
        acknowledgments > 2
          ? "id: settled\nevent: cursor\ndata: {}\n\n"
          : `id: replay\nevent: notice\ndata: ${payload}\n\n`,
      contentType: "text/event-stream",
    });
  });
  await page.route("**/v1/notices/claim", (route) => {
    claims += 1;
    return route.fulfill({ json: true });
  });
  await page.route("**/v1/notices/claim/ack", async (route) => {
    acknowledgments += 1;
    if (acknowledgments <= 2) {
      await route.abort("connectionreset");
      if (acknowledgments === 2) {
        firstAttempt.resolve();
      }
      return;
    }
    await route.fulfill({ json: true });
  });
  await page.addInitScript(recordNotices, "granted");
  await page.goto("/");

  await expect.poll(() => acknowledgments).toBe(3);
  expect(claims).toBe(2);
  expect(
    await page.evaluate(() => (window as Window & Recorder).__notices)
  ).toEqual([title]);
});

test("an unconfirmed native dispatch leaves the lease alone without showing a fallback", async ({
  page,
}) => {
  const title = "Unconfirmed native delivery";
  const marker = "Replay processed";
  const calls: string[] = [];
  const notice = {
    id: "native-timeout",
    title,
    body: title,
    path: "/chat",
    place: null,
    delivery: "native",
    reason: "dm",
    inApp: true,
    offered: true,
    at: new Date().toISOString(),
  };
  const frame = (value: typeof notice | Omit<typeof notice, "offered">) =>
    `id: ${value.id}\nevent: notice\ndata: ${JSON.stringify(value)}\n\n`;
  const retry = Promise.withResolvers<void>();
  await page.route("**/v1/notices/events?claim=client", async (route) => {
    const cursor = route.request().headers()["last-event-id"];
    const { offered: _, ...legacy } = notice;
    let body = frame(notice);
    if (cursor === notice.id) {
      await retry.promise;
      body += frame({ ...legacy, id: "timeout-marker", title: marker });
    } else if (cursor === "timeout-marker") {
      body = "id: timeout-marker\nevent: cursor\ndata: {}\n\n";
    }
    await route.fulfill({
      body,
      contentType: "text/event-stream",
    });
  });
  await page.route(CLAIM_ENDPOINT, (route) => {
    calls.push(new URL(route.request().url()).pathname);
    return route.fulfill({ json: true });
  });
  await page.clock.install();
  await page.addInitScript(recordNotices, "granted");
  await page.addInitScript(() => {
    (window as Window & Recorder).__nativeOutcome = "silent";
  });
  await page.goto("/");
  await page.waitForFunction(
    () => (window as Window & Recorder).__attempts?.length === 1
  );
  await page.clock.runFor(1500);
  await page.evaluate(() => {
    (window as Window & Recorder).__nativeOutcome = "show";
  });
  retry.resolve();

  await expect
    .poll(() => page.evaluate(() => (window as Window & Recorder).__notices))
    .toEqual([marker]);
  expect(
    await page.evaluate(() => (window as Window & Recorder).__attempts)
  ).toEqual([title, marker]);
  expect(calls).toEqual(["/v1/notices/claim"]);
  await expect(toasts(page).filter({ hasText: title })).toHaveCount(0);
});
