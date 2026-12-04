import { expect, type Page, test } from "@playwright/test";
import { pickDay } from "../todo-sheet/pick-day";

const SHEET = "/dev/todo-sheet";
const ROW = '[data-design="todo-row"]';
const OPEN_TITLES = [
  "UI: Volume tiers for usage-based pricing",
  "When agent is creating an invoice",
  "Quantity add ons in stripe checkout?",
  "Contracts",
  "look into why customer",
  "Sorry another one with agent",
  "autumnpricing.slack.com",
  "this looks a bit weird to me",
];
const OPEN_8 = /Open\s*8/;
const OPEN_7 = /Open\s*7/;
const ARCHIVED = /^Archived/;
const ARCHIVED_1 = /Archived\s*1/;
const COMPLETED_2 = /Completed\s*2/;
const COMPLETED_3 = /Completed\s*3/;
const ALL_ITEMS = /All items\s*10/;
const ASSIGNED_8 = /Assigned to me\s*8/;
const LOOK_INTO = /look into why customer/;
const AVAZAL_LINK =
  /\/w\/chat\?conversation=.+&panel=list%3AF0TODOSHEET&item=F0TODOSHEET%3ARec006$/;
const SLACK_LINK =
  "https://app.slack.com/lists/T0AUTUMN/F0TODOSHEET?record_id=Rec006";

const open = async (page: Page, board = "01-views-open", item?: number) => {
  await page.goto(
    `${SHEET}?board=${board}${item === undefined ? "" : `&item=F0TODOSHEET:Rec${String(item).padStart(3, "0")}`}`
  );
  await expect(page.locator(`${ROW} button[data-cell]`).first()).toBeVisible({
    timeout: 60_000,
  });
};

const row = (page: Page, title: string) =>
  page.locator(ROW).filter({ hasText: title });

const cell = (page: Page, title: string, lane: string) =>
  row(page, title).locator(`[data-design="todo-${lane}"]`).first();

const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name });

const titles = (page: Page) =>
  page.locator(`${ROW} [data-design="todo-title"] button[data-cell]`);

test.use({ permissions: ["clipboard-read", "clipboard-write"] });

test.describe("todo sheet v2", () => {
  test("the merge switch saves before GitHub or a branch is linked", async ({
    page,
  }) => {
    await page.route("**/v1/work/items/*?conversationId=**", (route) =>
      route.fulfill({
        json: {
          source: {
            ref: {
              _tag: "SlackList",
              conversationId: "chcv_c0team",
              fileId: "F0TODOSHEET",
            },
            fields: [],
            members: [],
            capabilities: { create: true, comments: "native" },
          },
          task: {
            id: "Rec003",
            values: {},
            createdAt: null,
            createdBy: null,
            updatedAt: null,
            comments: 0,
            position: null,
            viewPositions: {},
          },
          completion: {
            version: 0,
            operation: null,
            automaticEnabled: false,
            writable: true,
            completed: false,
          },
          development: null,
          documents: [],
          automation: { enabled: false, revision: 0 },
        },
      })
    );
    await open(page, "merge-rule", 3);
    const pane = page.getByRole("complementary", { name: "Item details" });
    const rule = pane.getByRole("switch", { name: "Auto-complete on merge" });
    await expect(rule).not.toBeChecked();
    await expect(rule).toBeEnabled();
    await rule.focus();
    await page.keyboard.press("Space");
    await expect(rule).toHaveAttribute("aria-busy", "false");
    await expect(rule).toBeChecked();
    await expect(pane.getByText("Waiting for a linked branch.")).toBeVisible();
    await expect(page.locator(`${ROW}[data-done]`)).toHaveCount(0);
    await page.keyboard.press("Space");
    await expect(rule).toHaveAttribute("aria-busy", "false");
    await expect(rule).not.toBeChecked();
  });

  test("rows follow Slack position while the API returns them reversed", async ({
    page,
  }) => {
    await open(page);
    const shown = await titles(page).allInnerTexts();
    expect(shown).toHaveLength(OPEN_TITLES.length);
    for (const [index, title] of OPEN_TITLES.entries()) {
      expect(shown[index]).toContain(title);
    }
  });

  test("views switch between Open, Completed and All items", async ({
    page,
  }) => {
    await open(page);
    await expect(tab(page, OPEN_8)).toHaveAttribute("aria-selected", "true");
    await tab(page, COMPLETED_2).click();
    await expect(titles(page)).toHaveText([
      "Billing retry email copy",
      "Trial end date off by one day",
    ]);
    await tab(page, ALL_ITEMS).click();
    await expect(page.locator(ROW)).toHaveCount(10);
    await expect(page.locator(`${ROW}[data-done]`)).toHaveCount(2);
  });

  test("a custom Slack view applies its viewer and date filters", async ({
    page,
  }) => {
    await open(page, "04-views-custom-slack-view");
    await expect(titles(page)).toHaveText([
      "UI: Volume tiers for usage-based pricing",
      "Contracts",
      LOOK_INTO,
    ]);
    await tab(page, ASSIGNED_8).click();
    await expect(page.locator(ROW)).toHaveCount(8);
  });

  test("a text cell saves on Enter, cancels on Escape and saves on blur", async ({
    page,
  }) => {
    await open(page);
    const context = () => cell(page, "Contracts", "cell");
    await context().click();
    await page.keyboard.type("Signed by Friday");
    await page.keyboard.press("Enter");
    await expect(context()).toHaveText("Signed by Friday");
    await context().click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Not this");
    await page.keyboard.press("Escape");
    await expect(context()).toHaveText("Signed by Friday");
    await context().click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Saved on blur");
    await page.mouse.click(600, 560);
    await expect(context()).toHaveText("Saved on blur");
  });

  test("Tab saves the title and moves to the next cell", async ({ page }) => {
    await open(page);
    await row(page, "Contracts").hover();
    await row(page, "Contracts")
      .getByRole("button", { name: "Rename" })
      .click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Contracts review");
    await page.keyboard.press("Tab");
    await expect(row(page, "Contracts review")).toBeVisible();
    await expect(cell(page, "Contracts review", "assignee")).toBeFocused();
  });

  test("a title cleared and saved reads Untitled", async ({ page }) => {
    await open(page);
    await row(page, "Contracts").hover();
    await row(page, "Contracts")
      .getByRole("button", { name: "Rename" })
      .click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Enter");
    await expect(row(page, "Untitled")).toBeVisible();
  });

  test("a failed save puts the value back and offers Retry", async ({
    page,
  }) => {
    await open(page, "32-editing-save-failed");
    await cell(page, "Contracts", "due").click();
    await pickDay(page);
    await expect(page.getByText("Couldn't save Due date")).toBeVisible();
    await expect(cell(page, "Contracts", "due")).toHaveText("Today");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
  });

  test("a non-Slack URL keeps the message picker open without attaching", async ({
    page,
  }) => {
    await open(page);
    const message = () => cell(page, "UI: Volume tiers", "message");
    await message().click();
    const input = page.getByRole("combobox", {
      name: "Search messages or paste a Slack link",
    });
    await input.fill("https://notion.so/acme");
    await input.press("Enter");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("https://notion.so/acme");
    await expect(
      page.getByText(
        "Type at least two characters or paste a Slack message link."
      )
    ).toBeVisible();
    const attach = page.getByRole("button", { name: "Attach Slack message" });
    await expect(attach).toHaveCount(0);
    await input.fill(
      "https://autumn.slack.com/archives/C0TEAM/p1793700000000060"
    );
    await expect(attach).toBeVisible();
    await input.press("Escape");
    await expect(input).toHaveCount(0);
    await expect(message()).toHaveText("Add link");
  });

  test("completing holds the row in Open, Undo brings it back", async ({
    page,
  }) => {
    await open(page);
    await row(page, "Contracts")
      .getByRole("button", { name: "Mark done" })
      .click();
    await expect(page.getByText("Moved to Completed")).toBeVisible();
    await expect(tab(page, OPEN_7)).toBeVisible();
    await expect(tab(page, COMPLETED_3)).toBeVisible();
    await expect(row(page, "Contracts")).toHaveAttribute("data-done", "");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(tab(page, OPEN_8)).toBeVisible();
    await expect(row(page, "Contracts")).not.toHaveAttribute("data-done", "");
  });

  test("the row menu copies both links", async ({ page }) => {
    await open(page);
    const target = row(page, "look into why customer");
    await target.hover();
    await target.getByRole("button", { name: "Item actions" }).click();
    await page.getByRole("menuitem", { name: "Copy Avazal link" }).click();
    await expect(page.getByText("Avazal link copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      AVAZAL_LINK
    );
    await target.hover();
    await target.getByRole("button", { name: "Item actions" }).click();
    await page.getByRole("menuitem", { name: "Copy Slack link" }).click();
    await expect(page.getByText("Slack link copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      SLACK_LINK
    );
  });

  test("keyboard: A archives and focus moves on, Z undoes, the Archived tab restores", async ({
    page,
  }) => {
    await open(page, "merge-rule");
    await titles(page).first().focus();
    await page.keyboard.press("a");
    await expect(page.getByText("Archived", { exact: true })).toBeVisible();
    await expect(row(page, OPEN_TITLES[0])).toHaveCount(0);
    await expect(titles(page).first()).toBeFocused();
    await expect(titles(page).first()).toContainText(OPEN_TITLES[1]);
    await expect(tab(page, OPEN_7)).toBeVisible();
    await page.keyboard.press("z");
    await expect(row(page, OPEN_TITLES[0])).toBeVisible();
    await expect(tab(page, ARCHIVED)).toHaveCount(0);
    await titles(page).nth(1).focus();
    await page.keyboard.press("a");
    await tab(page, ARCHIVED_1).click();
    await expect(titles(page)).toHaveCount(1);
    const archived = row(page, OPEN_TITLES[1]);
    await archived.hover();
    await archived.getByRole("button", { name: "Item actions" }).click();
    await page.getByRole("menuitem", { name: "Restore" }).click();
    await expect(page.getByText("Restored", { exact: true })).toBeVisible();
    await expect(tab(page, ARCHIVED)).toHaveCount(0);
    await expect(tab(page, OPEN_8)).toBeVisible();
  });

  test("keyboard: arrows enter the list from anywhere and the open pane follows them", async ({
    page,
  }) => {
    await open(page);
    await page.locator("body").click({ position: { x: 1, y: 1 } });
    await page.keyboard.press("ArrowDown");
    await expect(titles(page).first()).toBeFocused();
    await page.keyboard.press("Enter");
    const pane = page.getByRole("complementary", { name: "Item details" });
    await expect(pane).toContainText("1 of 8");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(pane).toContainText("3 of 8");
    await expect(titles(page).nth(2)).toBeFocused();
    await pane.getByRole("button", { name: "Previous item" }).focus();
    await page.keyboard.press("ArrowUp");
    await expect(pane).toContainText("2 of 8");
    await page.keyboard.press("ArrowDown");
    await expect(pane).toContainText("3 of 8");
  });

  test("keyboard: arrows move, Enter opens, E completes, R renames, ⌘C copies", async ({
    page,
  }) => {
    await open(page);
    await titles(page).first().focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(titles(page).nth(2)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(cell(page, "Quantity add ons", "assignee")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(titles(page).nth(4)).toBeFocused();
    await page.keyboard.press("ControlOrMeta+c");
    await expect(page.getByText("Avazal link copied")).toBeVisible();
    await page.keyboard.press("e");
    await expect(page.getByText("Moved to Completed")).toBeVisible();
    await page.keyboard.press("z");
    await expect(row(page, "look into why customer")).not.toHaveAttribute(
      "data-done",
      ""
    );
    await titles(page).nth(3).focus();
    await page.keyboard.press("r");
    await expect(
      page.getByRole("textbox", { name: "Rename item" })
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await titles(page).nth(3).focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("complementary", { name: "Item details" })
    ).toContainText("4 of 8");
  });

  test("the pane menu renames in the pane", async ({ page }) => {
    await open(page, "48-pane-pane-menu", 3);
    const pane = page.getByRole("complementary", { name: "Item details" });
    await pane.getByRole("button", { name: "Item actions" }).click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("Quantity add ons in checkout");
    await page.keyboard.press("Enter");
    await expect(pane).toContainText("Quantity add ons in checkout");
    await expect(row(page, "Quantity add ons in checkout")).toBeVisible();
  });

  test("pane text edits in place: same spot, wraps, keeps its lines", async ({
    page,
  }) => {
    await open(page, "05-views-item-open", 3);
    const pane = page.getByRole("complementary", { name: "Item details" });
    const context = pane
      .locator('[data-design="todo-pane-field"]')
      .filter({ hasText: "Context" })
      .locator("dd");
    const reading = context.locator("button");
    await reading.click();
    const box = pane.getByRole("textbox", { name: "Context" });
    await expect(box).toBeFocused();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(
      "Plan turns on once the invoice is paid or checkout completes"
    );
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("on_finalize");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("immediately");
    const editing = await box.boundingBox();
    const fill = await box.evaluate(
      (element) =>
        getComputedStyle(element.parentElement ?? element).backgroundColor
    );
    expect(fill).toBe("rgba(0, 0, 0, 0)");
    expect(editing?.height ?? 0).toBeGreaterThan(60);
    await page.keyboard.press("Enter");
    await expect(box).toHaveCount(0);
    await expect
      .poll(() => reading.evaluate((element: HTMLElement) => element.innerText))
      .toBe(
        "Plan turns on once the invoice is paid or checkout completes\non_finalize\nimmediately"
      );
    const read = await reading.locator("p").first().boundingBox();
    expect(Math.abs((read?.x ?? 0) - (editing?.x ?? 0))).toBeLessThanOrEqual(1);
    expect(Math.abs((read?.y ?? 0) - (editing?.y ?? 0))).toBeLessThanOrEqual(1);
    expect(
      Math.abs((read?.height ?? 0) - (editing?.height ?? 0))
    ).toBeLessThanOrEqual(1);
  });

  test("the pane shows the linked message as a card", async ({ page }) => {
    await page.route("**/v1/chat/search/message?**", (route) =>
      route.fulfill({
        json: {
          provider: "searched",
          message: {
            conversationId: "C0TEAM",
            channelName: "team",
            messageId: "1793700000.000060",
            authorId: "U0TANVIR5",
            sentAt: "2026-11-03T09:30:00.000Z",
            threadRootId: null,
            url: "https://autumn.slack.com/archives/C0TEAM/p1793700000000060",
            content: {
              blocks: [
                {
                  _tag: "Section",
                  inlines: [
                    {
                      _tag: "Text",
                      text: "Their next reset date looks a month out",
                    },
                  ],
                },
              ],
            },
          },
        },
      })
    );
    await open(page, "05-views-item-open", 6);
    const pane = page.getByRole("complementary", { name: "Item details" });
    const card = pane.locator('[data-design="todo-message-card"]');
    await expect(card).toContainText("Tanvir");
    await expect(card).toContainText("team");
    await expect(card).toContainText("Their next reset date looks a month out");
    await expect(
      card.getByRole("button", { name: "Go to message" })
    ).toBeVisible();
  });
});
