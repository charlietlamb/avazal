import { expect, test } from "@playwright/test";
import { CHAT_STATE } from "../chat";
import {
  disconnectSlack,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
} from "../slack";
import { seedDocumentPicker } from "../todo-sheet/document-picker-fixture";
import { installLatencyProbe, timeTo } from "../todo-sheet/latency";

const MENU_ITEM = '[role="menu"] [role="menuitem"]';
const DIALOG = '[data-design="todo-new-item-dialog"]';
const DOCUMENT_URL = /\/w\/files\?document=/;
const DOCUMENT_NAME = "Local doc 0";
let fixture: Awaited<ReturnType<typeof seedDocumentPicker>>;
const listUrl = () =>
  `/w/chat?workspace=${fixture.workspaceId}&conversation=${fixture.generalId}&panel=list:${fixture.listId}`;

test.use({
  storageState: CHAT_STATE,
  viewport: { width: 1440, height: 900 },
  video: { mode: "on", size: { width: 1440, height: 900 } },
});
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }) => {
  test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  test.setTimeout(SYNC_TIMEOUT_MS * 5);
  fixture = await seedDocumentPicker(browser);
});
test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await slackControl("/latency", { apiMs: 0, fileMs: 0 });
    await disconnectSlack(browser);
  }
});
test.beforeEach(async ({ page }) => {
  await installLatencyProbe(page);
});

for (const fileMs of [250, 1500]) {
  test(`picker latency with 250ms Slack and ${fileMs}ms files`, async ({
    page,
  }) => {
    test.setTimeout(SYNC_TIMEOUT_MS * 2);
    await slackControl("/latency", { apiMs: 250, fileMs });
    await page.waitForTimeout(1100);
    const started = performance.now();
    const response = await page.request.get("/v1/documents");
    expect(response.ok()).toBe(true);
    const { nodes }: { nodes: { name: string }[] } = await response.json();
    const listMs = performance.now() - started;
    expect(nodes.filter(({ name }) => name.startsWith("Canvas "))).toHaveLength(
      40
    );
    expect(listMs).toBeLessThan(1000);
    let requests = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname === "/v1/documents") {
        requests += 1;
      }
    });
    const loaded = page.waitForResponse(
      (reply) => new URL(reply.url()).pathname === "/v1/documents"
    );
    await page.goto(listUrl());
    await expect(
      page.getByRole("button", { name: "New item" }).first()
    ).toBeVisible();
    await page.getByRole("button", { name: "New item" }).first().click();
    await loaded;
    const attach = page.getByRole("button", { name: "Attach", exact: true });
    const cold = await timeTo(
      page,
      { kind: "shown", selector: MENU_ITEM },
      () => attach.click()
    );
    expect(cold.ms).toBeLessThan(1000);
    const prefetched = requests;
    await page.keyboard.press("Escape");
    const warm = await timeTo(
      page,
      { kind: "shown", selector: MENU_ITEM },
      () => attach.click()
    );
    expect(warm.ms).toBeLessThan(64);
    await page
      .getByRole("textbox", { name: "Search documents or paste a link" })
      .fill(DOCUMENT_NAME);
    await expect(
      page.getByRole("menuitem", { name: DOCUMENT_NAME, exact: true })
    ).toBeVisible();
    expect(prefetched).toBeGreaterThan(0);
    expect(requests).toBe(prefetched);
    console.log(
      `DOCUMENT PICKER files=${fileMs}ms list=${Math.round(listMs)}ms cold=${Math.round(cold.ms)}ms warm=${Math.round(warm.ms)}ms requests=${requests}`
    );
  });
}

test("empty item prefetches the library before opening its picker", async ({
  page,
}) => {
  await page.goto(listUrl());
  const loaded = page.waitForResponse(
    (reply) => new URL(reply.url()).pathname === "/v1/documents" && reply.ok()
  );
  await page.locator(`[data-cell="${fixture.emptyItemId}:Col0"]`).click();
  await loaded;
  const pane = page.getByRole("complementary", { name: "Item details" });
  await pane
    .getByRole("button", { name: "Link document", exact: true })
    .click();
  await expect(page.locator(MENU_ITEM).first()).toBeVisible();
});

test.describe("attached document app tabs", () => {
  test("create draft and pane links keep the Todo tab and draft", async ({
    page,
  }, info) => {
    test.setTimeout(SYNC_TIMEOUT_MS * 2);
    await slackControl("/latency", { apiMs: 250, fileMs: 1500 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(listUrl());
    await page.getByRole("button", { name: "New item" }).first().click();
    await page
      .getByRole("textbox", { name: "Item title", exact: true })
      .fill("Keep this Todo draft");
    await page.getByRole("button", { name: "Attach", exact: true }).click();
    await page
      .getByRole("textbox", { name: "Search documents or paste a link" })
      .fill(DOCUMENT_NAME);
    await page
      .getByRole("menuitem", { name: DOCUMENT_NAME, exact: true })
      .click();
    const dialog = page.locator(DIALOG);
    const link = dialog.getByRole("link", { name: DOCUMENT_NAME, exact: true });
    await expect(link).toBeVisible();
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => {
        localStorage.setItem("theme", value);
        document.documentElement.classList.toggle("dark", value === "dark");
        document.documentElement.style.colorScheme = value;
      }, theme);
      await page.screenshot({
        animations: "disabled",
        path: info.outputPath(`attached-${theme}.png`),
      });
      await page.getByRole("button", { name: "Attach", exact: true }).click();
      await expect(page.locator(MENU_ITEM).first()).toBeVisible();
      await page.screenshot({
        animations: "disabled",
        path: info.outputPath(`picker-${theme}.png`),
      });
      await page.keyboard.press("Escape");
    }
    const todoTab = page
      .locator(
        `[data-tab-id] [data-tab-link][href*="panel=list%3A${fixture.listId}"]`
      )
      .first();
    await expect(todoTab).toBeVisible();
    const todoId = await todoTab.locator("..").getAttribute("data-tab-id");
    expect(todoId).not.toBeNull();
    await link.click();
    await expect(page).toHaveURL(DOCUMENT_URL);
    const documentTab = page.locator(`[data-tab-id="${fixture.documentId}"]`);
    await expect(documentTab).toHaveCount(1);
    await expect(page.locator(`[data-tab-id="${todoId}"]`)).toBeVisible();
    await expect(
      page.getByText("Picker attachment regression.", { exact: true })
    ).toBeVisible();
    await page.screenshot({
      animations: "disabled",
      path: info.outputPath("document-tab.png"),
    });
    await todoTab.click();
    await page.getByRole("button", { name: "New item" }).first().click();
    await expect(
      page.getByRole("textbox", { name: "Item title", exact: true })
    ).toHaveValue("Keep this Todo draft");
    await expect(
      page
        .locator(DIALOG)
        .getByRole("link", { name: DOCUMENT_NAME, exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: `Remove ${DOCUMENT_NAME}`, exact: true })
      .click();
    await expect(
      page
        .locator(DIALOG)
        .getByRole("link", { name: DOCUMENT_NAME, exact: true })
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.locator(`[data-cell="${fixture.itemId}:Col0"]`).click();
    const pane = page.getByRole("complementary", { name: "Item details" });
    await pane.getByRole("link", { name: DOCUMENT_NAME, exact: true }).click();
    await expect(page).toHaveURL(DOCUMENT_URL);
    await expect(documentTab).toHaveCount(1);
    await expect(page.locator(`[data-tab-id="${todoId}"]`)).toBeVisible();
    await todoTab.click();
    await todoTab.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Open in a new pane" }).click();
    const split = page.locator("[data-pane-surface]").filter({
      has: page.getByRole("button", {
        name: "Conversation tab: Todo",
        exact: true,
      }),
    });
    await expect(split).toBeVisible();
    await split.locator(`[data-cell="${fixture.itemId}:Col0"]`).click();
    await page
      .getByRole("complementary", { name: "Item details" })
      .getByRole("link", { name: DOCUMENT_NAME, exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(DOCUMENT_URL);
    await expect(documentTab).toHaveCount(1);
    await todoTab.click();
    await expect(split).toBeVisible();
    await expect(
      split.locator(`[data-cell="${fixture.itemId}:Col0"]`)
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
});
