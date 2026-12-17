import { expect, type Page, test } from "@playwright/test";
import { ownerSession } from "../share";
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
const SOURCES = /\/sources(\?|$)/;

let organizationId: string | undefined;

const denyWorkspaceFeatures = (features: readonly string[]) =>
  fetch(`${process.env.E2E_AUTUMN_URL}/e2e/deny`, {
    method: "POST",
    body: JSON.stringify({
      customer_id: organizationId,
      feature_id: features,
    }),
  });

const deliver = (subject: string, input: Record<string, unknown>) =>
  gmailControl("/deliver", {
    subject,
    labelIds: ["INBOX", "UNREAD"],
    internalDate: Date.now() - 60_000,
    ...input,
  });

const connectGmail = async (page: Page) => {
  await page.goto("/sources?view=grid");
  await page.getByRole("button", { name: "Gmail", exact: true }).click();
};

test.beforeEach(async ({ page }) => {
  await page.goto("/sources");
  organizationId = (await ownerSession(page)).session.activeOrganizationId;
  await denyWorkspaceFeatures(["gmail", "calendar"]);
  await expect
    .poll(async () => (await page.request.get("/v1/features")).json(), {
      timeout: 90_000,
      intervals: [5000],
    })
    .toMatchObject({ gmail: false, calendar: false });
});

test.afterAll(async () => {
  await gmailControl("/sign-in-as", { email: null });
  await denyWorkspaceFeatures([]);
});

test("refusing Google consent returns to Sources with an error", async ({
  page,
}) => {
  await gmailControl("/sign-in-as", { email: MAILBOX });
  await gmailControl("/refuse-consent", {});
  await connectGmail(page);
  await expect(page.getByText("Couldn’t connect Gmail")).toBeVisible({
    timeout: 60_000,
  });
  await expect(page).toHaveURL(SOURCES);
  await page.screenshot({ path: test.info().outputPath("refused.png") });
});

test("a member connects Gmail from Sources without Workspace Gmail and only the customer's mail is recorded", async ({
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

  await connectGmail(page);
  await expect(page.getByText("Gmail connected")).toBeVisible({
    timeout: 60_000,
  });
  await expect(page).toHaveURL(SOURCES);
  await page.screenshot({ path: test.info().outputPath("connected.png") });
  await page.goto("/sources?view=list");
  await expect(page.getByText(MAILBOX).first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("sources-list.png") });

  await expect(async () => {
    await page.goto("/log");
    await expect(page.getByText(BUG).first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: SYNCED, intervals: [5000] });
  await expect(page.getByText(DIGEST)).toHaveCount(0);
});
