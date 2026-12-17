import type { ElectronApplication } from "@playwright/test";
import { stackQuery } from "../../web/e2e/support";
import type { Desktop } from "./desktop";

interface ShownNotice {
  readonly at: number;
  readonly body: string;
  readonly dispatchAt: number;
  readonly title: string;
}

interface NoticeStore {
  __notices?: ShownNotice[];
}

interface Sample {
  readonly messageTs: string;
  readonly sentAt: number;
  readonly shownAt: number;
}

const RENDERER_HOPS = {
  list: "/v1/chat/events/list",
  refetch: "/v1/chat/activity",
} as const;

const percentile = (values: readonly number[], p: number) => {
  const sorted = values.toSorted((a, b) => a - b);
  return (
    sorted[
      Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
    ] ?? Number.NaN
  );
};

export const stats = (values: readonly number[]) =>
  values.length === 0
    ? null
    : {
        n: values.length,
        p50: percentile(values, 50),
        p95: percentile(values, 95),
        p99: percentile(values, 99),
      };

export const noticeTimes = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as NoticeStore).__notices ?? []);

export const watchNotices = (
  app: ElectronApplication,
  signal: "dispatch" | "show" = "dispatch"
) =>
  app.evaluate(({ Notification }, when) => {
    const store = globalThis as NoticeStore;
    if (store.__notices !== undefined) {
      return;
    }
    store.__notices = [];
    const show = Notification.prototype.show;
    Notification.prototype.show = function shown(
      this: InstanceType<typeof Notification>
    ) {
      const dispatchAt = Date.now();
      const record = () =>
        store.__notices?.push({
          at: Date.now(),
          dispatchAt,
          title: this.title,
          body: this.body,
        });
      if (when === "show") {
        this.once("show", record);
      } else {
        record();
      }
      return show.call(this);
    };
  }, signal);

const firstBetween = (
  times: readonly number[],
  after: number,
  before: number
) => times.find((time) => time >= after && time <= before);

const ingestedAt = async (messageTs: string) => {
  const [row] = await stackQuery<{ readonly created_at: Date }>(
    "select created_at from chat_events where type = 'message.upserted' and payload->>'messageId' = $1 order by seq limit 1",
    [messageTs]
  );
  return row?.created_at.getTime();
};

export const recordHops = async (desktop: Desktop) => {
  await watchNotices(desktop.app, "show");
  const cdp = await desktop.window.context().newCDPSession(desktop.window);
  await cdp.send("Network.enable");
  let offset: number | undefined;
  const frames: number[] = [];
  const finished = { list: [] as number[], refetch: [] as number[] };
  const urls = new Map<string, string>();
  const wall = (timestamp: number) => timestamp * 1000 + (offset ?? 0);
  cdp.on("Network.requestWillBeSent", (event) => {
    offset ??= event.wallTime * 1000 - event.timestamp * 1000;
    urls.set(event.requestId, event.request.url);
  });
  cdp.on("Network.eventSourceMessageReceived", (event) => {
    if (event.eventName === "message") {
      frames.push(wall(event.timestamp));
    }
  });
  cdp.on("Network.loadingFinished", (event) => {
    const url = urls.get(event.requestId) ?? "";
    for (const [hop, path] of Object.entries(RENDERER_HOPS)) {
      if (url.includes(path)) {
        finished[hop as keyof typeof RENDERER_HOPS].push(wall(event.timestamp));
      }
    }
  });
  let samples: Sample[] = [];
  return {
    mark: (messageTs: string, sentAt: number, shownAt: number) => {
      samples.push({ messageTs, sentAt, shownAt });
    },
    drain: async () => {
      const hops = {
        providerToIngest: [] as number[],
        ingestToShown: [] as number[],
        ingestToRendererHint: [] as number[],
        hintToEventList: [] as number[],
        eventListToActivity: [] as number[],
        activityToShown: [] as number[],
      };
      for (const { messageTs, sentAt, shownAt } of samples) {
        const ingest = await ingestedAt(messageTs);
        if (ingest === undefined) {
          continue;
        }
        hops.providerToIngest.push(ingest - sentAt);
        hops.ingestToShown.push(shownAt - ingest);
        const hint = firstBetween(frames, ingest, shownAt);
        const list =
          hint === undefined
            ? undefined
            : firstBetween(finished.list, hint, shownAt);
        const refetch =
          list === undefined
            ? undefined
            : firstBetween(finished.refetch, list, shownAt);
        if (hint !== undefined && list !== undefined && refetch !== undefined) {
          hops.ingestToRendererHint.push(hint - ingest);
          hops.hintToEventList.push(list - hint);
          hops.eventListToActivity.push(refetch - list);
          hops.activityToShown.push(shownAt - refetch);
        }
      }
      samples = [];
      return Object.fromEntries(
        Object.entries(hops).map(([hop, values]) => [hop, stats(values)])
      );
    },
  };
};

export type Hops = Awaited<ReturnType<typeof recordHops>>;
