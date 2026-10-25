import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { chatSidebar } from "../chat";
import { recordShifts } from "../layout-shift";
import {
  burst,
  draft,
  edit,
  react,
  remove,
  send,
  threadReply,
} from "./message-actions";
import { checkInvariants, type Fuzz, stream, watchErrors } from "./model";
import {
  commandMenu,
  offlineSend,
  openConversation,
  scrollDuringIncoming,
  stepTabs,
  switchSpace,
} from "./nav-actions";
import { makeRng } from "./rng";

const FAILURES = fileURLToPath(
  new URL("../test-results/fuzz", import.meta.url)
);
const HEAP_SAMPLE_EVERY = 10;
const ACTION_TIMEOUT_MS = 15_000;

type Action = (fuzz: Fuzz) => Promise<string>;

const ACTIONS: readonly (readonly [string, Action, number])[] = [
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

export interface FuzzPlan {
  readonly maxHeapGrowthMb?: number;
  readonly minutes?: number;
  readonly seed: number;
  readonly steps: number;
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
    await fuzz.page.goto(
      appUrl(fuzz.page, `/chat?conversation=${conversation}`)
    );
    for (const sent of live.filter(
      (item) => item.conversation === conversation
    )) {
      await expect(
        stream(fuzz.page).getByRole("article").filter({ hasText: sent.token }),
        `${sent.token} delivered exactly once`
      ).toHaveCount(1);
    }
    await checkInvariants(fuzz);
  }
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
  page.setDefaultTimeout(ACTION_TIMEOUT_MS);
  await recordShifts(page);
  await page.goto(appUrl(page, "/chat"));
  await expect(chatSidebar(page)).toBeVisible();
  await openConversation(fuzz);
  const deadline =
    plan.minutes === undefined ? null : Date.now() + plan.minutes * 60_000;
  const heap: number[] = [];
  try {
    for (
      let step = 0;
      deadline === null ? step < plan.steps : Date.now() < deadline;
      step += 1
    ) {
      const [name, action] = fuzz.rng.weighted(
        ACTIONS.map(
          ([label, run, weight]) => [[label, run] as const, weight] as const
        )
      );
      const detail = await action(fuzz);
      fuzz.log.push(`${step} ${name} ${detail}`);
      await checkInvariants(fuzz);
      if (
        plan.maxHeapGrowthMb !== undefined &&
        step % HEAP_SAMPLE_EVERY === 0
      ) {
        heap.push(await heapMb(page));
      }
    }
    await verifyDelivered(fuzz);
    if (plan.maxHeapGrowthMb !== undefined && heap.length > 2) {
      const settled = Math.min(...heap.slice(1, 3));
      const last = Math.min(...heap.slice(-2));
      fuzz.log.push(`heap ${heap.map((value) => value.toFixed(1)).join(" ")}`);
      expect(last - settled, "heap growth over the session in MB").toBeLessThan(
        plan.maxHeapGrowthMb
      );
    }
  } catch (error) {
    mkdirSync(FAILURES, { recursive: true });
    const path = `${FAILURES}/seed-${plan.seed}.json`;
    writeFileSync(
      path,
      JSON.stringify(
        { error: String(error), log: fuzz.log, seed: plan.seed },
        null,
        2
      )
    );
    await info.attach(`fuzz seed ${plan.seed}`, {
      path,
      contentType: "application/json",
    });
    await page
      .screenshot({ path: `${FAILURES}/seed-${plan.seed}.png` })
      .catch(() => undefined);
    throw error;
  }
  await info.attach(`fuzz log ${plan.seed}`, {
    body: fuzz.log.join("\n"),
    contentType: "text/plain",
  });
  return fuzz.log;
};
