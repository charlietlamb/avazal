import { expect, test } from "@playwright/test";
import { gmailControl } from "../support";

test.skip(
  process.env.VITE_LEDGER_API_URL !== "/api/ledger",
  "needs a live Ledger stack (E2E_LEDGER_LIVE=1)"
);
test.skip(!process.env.E2E_GMAIL_CONTROL_URL, "needs the Gmail fake");
test.setTimeout(240_000);

const STAMP = Date.now();
const MAILBOX = `owner.${STAMP}@northwind.example`;
const BUG = `Checkout is broken since yesterday ${STAMP}`;
const DIGEST = `Weekly digest ${STAMP}`;
const SYNCED = 180_000;
const GMAIL_ROW = /Gmail · /;

const deliver = (subject: string, input: Record<string, unknown>) =>
  gmailControl("/deliver", {
    subject,
    labelIds: ["INBOX", "UNREAD"],
    internalDate: Date.now() - 60_000,
    ...input,
  });

test.afterAll(() => gmailControl("/sign-in-as", { email: null }));

test("a member connects Gmail from Sources and only the customer's mail is recorded", async ({
  page,
}) => {
  await gmailControl("/sign-in-as", { email: MAILBOX });
  await deliver(BUG, {
    from: "Dana Ruiz <dana@globex.example>",
    to: MAILBOX,
    text: "Hi, checkout fails with a spinner since yesterday. Can you look?",
  });
  await deliver(DIGEST, {
    from: "Lenny's Newsletter <lenny@substack.example>",
    to: MAILBOX,
    text: "This week: three pricing teams share what worked.",
    headers: { "List-Unsubscribe": "<https://substack.example/u>" },
  });

  await page.goto("/sources?view=grid");
  await page.getByRole("button", { name: "Gmail", exact: true }).click();
  await expect(page.getByText("Gmail connected")).toBeVisible({
    timeout: 60_000,
  });
  await page.goto("/sources?view=list");
  await expect(page.getByText(GMAIL_ROW).first()).toBeVisible();

  await expect(async () => {
    await page.goto("/events");
    await expect(page.getByText(BUG).first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: SYNCED, intervals: [5000] });
  await expect(page.getByText(DIGEST)).toHaveCount(0);
});
