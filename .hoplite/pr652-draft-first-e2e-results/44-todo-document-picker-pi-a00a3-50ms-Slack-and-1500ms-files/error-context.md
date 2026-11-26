# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 44-todo-document-picker.spec.ts >> picker latency with 250ms Slack and 1500ms files
- Location: apps/web/e2e/specs/44-todo-document-picker.spec.ts:42:3

# Error details

```
Error: expect(received).toBeGreaterThan(expected)

Expected: > 0
Received:   0
```

# Page snapshot

```yaml
- generic [active]:
  - generic [ref=e1]:
    - heading "Command menu" [level=2] [ref=e2]
    - paragraph [ref=e3]: Run a command or jump to a place
  - region "Notifications alt+T"
```

# Test source

```ts
  1   | import { expect, test } from "@playwright/test";
  2   | import { CHAT_STATE } from "../chat";
  3   | import {
  4   |   disconnectSlack,
  5   |   SLACK_CONTROL,
  6   |   SYNC_TIMEOUT_MS,
  7   |   slackControl,
  8   | } from "../slack";
  9   | import { seedDocumentPicker } from "../todo-sheet/document-picker-fixture";
  10  | import { installLatencyProbe, timeTo } from "../todo-sheet/latency";
  11  | 
  12  | const MENU_ITEM = '[role="menu"] [role="menuitem"]';
  13  | const DIALOG = '[data-design="todo-new-item-dialog"]';
  14  | const DOCUMENT_URL = /\/files\?document=/;
  15  | const DOCUMENT_NAME = "Local doc 0";
  16  | let fixture: Awaited<ReturnType<typeof seedDocumentPicker>>;
  17  | const listUrl = () =>
  18  |   `/chat?workspace=${fixture.workspaceId}&conversation=${fixture.generalId}&panel=list:${fixture.listId}`;
  19  | 
  20  | test.use({
  21  |   storageState: CHAT_STATE,
  22  |   viewport: { width: 1440, height: 900 },
  23  |   video: { mode: "on", size: { width: 1440, height: 900 } },
  24  | });
  25  | test.describe.configure({ mode: "serial" });
  26  | test.beforeAll(async ({ browser }) => {
  27  |   test.skip(SLACK_CONTROL === undefined, "needs the Slack fake");
  28  |   test.setTimeout(SYNC_TIMEOUT_MS * 5);
  29  |   fixture = await seedDocumentPicker(browser);
  30  | });
  31  | test.afterAll(async ({ browser }) => {
  32  |   if (SLACK_CONTROL !== undefined) {
  33  |     await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  34  |     await disconnectSlack(browser);
  35  |   }
  36  | });
  37  | test.beforeEach(async ({ page }) => {
  38  |   await installLatencyProbe(page);
  39  | });
  40  | 
  41  | for (const fileMs of [250, 1500]) {
  42  |   test(`picker latency with 250ms Slack and ${fileMs}ms files`, async ({
  43  |     page,
  44  |   }) => {
  45  |     test.setTimeout(SYNC_TIMEOUT_MS * 2);
  46  |     await slackControl("/latency", { apiMs: 250, fileMs });
  47  |     await page.waitForTimeout(1100);
  48  |     const started = performance.now();
  49  |     const response = await page.request.get("/v1/documents");
  50  |     expect(response.ok()).toBe(true);
  51  |     const { nodes }: { nodes: { name: string }[] } = await response.json();
  52  |     const listMs = performance.now() - started;
  53  |     expect(nodes.filter(({ name }) => name.startsWith("Canvas "))).toHaveLength(
  54  |       40
  55  |     );
  56  |     expect(listMs).toBeLessThan(1000);
  57  |     await page.goto(listUrl());
  58  |     await expect(
  59  |       page.getByRole("button", { name: "New item" }).first()
  60  |     ).toBeVisible();
  61  |     let requests = 0;
  62  |     page.on("request", (request) => {
  63  |       if (new URL(request.url()).pathname === "/v1/documents") {
  64  |         requests += 1;
  65  |       }
  66  |     });
  67  |     const loaded = page.waitForResponse(
  68  |       (reply) => new URL(reply.url()).pathname === "/v1/documents"
  69  |     );
  70  |     await page.getByRole("button", { name: "New item" }).first().click();
  71  |     await loaded;
  72  |     const attach = page.getByRole("button", { name: "Attach", exact: true });
  73  |     const cold = await timeTo(
  74  |       page,
  75  |       { kind: "shown", selector: MENU_ITEM },
  76  |       () => attach.click()
  77  |     );
  78  |     expect(cold.ms).toBeLessThan(1000);
  79  |     const prefetched = requests;
  80  |     await page.keyboard.press("Escape");
  81  |     const warm = await timeTo(
  82  |       page,
  83  |       { kind: "shown", selector: MENU_ITEM },
  84  |       () => attach.click()
  85  |     );
  86  |     expect(warm.ms).toBeLessThan(64);
  87  |     await page
  88  |       .getByRole("textbox", { name: "Search documents or paste a link" })
  89  |       .fill(DOCUMENT_NAME);
  90  |     await expect(
  91  |       page.getByRole("menuitem", { name: DOCUMENT_NAME, exact: true })
  92  |     ).toBeVisible();
> 93  |     expect(prefetched).toBeGreaterThan(0);
      |                        ^ Error: expect(received).toBeGreaterThan(expected)
  94  |     expect(requests).toBe(prefetched);
  95  |     console.log(
  96  |       `DOCUMENT PICKER files=${fileMs}ms list=${Math.round(listMs)}ms cold=${Math.round(cold.ms)}ms warm=${Math.round(warm.ms)}ms requests=${requests}`
  97  |     );
  98  |   });
  99  | }
  100 | 
  101 | test("empty item prefetches the library before opening its picker", async ({
  102 |   page,
  103 | }) => {
  104 |   await page.goto(listUrl());
  105 |   const loaded = page.waitForResponse(
  106 |     (reply) => new URL(reply.url()).pathname === "/v1/documents" && reply.ok()
  107 |   );
  108 |   await page.locator(`[data-cell="${fixture.emptyItemId}:Col0"]`).click();
  109 |   await loaded;
  110 |   const pane = page.getByRole("complementary", { name: "Item details" });
  111 |   await pane
  112 |     .getByRole("button", { name: "Link document", exact: true })
  113 |     .click();
  114 |   await expect(page.locator(MENU_ITEM).first()).toBeVisible();
  115 | });
  116 | 
  117 | test.describe("attached document app tabs", () => {
  118 |   test("create draft and pane links keep the Todo tab and draft", async ({
  119 |     page,
  120 |   }, info) => {
  121 |     test.setTimeout(SYNC_TIMEOUT_MS * 2);
  122 |     await slackControl("/latency", { apiMs: 250, fileMs: 1500 });
  123 |     const errors: string[] = [];
  124 |     page.on("pageerror", (error) => errors.push(error.message));
  125 |     await page.goto(listUrl());
  126 |     await page.getByRole("button", { name: "New item" }).first().click();
  127 |     await page
  128 |       .getByRole("textbox", { name: "Item title", exact: true })
  129 |       .fill("Keep this Todo draft");
  130 |     await page.getByRole("button", { name: "Attach", exact: true }).click();
  131 |     await page
  132 |       .getByRole("textbox", { name: "Search documents or paste a link" })
  133 |       .fill(DOCUMENT_NAME);
  134 |     await page
  135 |       .getByRole("menuitem", { name: DOCUMENT_NAME, exact: true })
  136 |       .click();
  137 |     const dialog = page.locator(DIALOG);
  138 |     const link = dialog.getByRole("link", { name: DOCUMENT_NAME, exact: true });
  139 |     await expect(link).toBeVisible();
  140 |     for (const theme of ["light", "dark"]) {
  141 |       await page.evaluate((value) => {
  142 |         localStorage.setItem("theme", value);
  143 |         document.documentElement.classList.toggle("dark", value === "dark");
  144 |         document.documentElement.style.colorScheme = value;
  145 |       }, theme);
  146 |       await page.screenshot({
  147 |         animations: "disabled",
  148 |         path: info.outputPath(`attached-${theme}.png`),
  149 |       });
  150 |       await page.getByRole("button", { name: "Attach", exact: true }).click();
  151 |       await expect(page.locator(MENU_ITEM).first()).toBeVisible();
  152 |       await page.screenshot({
  153 |         animations: "disabled",
  154 |         path: info.outputPath(`picker-${theme}.png`),
  155 |       });
  156 |       await page.keyboard.press("Escape");
  157 |     }
  158 |     const todoTab = page
  159 |       .locator(
  160 |         `[data-tab-id] [data-tab-link][href*="panel=list%3A${fixture.listId}"]`
  161 |       )
  162 |       .first();
  163 |     await expect(todoTab).toBeVisible();
  164 |     const todoId = await todoTab.locator("..").getAttribute("data-tab-id");
  165 |     expect(todoId).not.toBeNull();
  166 |     await link.click();
  167 |     await expect(page).toHaveURL(DOCUMENT_URL);
  168 |     const documentTab = page.locator(`[data-tab-id="${fixture.documentId}"]`);
  169 |     await expect(documentTab).toHaveCount(1);
  170 |     await expect(page.locator(`[data-tab-id="${todoId}"]`)).toBeVisible();
  171 |     await expect(
  172 |       page.getByText("Picker attachment regression.", { exact: true })
  173 |     ).toBeVisible();
  174 |     await page.screenshot({
  175 |       animations: "disabled",
  176 |       path: info.outputPath("document-tab.png"),
  177 |     });
  178 |     await todoTab.click();
  179 |     await page.getByRole("button", { name: "New item" }).first().click();
  180 |     await expect(
  181 |       page.getByRole("textbox", { name: "Item title", exact: true })
  182 |     ).toHaveValue("Keep this Todo draft");
  183 |     await expect(
  184 |       page
  185 |         .locator(DIALOG)
  186 |         .getByRole("link", { name: DOCUMENT_NAME, exact: true })
  187 |     ).toBeVisible();
  188 |     await page
  189 |       .getByRole("button", { name: `Remove ${DOCUMENT_NAME}`, exact: true })
  190 |       .click();
  191 |     await expect(
  192 |       page
  193 |         .locator(DIALOG)
```