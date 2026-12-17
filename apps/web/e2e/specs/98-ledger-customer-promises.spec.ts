import { expect, test } from "@playwright/test";
import {
  connectSlack,
  ledger,
  SEED_TIMEOUT_MS,
  seedBoard,
} from "../ledger/inbox-scenarios-seed";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger" ||
    !process.env.E2E_SLACK_CONTROL_URL,
  "needs a live Ledger stack with the Slack fake (E2E_LEDGER_LIVE=1 E2E_SLACK_PORT)"
);

test.describe("customer promises", () => {
  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage();
    await connectSlack(page);
    await page.close();
  });

  for (const state of ["waiting", "actionable", "done"] as const) {
    test(`a customer promise is ${state} in the Inbox`, async ({
      page,
    }, info) => {
      info.setTimeout(SEED_TIMEOUT_MS);
      const { asks } = await seedBoard(page, state);
      const detail = await ledger<{ item: { stage: string } }>(
        page,
        "inbox.get",
        {
          ask: asks.ask,
        }
      );
      expect(detail.status).toBe(200);
      expect(detail.body.item.stage).toBe(
        state === "actionable" ? "needsYou" : state
      );
    });
  }
});
