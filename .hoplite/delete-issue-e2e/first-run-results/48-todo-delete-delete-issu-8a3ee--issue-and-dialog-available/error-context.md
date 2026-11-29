# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 48-todo-delete.spec.ts >> delete issue in dark >> a rejected delete keeps the issue and dialog available
- Location: apps/web/e2e/specs/48-todo-delete.spec.ts:84:5

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('dialog', { name: 'Delete issue?', exact: true }).getByText('Slack didn\'t accept deleting this issue.')
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('dialog', { name: 'Delete issue?', exact: true }).getByText('Slack didn\'t accept deleting this issue.') with timeout 10000ms
  - waiting for getByRole('dialog', { name: 'Delete issue?', exact: true }).getByText('Slack didn\'t accept deleting this issue.')

```

```yaml
- main:
  - region "Notifications alt+T"
- region "Notifications alt+T"
- dialog "Delete issue?":
  - heading "Delete issue?" [level=2]
  - paragraph: This issue will be deleted for everyone in Slack. This can't be undone.
  - text: Quantity add ons in stripe checkout?
  - alert: Couldn't delete the issue Slack didn't accept deleting this issue
  - contentinfo:
    - button "Cancel"
    - button "Delete issue"
```

# Test source

```ts
  1   | import { expect, type Page, test } from "@playwright/test";
  2   | 
  3   | const ROW = '[data-design="todo-row"][data-row="Rec003"]';
  4   | const NEXT_TITLE =
  5   |   '[data-design="todo-title"] button[data-cell="Rec005:Title"]';
  6   | const TITLE = "Quantity add ons in stripe checkout?";
  7   | 
  8   | const open = async (page: Page, board = "01-views-open") => {
  9   |   await page.goto(`/dev/todo-sheet?board=${board}&item=F0TODOSHEET:Rec003`);
  10  |   await expect(page.locator(ROW)).toBeVisible();
  11  |   await expect(
  12  |     page.getByRole("complementary", { name: "Item details" })
  13  |   ).toBeVisible();
  14  | };
  15  | 
  16  | const pane = (page: Page) =>
  17  |   page.getByRole("complementary", {
  18  |     name: "Item details",
  19  |     includeHidden: true,
  20  |   });
  21  | const dialog = (page: Page) =>
  22  |   page.getByRole("dialog", { name: "Delete issue?", exact: true });
  23  | const confirm = (page: Page) =>
  24  |   dialog(page).getByRole("button", { name: "Delete issue", exact: true });
  25  | const requestDelete = async (page: Page) => {
  26  |   await pane(page).getByRole("button", { name: "Item actions" }).click();
  27  |   await page.getByRole("menuitem", { name: "Delete issue…" }).click();
  28  |   await expect(dialog(page)).toBeVisible();
  29  |   await expect(
  30  |     dialog(page).getByRole("button", { name: "Cancel" })
  31  |   ).toBeFocused();
  32  | };
  33  | 
  34  | test.use({ viewport: { width: 1440, height: 1000 } });
  35  | 
  36  | for (const theme of ["light", "dark"]) {
  37  |   test.describe(`delete issue in ${theme}`, () => {
  38  |     test.beforeEach(async ({ page }) => {
  39  |       await page.addInitScript((value) => {
  40  |         localStorage.setItem("theme", value);
  41  |       }, theme);
  42  |     });
  43  | 
  44  |     test("confirmation cancels with Cancel and Escape, then deletes and focuses the next row", async ({
  45  |       page,
  46  |     }, info) => {
  47  |       await open(page);
  48  |       const row = page.locator(ROW);
  49  |       await row.hover();
  50  |       await row.getByRole("button", { name: "Item actions" }).click();
  51  |       await page.getByRole("menuitem", { name: "Delete issue…" }).click();
  52  |       await expect(dialog(page)).toBeVisible();
  53  |       await expect(
  54  |         dialog(page).getByRole("button", { name: "Cancel" })
  55  |       ).toBeFocused();
  56  |       await expect(row).toContainText(TITLE);
  57  |       const path = info.outputPath(`delete-confirmation-${theme}.png`);
  58  |       await page.screenshot({ animations: "disabled", path });
  59  |       await info.attach(`delete-confirmation-${theme}`, {
  60  |         path,
  61  |         contentType: "image/png",
  62  |       });
  63  |       await dialog(page).getByRole("button", { name: "Cancel" }).click();
  64  |       await expect(dialog(page)).toHaveCount(0);
  65  |       await expect(
  66  |         row.getByRole("button", { name: "Item actions" })
  67  |       ).toBeFocused();
  68  |       await expect(row).toContainText(TITLE);
  69  |       await expect(pane(page)).toBeVisible();
  70  |       await requestDelete(page);
  71  |       await page.keyboard.press("Escape");
  72  |       await expect(dialog(page)).toHaveCount(0);
  73  |       await expect(
  74  |         pane(page).getByRole("button", { name: "Item actions" })
  75  |       ).toBeFocused();
  76  |       await expect(row).toContainText(TITLE);
  77  |       await expect(pane(page)).toBeVisible();
  78  |       await requestDelete(page);
  79  |       await confirm(page).click();
  80  |       await expect(dialog(page)).toHaveCount(0);
  81  |       await expect(row).toHaveCount(0);
  82  |       await expect(pane(page)).toHaveCount(0);
  83  |       await expect(page.locator(NEXT_TITLE)).toBeFocused();
  84  |       await expect(page.locator('[data-design="todo-row"]')).toHaveCount(7);
  85  |     });
  86  | 
  87  |     test("a rejected delete keeps the issue and dialog available", async ({
  88  |       page,
  89  |     }, info) => {
  90  |       await open(page, "32-editing-save-failed");
  91  |       await requestDelete(page);
> 92  |       await confirm(page).click();
      |         ^ Error: expect(locator).toBeVisible() failed
  93  |       await expect(dialog(page).getByRole("alert")).toContainText(
  94  |         "Slack didn't accept deleting this issue"
  95  |       );
  96  |       await expect(confirm(page)).toBeEnabled();
  97  |       await expect(page.locator(ROW)).toContainText(TITLE);
  98  |       await expect(pane(page)).toBeVisible();
  99  |       await page.screenshot({
  100 |         animations: "disabled",
  101 |         path: info.outputPath(`delete-failure-${theme}.png`),
  102 |       });
  103 |       await dialog(page).getByRole("button", { name: "Cancel" }).click();
  104 |       await expect(dialog(page)).toHaveCount(0);
  105 |       await expect(page.locator(ROW)).toContainText(TITLE);
  106 |     });
  107 | 
  108 |     test("deleting the last issue focuses New item", async ({ page }) => {
  109 |       await open(page, "delete-single");
  110 |       await requestDelete(page);
  111 |       await confirm(page).click();
  112 |       await expect(dialog(page)).toHaveCount(0);
  113 |       await expect(page.locator('[data-design="todo-row"]')).toHaveCount(0);
  114 |       await expect(pane(page)).toHaveCount(0);
  115 |       await expect(page.locator('[data-design="todo-new-item"]')).toBeFocused();
  116 |     });
  117 | 
  118 |     test("the separate chat detail pane hosts confirmation and closes after deletion", async ({
  119 |       page,
  120 |     }, info) => {
  121 |       await page.goto(
  122 |         "/dev/chat?state=design&conversation=chcv_c0design&item=F0LAUNCHLIST:Rec0CREDIT"
  123 |       );
  124 |       await expect(pane(page)).toBeVisible();
  125 |       await expect(
  126 |         pane(page).locator('[data-design="todo-pane-title"]')
  127 |       ).toContainText("Credit balance on pilot dashboard");
  128 |       await requestDelete(page);
  129 |       await page.screenshot({
  130 |         animations: "disabled",
  131 |         path: info.outputPath(`delete-chat-pane-${theme}.png`),
  132 |       });
  133 |       await dialog(page).getByRole("button", { name: "Cancel" }).click();
  134 |       await expect(dialog(page)).toHaveCount(0);
  135 |       await expect(pane(page)).toBeVisible();
  136 |       await expect(
  137 |         pane(page).getByRole("button", { name: "Item actions" })
  138 |       ).toBeFocused();
  139 |       await requestDelete(page);
  140 |       await confirm(page).click();
  141 |       await expect(dialog(page)).toHaveCount(0);
  142 |       await expect(pane(page)).toHaveCount(0);
  143 |       await expect(
  144 |         page.getByText("You don’t have access to this todo", { exact: true })
  145 |       ).toHaveCount(0);
  146 |     });
  147 | 
  148 |     test("read-only issues have no delete action in the row or detail menu", async ({
  149 |       page,
  150 |     }) => {
  151 |       await open(page, "33-editing-read-only-list");
  152 |       await pane(page).getByRole("button", { name: "Item actions" }).click();
  153 |       await expect(page.getByRole("menu")).toBeVisible();
  154 |       await expect(
  155 |         page.getByRole("menuitem", { name: "Delete issue…" })
  156 |       ).toHaveCount(0);
  157 |       await page.keyboard.press("Escape");
  158 |       await page.locator(ROW).hover();
  159 |       await page
  160 |         .locator(ROW)
  161 |         .getByRole("button", { name: "Item actions" })
  162 |         .click();
  163 |       await expect(page.getByRole("menu")).toBeVisible();
  164 |       await expect(
  165 |         page.getByRole("menuitem", { name: "Delete issue…" })
  166 |       ).toHaveCount(0);
  167 |     });
  168 |   });
  169 | }
  170 | 
```