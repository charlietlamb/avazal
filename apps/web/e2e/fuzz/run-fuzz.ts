import { expect, type Page, type TestInfo } from "@playwright/test";
import { chatSidebar } from "../chat";
import { recordShifts } from "../layout-shift";
import { serveRemoteImages } from "../support";
import {
  burst,
  draft,
  edit,
  react,
  remove,
  send,
  threadReply,
} from "./message-actions";
import {
  checkInvariants,
  type Fuzz,
  storedMessages,
  watchErrors,
} from "./model";
import {
  commandMenu,
  offlineSend,
  openConversation,
  scrollDuringIncoming,
  stepTabs,
  switchSpace,
} from "./nav-actions";
import { makeRng } from "./rng";
import { runSession, type SessionPlan, type WeightedActions } from "./session";

const HEAP_SAMPLE_EVERY = 10;
const ACTION_TIMEOUT_MS = 15_000;

const ACTIONS: WeightedActions<Fuzz> = [
  ["send", send, 8],
  ["burst", burst, 2],
  ["edit", edit, 2],
  ["delete", remove, 1],
  ["react", react, 2],
  ["thread", threadReply, 2],
  ["open", openConversation, 4],
  ["space", switchSpace, 1],
  ["command-k", commandMenu, 2],
  ["tabs", stepTabs, 2],
  ["incoming", scrollDuringIncoming, 2],
  ["offline", offlineSend, 1],
  [
    "draft",
    (fuzz) =>
      draft(fuzz, async () => {
        await openConversation(fuzz);
      }),
    2,
  ],
];

const appUrl = (page: Page, path: string) =>
  page.url().startsWith("about:") ? path : new URL(path, page.url()).toString();

export interface FuzzPlan extends SessionPlan {
  readonly maxHeapGrowthMb?: number;
}

const heapMb = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  await session.send("HeapProfiler.collectGarbage");
  const { usedSize } = await session.send("Runtime.getHeapUsage");
  await session.detach();
  return usedSize / 1024 / 1024;
};

const verifyDelivered = async (fuzz: Fuzz) => {
  const live = [...fuzz.sent.values()].filter(
    (sent) => !(sent.deleted || sent.thread)
  );
  const conversations = new Set(live.map((sent) => sent.conversation));
  for (const conversation of conversations) {
    const stored = await storedMessages(fuzz.page, conversation);
    for (const sent of live.filter(
      (item) => item.conversation === conversation
    )) {
      expect(
        stored.filter((content) => content.includes(sent.token)),
        `${sent.token} stored exactly once`
      ).toHaveLength(1);
    }
    await fuzz.page.goto(
      appUrl(fuzz.page, `/w/chat?conversation=${conversation}`)
    );
    await checkInvariants(fuzz);
  }
};

const expectHeapSettled = (
  fuzz: Fuzz,
  heap: readonly number[],
  maxHeapGrowthMb: number
) => {
  if (heap.length <= 2) {
    return;
  }
  const settled = Math.min(...heap.slice(1, 3));
  const last = Math.min(...heap.slice(-2));
  fuzz.log.push(`heap ${heap.map((value) => value.toFixed(1)).join(" ")}`);
  expect(last - settled, "heap growth over the session in MB").toBeLessThan(
    maxHeapGrowthMb
  );
};

export const runFuzz = async (
  page: Page,
  peer: Page,
  plan: FuzzPlan,
  info: TestInfo
) => {
  const fuzz: Fuzz = {
    errors: [],
    log: [],
    offline: false,
    page,
    peer,
    rng: makeRng(plan.seed),
    seed: plan.seed,
    sent: new Map(),
    serial: 0,
  };
  watchErrors(fuzz, page);
  await serveRemoteImages(page);
  page.setDefaultTimeout(ACTION_TIMEOUT_MS);
  await recordShifts(page);
  await page.goto(appUrl(page, "/w/chat"));
  await expect(chatSidebar(page)).toBeVisible();
  await openConversation(fuzz);
  const { maxHeapGrowthMb } = plan;
  const heap: number[] = [];
  return await runSession(
    {
      actions: ACTIONS,
      check: checkInvariants,
      fuzz,
      plan,
      onStep: async (_, step) => {
        if (maxHeapGrowthMb !== undefined && step % HEAP_SAMPLE_EVERY === 0) {
          heap.push(await heapMb(page));
        }
      },
      verify: async () => {
        await verifyDelivered(fuzz);
        if (maxHeapGrowthMb !== undefined) {
          expectHeapSettled(fuzz, heap, maxHeapGrowthMb);
        }
      },
    },
    info
  );
};
