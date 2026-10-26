import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  conversationHref,
  message,
  openChat,
  prepareChat,
  sidebarLink,
} from "../chat";
import {
  expectNoShift,
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";

const OPENS_TAB = { opensTab: true } as const;
const PRIYA_DM = /^P Priya Raman/;
const CLOCK_TIME = /\d{1,2}:\d{2} [AP]M$/;
const VIEWS: readonly string[] = [
  "/chat",
  "/chat?tab=dms",
  "/chat?tab=mentions",
  "/chat?tab=threads",
  "/chat?view=threads",
  "/chat?view=drafts",
  "/chat?view=drafts&box=scheduled",
  "/chat?view=drafts&box=sent",
  "/chat?view=later",
  "/chat?view=later&later=archived",
  "/chat?view=later&later=completed",
  "/chat?view=files",
  "/chat?view=huddles",
  "/chat?view=search&q=Northwind",
];
const TAB_COUNTS =
  "two-digit tab counts overflow the one-digit count slot, so the tabs after them move when counts load";
const SCHEDULED_TAB =
  "the Scheduled tab is inserted once capabilities load and pushes Sent across";
const LATER_SKELETON =
  "the Later skeleton is taller than the empty state, so the note under it jumps up";
const CONVERSATION_TAB =
  "the conversation's tab in the chat tab bar renders only after sidebar rows load and pushes the bar across";
const KNOWN_SHIFTS: Readonly<Record<string, string>> = {
  "/chat": TAB_COUNTS,
  "/chat?tab=dms": TAB_COUNTS,
  "/chat?tab=mentions": TAB_COUNTS,
  "/chat?tab=threads": TAB_COUNTS,
  "/chat?view=drafts": SCHEDULED_TAB,
  "/chat?view=drafts&box=scheduled": SCHEDULED_TAB,
  "/chat?view=drafts&box=sent": SCHEDULED_TAB,
  "/chat?view=later": LATER_SKELETON,
  "/chat?view=later&later=archived": LATER_SKELETON,
  "/chat?view=later&later=completed": LATER_SKELETON,
};
const NAV_ROWS = ["Threads", "Drafts & sent", "Files", /^Later/] as const;

const expectFirstLoadStill = async (
  page: Page,
  path: string,
  ready: Locator = chatSidebar(page)
) => {
  await page.goto(path);
  await expect(ready).toBeVisible();
  await page.waitForLoadState("networkidle");
  await settle(page);
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `${path} shifted on first load:\n${shiftReport(shifts)}`
  ).toBe(0);
};

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

test.beforeEach(async ({ page }) => {
  await recordShifts(page);
});

for (const path of VIEWS) {
  test(`first load of ${path} does not shift`, async ({ page }) => {
    const known = KNOWN_SHIFTS[path];
    test.fixme(known !== undefined, known);
    await expectFirstLoadStill(page, path);
  });
}

test("sending in a DM moves nothing and shows its time unclipped", async ({
  page,
}) => {
  await openChat(page);
  await chatSidebar(page).getByRole("link", { name: PRIYA_DM }).click();
  const box = composer(page, "Message Priya Raman");
  const text = `Sidebar time ${Date.now()}`;
  await box.click();
  await page.keyboard.insertText(text);
  await settle(page);
  await takeShifts(page);
  await box.press("Enter");
  await expect(message(page, text)).toBeVisible();
  await expect(
    chatSidebar(page).getByRole("link", { name: PRIYA_DM })
  ).toHaveAccessibleName(CLOCK_TIME);
  await settle(page);
  const shifts = await takeShifts(page);
  expect(
    layoutScore(shifts),
    `sending a DM shifted layout:\n${shiftReport(shifts)}`
  ).toBe(0);
  const clipped = await chatSidebar(page)
    .locator("a .tabular-nums")
    .evaluateAll((labels) =>
      labels
        .filter((label) => label.scrollWidth > label.clientWidth)
        .map((label) => label.textContent)
    );
  expect(clipped, "sidebar labels cut off").toEqual([]);
});

test("first load of a channel does not shift", async ({ page }) => {
  test.fixme(true, CONVERSATION_TAB);
  await openChat(page);
  await expectFirstLoadStill(page, await conversationHref(page, "design"));
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
});

test("first load of an open thread does not shift", async ({ page }) => {
  test.fixme(true, CONVERSATION_TAB);
  await openChat(page);
  const href = await conversationHref(page, "design");
  await page.goto(href);
  const thread = await message(page, "Northwind signed page is live")
    .getByRole("link", { name: "3 replies" })
    .getAttribute("href");
  await expectFirstLoadStill(page, thread ?? "");
  await expect(
    page
      .getByRole("complementary")
      .getByText("Looks good. I'll wire the metrics into the dashboard today.")
  ).toBeVisible();
});

test("first load of channel details does not shift", async ({ page }) => {
  test.fixme(true, CONVERSATION_TAB);
  await openChat(page);
  const href = await conversationHref(page, "design");
  const details = page.getByRole("dialog", { name: "design" });
  await expectFirstLoadStill(page, `${href}&details=about`, details);
  await expect(details).toContainText(
    "Product, design reviews and the Northwind pilot"
  );
});

test("opening each chat view from the sidebar does not shift", async ({
  page,
}) => {
  await openChat(page);
  await expect(page.getByRole("main")).toContainText(
    "Harbor wants the export by Friday. Is that realistic?"
  );
  for (const name of NAV_ROWS) {
    await expectNoShift(
      page,
      `opening ${name}`,
      () => chatSidebar(page).getByRole("link", { name }).click(),
      OPENS_TAB
    );
  }
  await expectNoShift(
    page,
    "opening #design",
    () => sidebarLink(page, "design").click(),
    OPENS_TAB
  );
  await expect(message(page, "Northwind signed page is live")).toBeVisible();
  await expectNoShift(page, "opening the thread", () =>
    message(page, "Northwind signed page is live")
      .getByRole("link", { name: "3 replies" })
      .click()
  );
  await expect(
    page
      .getByRole("complementary")
      .getByText("Copy on the hero needs one more pass, I'll send it over.")
  ).toBeVisible();
});
