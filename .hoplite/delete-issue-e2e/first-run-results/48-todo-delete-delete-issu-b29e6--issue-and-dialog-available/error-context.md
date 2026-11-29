# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 48-todo-delete.spec.ts >> delete issue in light >> a rejected delete keeps the issue and dialog available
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
  17  |   page.getByRole("complementary", { name: "Item details" });
  18  | const dialog = (page: Page) =>
  19  |   page.getByRole("dialog", { name: "Delete issue?", exact: true });
  20  | const confirm = (page: Page) =>
  21  |   dialog(page).getByRole("button", { name: "Delete issue", exact: true });
  22  | const requestDelete = async (page: Page) => {
  23  |   await pane(page).getByRole("button", { name: "Item actions" }).click();
  24  |   await page.getByRole("menuitem", { name: "Delete issue…" }).click();
  25  |   await expect(dialog(page)).toBeVisible();
  26  |   await expect(
  27  |     dialog(page).getByRole("button", { name: "Cancel" })
  28  |   ).toBeFocused();
  29  | };
  30  | 
  31  | test.use({ viewport: { width: 1440, height: 1000 } });
  32  | 
  33  | for (const theme of ["light", "dark"]) {
  34  |   test.describe(`delete issue in ${theme}`, () => {
  35  |     test.beforeEach(async ({ page }) => {
  36  |       await page.addInitScript((value) => {
  37  |         localStorage.setItem("theme", value);
  38  |       }, theme);
  39  |     });
  40  | 
  41  |     test("confirmation cancels with Cancel and Escape, then deletes and focuses the next row", async ({
  42  |       page,
  43  |     }, info) => {
  44  |       await open(page);
  45  |       const row = page.locator(ROW);
  46  |       await row.hover();
  47  |       await row.getByRole("button", { name: "Item actions" }).click();
  48  |       await page.getByRole("menuitem", { name: "Delete issue…" }).click();
  49  |       await expect(dialog(page)).toBeVisible();
  50  |       await expect(
  51  |         dialog(page).getByRole("button", { name: "Cancel" })
  52  |       ).toBeFocused();
  53  |       await expect(row).toContainText(TITLE);
  54  |       const path = info.outputPath(`delete-confirmation-${theme}.png`);
  55  |       await page.screenshot({ animations: "disabled", path });
  56  |       await info.attach(`delete-confirmation-${theme}`, {
  57  |         path,
  58  |         contentType: "image/png",
  59  |       });
  60  |       await dialog(page).getByRole("button", { name: "Cancel" }).click();
  61  |       await expect(dialog(page)).toHaveCount(0);
  62  |       await expect(
  63  |         row.getByRole("button", { name: "Item actions" })
  64  |       ).toBeFocused();
  65  |       await expect(row).toContainText(TITLE);
  66  |       await expect(pane(page)).toBeVisible();
  67  |       await requestDelete(page);
  68  |       await page.keyboard.press("Escape");
  69  |       await expect(dialog(page)).toHaveCount(0);
  70  |       await expect(
  71  |         pane(page).getByRole("button", { name: "Item actions" })
  72  |       ).toBeFocused();
  73  |       await expect(row).toContainText(TITLE);
  74  |       await expect(pane(page)).toBeVisible();
  75  |       await requestDelete(page);
  76  |       await confirm(page).click();
  77  |       await expect(dialog(page)).toHaveCount(0);
  78  |       await expect(row).toHaveCount(0);
  79  |       await expect(pane(page)).toHaveCount(0);
  80  |       await expect(page.locator(NEXT_TITLE)).toBeFocused();
  81  |       await expect(page.locator('[data-design="todo-row"]')).toHaveCount(7);
  82  |     });
  83  | 
  84  |     test("a rejected delete keeps the issue and dialog available", async ({
  85  |       page,
  86  |     }, info) => {
  87  |       await open(page, "32-editing-save-failed");
  88  |       await requestDelete(page);
  89  |       await confirm(page).click();
  90  |       await expect(
  91  |         dialog(page).getByText("Slack didn't accept deleting this issue.")
> 92  |       ).toBeVisible();
      |         ^ Error: expect(locator).toBeVisible() failed
  93  |       await expect(confirm(page)).toBeEnabled();
  94  |       await expect(page.locator(ROW)).toContainText(TITLE);
  95  |       await expect(pane(page)).toBeVisible();
  96  |       await page.screenshot({
  97  |         animations: "disabled",
  98  |         path: info.outputPath(`delete-failure-${theme}.png`),
  99  |       });
  100 |       await dialog(page).getByRole("button", { name: "Cancel" }).click();
  101 |       await expect(dialog(page)).toHaveCount(0);
  102 |       await expect(page.locator(ROW)).toContainText(TITLE);
  103 |     });
  104 | 
  105 |     test("deleting the last issue focuses New item", async ({ page }) => {
  106 |       await open(page, "delete-single");
  107 |       await requestDelete(page);
  108 |       await confirm(page).click();
  109 |       await expect(dialog(page)).toHaveCount(0);
  110 |       await expect(page.locator('[data-design="todo-row"]')).toHaveCount(0);
  111 |       await expect(pane(page)).toHaveCount(0);
  112 |       await expect(page.locator('[data-design="todo-new-item"]')).toBeFocused();
  113 |     });
  114 | 
  115 |     test("the separate chat detail pane hosts confirmation and closes after deletion", async ({
  116 |       page,
  117 |     }, info) => {
  118 |       await page.goto(
  119 |         "/dev/chat?state=design&conversation=chcv_c0design&item=F0LAUNCHLIST:Rec0CREDIT"
  120 |       );
  121 |       await expect(pane(page)).toBeVisible();
  122 |       await expect(
  123 |         pane(page).locator('[data-design="todo-pane-title"]')
  124 |       ).toContainText("Credit balance on pilot dashboard");
  125 |       await requestDelete(page);
  126 |       await page.screenshot({
  127 |         animations: "disabled",
  128 |         path: info.outputPath(`delete-chat-pane-${theme}.png`),
  129 |       });
  130 |       await dialog(page).getByRole("button", { name: "Cancel" }).click();
  131 |       await expect(dialog(page)).toHaveCount(0);
  132 |       await expect(pane(page)).toBeVisible();
  133 |       await expect(
  134 |         pane(page).getByRole("button", { name: "Item actions" })
  135 |       ).toBeFocused();
  136 |       await requestDelete(page);
  137 |       await confirm(page).click();
  138 |       await expect(dialog(page)).toHaveCount(0);
  139 |       await expect(pane(page)).toHaveCount(0);
  140 |       await expect(
  141 |         page.getByText("You don’t have access to this todo", { exact: true })
  142 |       ).toHaveCount(0);
  143 |     });
  144 | 
  145 |     test("read-only issues have no delete action in the row or detail menu", async ({
  146 |       page,
  147 |     }) => {
  148 |       await open(page, "33-editing-read-only-list");
  149 |       await pane(page).getByRole("button", { name: "Item actions" }).click();
  150 |       await expect(page.getByRole("menu")).toBeVisible();
  151 |       await expect(
  152 |         page.getByRole("menuitem", { name: "Delete issue…" })
  153 |       ).toHaveCount(0);
  154 |       await page.keyboard.press("Escape");
  155 |       await page.locator(ROW).hover();
  156 |       await page
  157 |         .locator(ROW)
  158 |         .getByRole("button", { name: "Item actions" })
  159 |         .click();
  160 |       await expect(page.getByRole("menu")).toBeVisible();
  161 |       await expect(
  162 |         page.getByRole("menuitem", { name: "Delete issue…" })
  163 |       ).toHaveCount(0);
  164 |     });
  165 |   });
  166 | }
  167 | 
```