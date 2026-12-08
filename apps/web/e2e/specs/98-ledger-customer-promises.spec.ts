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

const CUSTOMER = /Globex says the CSV export still needs an update/;
const REVIEW = /asked you to review #1192/;
const DONE = /^Done(?: E)?$/;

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
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/inbox");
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
      if (state === "waiting") {
        await expect(page.getByText("Waiting on ENG-409")).toBeVisible();
        await expect(page.getByText(CUSTOMER)).toBeVisible();
      } else if (state === "actionable") {
        const customer = page.getByText("#1187 is live, tell Maya");
        const review = page.getByText(REVIEW);
        await expect(customer).toBeVisible();
        await expect(review).toBeVisible();
        expect((await customer.boundingBox())?.y).toBeLessThan(
          (await review.boundingBox())?.y ?? 0
        );
      } else {
        await page.goto(`/inbox?open=${asks.ask}`);
        await expect(
          page
            .locator("main")
            .getByText(
              "Hi Globex, the export fix is live and all rows are back."
            )
            .first()
        ).toBeVisible();
        await expect(
          page.locator("main").getByRole("button", { name: DONE })
        ).toBeDisabled();
      }
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: info.outputPath(`customer-promise-${state}.png`),
      });
    });
  }
});
