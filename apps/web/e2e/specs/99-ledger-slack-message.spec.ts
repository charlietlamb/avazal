import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { openLedger } from "../ledger/support/ledger-page";
import { mockOnly } from "../ledger/support/tier";

const SHOTS = new URL("../ledger/.parity/slack-message/", import.meta.url)
  .pathname;
const PLAIN = "evt_01log1102slackayushteam";
const REPLY = "evt_01log1105slackmayateam";
const RICH = "evt_01log1108slackpriyateam";

mockOnly();
test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
  timezoneId: "UTC",
  locale: "en-GB",
});
test.setTimeout(180_000);

const openMessage = async (page: Page, id: string) => {
  await openLedger(page, `/?open=${id}`);
  const pane = page.getByRole("complementary", { name: "Event" });
  const message = pane.getByRole("region", { name: "Message" });
  await expect(message).toBeVisible();
  return { pane, message };
};

const openAlone = async (page: Page, id: string) => {
  const { pane, message } = await openMessage(page, id);
  await expect(pane.getByText("Channel", { exact: true })).toHaveCount(0);
  await expect(pane.getByText("Reply to")).toHaveCount(0);
  await expect(pane.getByText("replies")).toHaveCount(0);
  await expect(pane.getByRole("button", { name: "Copy JSON" })).toBeVisible();
  return message;
};

test("a plain Slack message sits alone in its card", async ({ page }) => {
  const message = await openAlone(page, PLAIN);
  await expect(message).toHaveText(
    "usage events are double counting on the annual plan, anyone seen this?"
  );
});

test("a thread reply shows only the reply, not its parent", async ({
  page,
}) => {
  const message = await openAlone(page, REPLY);
  await expect(message).toHaveText(
    "yes, the reset job runs twice after a plan change"
  );
});

test("mentions, links and code render the way Slack shows them", async ({
  page,
}) => {
  const { message } = await openMessage(page, RICH);
  await expect(message.getByText("@Ayush", { exact: true })).toBeVisible();
  await expect(message.getByText("@Maya", { exact: true })).toBeVisible();
  await expect(message.getByRole("link", { name: "#1190" })).toHaveAttribute(
    "href",
    "https://github.com/avazal/avazal/pull/1190"
  );
  await expect(message.locator(".code-inline")).toHaveText("plan_changed_at");
  await expect(message).not.toContainText("U07AYUSH");
  await expect(message).not.toContainText("`");
});

for (const scheme of ["light", "dark"] as const) {
  test(`the message card in ${scheme}`, async ({ page }) => {
    mkdirSync(SHOTS, { recursive: true });
    await page.emulateMedia({ colorScheme: scheme });
    for (const [name, id] of [
      ["plain", PLAIN],
      ["rich", RICH],
      ["reply", REPLY],
    ] as const) {
      await openMessage(page, id);
      await page.screenshot({ path: `${SHOTS}${name}-${scheme}.png` });
    }
  });
}
