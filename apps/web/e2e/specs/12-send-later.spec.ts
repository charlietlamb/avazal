import { expect, test } from "@playwright/test";
import { openTab, outboxRows, sidebarCount, toasts } from "../support";

const TOMORROW = /Tomorrow morning/;
const MONDAY = /Monday morning/;
const SCHEDULED_LINK = /^Scheduled/;

const DAY_MS = 86_400_000;
const WEDNESDAY = 3;

test.use({ timezoneId: "UTC" });

const wednesdayMorning = () => {
  const at = new Date(Date.now() + DAY_MS);
  at.setUTCHours(10, 0, 0, 0);
  while (at.getUTCDay() !== WEDNESDAY) {
    at.setUTCDate(at.getUTCDate() + 1);
  }
  return at;
};

const atEight = (from: Date, days: number) =>
  new Date(
    Date.UTC(
      from.getUTCFullYear(),
      from.getUTCMonth(),
      from.getUTCDate() + days,
      8
    )
  );

const banner = (at: Date) =>
  `Sends ${new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(at)} at 8:00 AM UTC`;

test("send later schedules a preset, the Scheduled view reschedules it, and cancel brings the draft back", async ({
  page,
}) => {
  const now = wednesdayMorning();
  const thursday = atEight(now, 1);
  const monday = atEight(now, 5);
  const subject = `Board pack ${Date.now()}`;
  await page.clock.install({ time: now });
  await openTab(page, "needs_reply");
  const scheduledBefore = await sidebarCount(page, "Scheduled");

  await page.keyboard.press("c");
  const to = page.getByLabel("To", { exact: true });
  await to.fill("sam@avazal.com");
  await to.press("Enter");
  await page.getByPlaceholder("What's this about?").fill(subject);
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("The board pack is ready.");
  await page.getByRole("button", { name: "Send later" }).click();
  await page.getByRole("menuitem", { name: TOMORROW }).click();

  await expect(
    toasts(page).filter({ hasText: "Sends tomorrow at 8:00 AM" })
  ).toBeVisible();
  await expect
    .poll(() => sidebarCount(page, "Scheduled"))
    .toBe(scheduledBefore + 1);
  expect(
    (await outboxRows(subject)).map(({ status, sendAt }) => ({
      status,
      sendAt,
    }))
  ).toEqual([{ status: "scheduled", sendAt: thursday }]);

  await page
    .getByRole("link")
    .filter({ hasText: SCHEDULED_LINK })
    .first()
    .click();
  await page.getByText(subject).click();
  await expect(page.getByText(banner(thursday))).toBeVisible();

  await page.getByRole("button", { name: "Reschedule" }).click();
  await page.getByRole("menuitem", { name: MONDAY }).click();
  await expect(page.getByText(banner(monday))).toBeVisible();
  await expect
    .poll(async () => (await outboxRows(subject)).map(({ sendAt }) => sendAt))
    .toEqual([monday]);

  await page.getByRole("button", { name: "Cancel send" }).click();
  const cancelled = toasts(page).filter({ hasText: "Send cancelled" });
  await expect(cancelled).toBeVisible();
  await expect
    .poll(() => sidebarCount(page, "Scheduled"))
    .toBe(scheduledBefore);
  await cancelled.getByRole("button", { name: "Open draft" }).click();
  await expect(page.getByPlaceholder("What's this about?")).toHaveValue(
    subject
  );
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
    "The board pack is ready."
  );
  expect((await outboxRows(subject)).map(({ status }) => status)).toEqual([
    "cancelled",
  ]);
});
