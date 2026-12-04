import { test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import { runFuzz } from "../fuzz/run-fuzz";

const SEEDS = (process.env.FUZZ_SEEDS ?? "1,2,3").split(",").map(Number);
const STEPS = Number(process.env.FUZZ_STEPS ?? "40");
const MINUTES =
  process.env.FUZZ_MINUTES === undefined
    ? undefined
    : Number(process.env.FUZZ_MINUTES);
const STEP_BUDGET_MS = 6000;
const HEAP_GROWTH_MB = 40;

test.use({ deviceScaleFactor: 2, storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

for (const seed of SEEDS) {
  test(`chat survives fuzz seed ${seed}`, async ({ browser, page }, info) => {
    test.setTimeout(
      MINUTES === undefined
        ? STEPS * STEP_BUDGET_MS + 120_000
        : (MINUTES + 5) * 60_000
    );
    const peerContext = await browser.newContext({ storageState: CHAT_STATE });
    const peer = await peerContext.newPage();
    await peer.goto("/w/chat");
    await runFuzz(
      page,
      peer,
      {
        seed,
        steps: STEPS,
        ...(MINUTES === undefined
          ? {}
          : { minutes: MINUTES, maxHeapGrowthMb: HEAP_GROWTH_MB }),
      },
      info
    );
    await peerContext.close();
  });
}
