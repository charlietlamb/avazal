import { expect, type Locator, type Page, test } from "@playwright/test";
import { openTab, outboxRows, setMailboxStatus, toasts } from "../support";

const TOMORROW = /Tomorrow morning/;
const SCHEDULED_LINK = /^Scheduled/;

const SANDBOX_MAILBOX = "charlie@avazal.test";
const DAY_MS = 86_400_000;
const ESCAPED = /[.*+?^${}()|[\]\\]/g;

const escapeRegex = (text: string) => text.replace(ESCAPED, "\\$&");

const expectOneToast = async (
  page: Page,
  title: string,
  description: string,
  tag: string
) => {
  await expect(toasts(page)).toHaveCount(1);
  const toast = toasts(page).first();
  await expect(toast.locator("[data-title]")).toHaveText(title);
  await expect(toast.locator("[data-description]")).toHaveText(
    new RegExp(`^${escapeRegex(description)}(\\s*${tag}( · \\S+)?)?$`)
  );
  return toast;
};

const notice = (page: Page): Locator =>
  page.locator("footer p[aria-live=polite]");

const compose = async (page: Page, subject: string) => {
  await openTab(page, "needs_reply");
  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(subject);
  await page.getByRole("textbox", { name: "Message" }).fill("Checking in.");
};

const scheduleTomorrow = async (page: Page, subject: string) => {
  await compose(page, subject);
  await page.getByRole("button", { name: "Send later" }).click();
  await page.getByRole("menuitem", { name: TOMORROW }).click();
  await expect(
    toasts(page).filter({ hasText: "Sends tomorrow" })
  ).toBeVisible();
  await expect(toasts(page)).toHaveCount(0, { timeout: 15_000 });
};

const openScheduled = async (page: Page, subject: string) => {
  await page
    .getByRole("link")
    .filter({ hasText: SCHEDULED_LINK })
    .first()
    .click();
  await page.getByText(subject).click();
  await expect(page.getByRole("button", { name: "Cancel send" })).toBeVisible();
};

test("sending from a mailbox that needs reconnecting shows one Reconnect toast and writes no row", async ({
  page,
}) => {
  const subject = `Reconnect first ${Date.now()}`;
  await setMailboxStatus(SANDBOX_MAILBOX, "ReauthRequired");
  try {
    await compose(page, subject);
    await page.getByRole("button", { name: "Send", exact: true }).click();
    const toast = await expectOneToast(
      page,
      "Gmail needs reconnecting",
      "Avazal lost access to your Gmail.",
      "ReconnectRequired"
    );
    await expect(
      toast.getByRole("button", { name: "Reconnect Gmail" })
    ).toBeVisible();
    await expect(page.getByPlaceholder("What's this about?")).toHaveValue(
      subject
    );
    expect(await outboxRows(subject)).toEqual([]);
  } finally {
    await setMailboxStatus(SANDBOX_MAILBOX, "Live");
  }
});

test("cancelling a scheduled send that already left shows one Too late toast", async ({
  page,
}) => {
  await page.route("**/v1/mail/events", (route) => route.abort());
  const subject = `Already left ${Date.now()}`;
  await scheduleTomorrow(page, subject);
  await openScheduled(page, subject);
  const [row] = await outboxRows(subject);
  const origin = new URL(page.url()).origin;
  const moved = await page.request.post(
    `/v1/mail/outbox/${row?.id}/reschedule`,
    {
      headers: { origin },
      data: { sendAt: new Date(Date.now() + 1500).toISOString() },
    }
  );
  expect(moved.status()).toBe(200);
  await expect
    .poll(async () => (await outboxRows(subject)).map(({ status }) => status), {
      timeout: 20_000,
    })
    .toEqual(["sent"]);

  await page.getByRole("button", { name: "Cancel send" }).click();
  await expectOneToast(
    page,
    "Too late to undo",
    "This email already went out.",
    "AlreadySent"
  );
  expect((await outboxRows(subject)).map(({ status }) => status)).toEqual([
    "sent",
  ]);
});

test("a send time already past on the server shows one Pick another time toast on reschedule, and a notice in compose", async ({
  page,
}) => {
  const subject = `Behind clock ${Date.now()}`;
  await scheduleTomorrow(page, subject);
  const [before] = await outboxRows(subject);
  await page.clock.install({ time: new Date(Date.now() - 3 * DAY_MS) });
  await page.reload();
  await openScheduled(page, subject);
  await page.getByRole("button", { name: "Reschedule" }).click();
  await page.getByRole("menuitem", { name: TOMORROW }).click();
  await expectOneToast(
    page,
    "Pick another time",
    "Scheduled mail can go out any time in the next year.",
    "InvalidSendTime"
  );
  expect((await outboxRows(subject)).map(({ sendAt }) => sendAt)).toEqual([
    before?.sendAt,
  ]);

  const late = `Behind clock compose ${Date.now()}`;
  await compose(page, late);
  await page.getByRole("button", { name: "Send later" }).click();
  await page.getByRole("menuitem", { name: TOMORROW }).click();
  await expect(notice(page)).toHaveText(
    "That time has passed. Pick a later one."
  );
  expect(await outboxRows(late)).toEqual([]);
});

test("a From address Gmail no longer verifies is refused inline with no toast and no row", async ({
  page,
}) => {
  await page.route("**/v1/mail/send-as**", async (route) => {
    const response = await route.fetch();
    const senders = await response.json();
    await route.fulfill({
      response,
      json: {
        ...senders,
        aliases: [
          ...senders.aliases,
          {
            email: "press@avazal.test",
            displayName: "Avazal Press",
            isDefault: false,
            isPrimary: false,
            signature: null,
          },
        ],
      },
    });
  });
  const subject = `Unverified from ${Date.now()}`;
  await compose(page, subject);
  await page.getByRole("combobox", { name: "Send from" }).click();
  await page
    .getByRole("option", { name: "Avazal Press <press@avazal.test>" })
    .click();
  await page.getByRole("button", { name: "Send", exact: true }).click();

  await expect(notice(page)).toHaveText(
    "Gmail won't send from press@avazal.test. Pick another From address."
  );
  await expect(toasts(page)).toHaveCount(0);
  expect(await outboxRows(subject)).toEqual([]);
});
