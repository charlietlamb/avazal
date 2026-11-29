# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 42-todo-sheet-slack.spec.ts >> forward comments preserve pages, cooldown and retry in light
- Location: apps/web/e2e/specs/42-todo-sheet-slack.spec.ts:863:3

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  getByRole('complementary', { name: 'Item details' }).getByText(/^Sheet comment \d+$/)
Expected: 15
Received: 14
Timeout:  10000ms

Call log:
  - Expect "toHaveCount" getByRole('complementary', { name: 'Item details' }).getByText(/^Sheet comment \d+$/) with timeout 10000ms
  - waiting for getByRole('complementary', { name: 'Item details' }).getByText(/^Sheet comment \d+$/)
    23 × locator resolved to 14 elements
       - unexpected value "14"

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
  839  |   await expect(pane.getByText("Completed after #7 merged.")).toBeVisible();
  840  |   await expect(pane.getByText("#7 merged into main.")).toBeVisible();
  841  |   const screenshots = process.env.WORK_COMPLETION_SCREENSHOTS;
  842  |   if (screenshots) {
  843  |     await pane.screenshot({
  844  |       path: `${screenshots}/avazal-completion-merged-pr.png`,
  845  |     });
  846  |   }
  847  |   const itemId = list.itemIds[1] ?? "";
  848  |   expect((await cellsOf(itemId))?.Col1?.checkbox).toBe(true);
  849  |   await undo.click();
  850  |   await expect(
  851  |     pane
  852  |       .locator('[data-design="todo-pane-title"]')
  853  |       .getByRole("button", { name: "Mark done" })
  854  |   ).toBeEnabled({ timeout: SYNC_TIMEOUT_MS });
  855  |   expect((await cellsOf(itemId))?.Col1?.checkbox).toBe(false);
  856  |   await pane.getByRole("button", { name: "Unlink" }).click();
  857  |   await expect(
  858  |     pane.getByRole("button", { name: "Link branch or PR" })
  859  |   ).toBeVisible();
  860  | });
  861  | 
  862  | for (const theme of ["light", "dark"]) {
  863  |   test(`forward comments preserve pages, cooldown and retry in ${theme}`, async ({
  864  |     page,
  865  |   }, info) => {
  866  |     await page.addInitScript(
  867  |       (value) => localStorage.setItem("theme", value),
  868  |       theme
  869  |     );
  870  |     await openList(page);
  871  |     await page.clock.install();
  872  |     let requests = 0;
  873  |     let fail = true;
  874  |     let remaining: unknown[] = [];
  875  |     await page.route("**/items/*/comments?*", async (route) => {
  876  |       requests += 1;
  877  |       expect(new URL(route.request().url()).searchParams.get("cursor")).toBe(
  878  |         "comments:test-forward"
  879  |       );
  880  |       if (fail) {
  881  |         await route.fulfill({ status: 503 });
  882  |         return;
  883  |       }
  884  |       await route.fulfill({
  885  |         json: {
  886  |           messages: remaining,
  887  |           members: [],
  888  |           hasMore: false,
  889  |           nextCursor: null,
  890  |         },
  891  |       });
  892  |     });
  893  |     await page.route("**/items/*/comments", async (route) => {
  894  |       const response = await route.fetch();
  895  |       const body = await response.json();
  896  |       const messages = [...body.messages].sort(
  897  |         (a, b) => Date.parse(a.sentAt) - Date.parse(b.sentAt)
  898  |       );
  899  |       remaining = messages.slice(2);
  900  |       await route.fulfill({
  901  |         json: {
  902  |           ...body,
  903  |           messages: messages.slice(0, 2),
  904  |           hasMore: true,
  905  |           nextCursor: "comments:test-forward",
  906  |           continuation: {
  907  |             direction: "newer",
  908  |             availableAt: new Date(Date.now() + 60_000).toISOString(),
  909  |           },
  910  |         },
  911  |       });
  912  |     });
  913  |     await row(page, "Ship the sheet")
  914  |       .locator('[data-design="todo-title"] button[data-cell]')
  915  |       .click();
  916  |     const pane = page.getByRole("complementary", { name: "Item details" });
  917  |     const comments = pane.getByText(SHEET_COMMENT);
  918  |     const more = pane.getByRole("button", { name: "Load newer" });
  919  |     await expect(comments).toHaveCount(2);
  920  |     await expect(more).toBeDisabled();
  921  |     await expect(
  922  |       pane.getByText("Showing earlier comments. Load newer to see the rest.")
  923  |     ).toBeVisible();
  924  |     await expect(pane.getByRole("button", { name: "Load older" })).toHaveCount(
  925  |       0
  926  |     );
  927  |     expect(requests).toBe(0);
  928  |     await pane.screenshot({
  929  |       path: info.outputPath(`comments-forward-${theme}.png`),
  930  |     });
  931  |     await page.clock.fastForward(61_000);
  932  |     await expect(more).toBeEnabled();
  933  |     await more.click();
  934  |     await expect(pane.getByText("Could not load more comments.")).toBeVisible();
  935  |     await expect(comments).toHaveCount(2);
  936  |     expect(requests).toBe(1);
  937  |     fail = false;
  938  |     await more.click();
> 939  |     await expect(comments).toHaveCount(15);
       |                            ^ Error: expect(locator).toHaveCount(expected) failed
  940  |     await expect(more).toHaveCount(0);
  941  |     await expect(pane.getByText("Could not load more comments.")).toHaveCount(
  942  |       0
  943  |     );
  944  |     expect(requests).toBe(2);
  945  |     await pane.screenshot({
  946  |       path: info.outputPath(`comments-complete-${theme}.png`),
  947  |     });
  948  |   });
  949  | }
  950  | 
  951  | test("the browser pane shows the source and pages and posts Slack comments", async ({
  952  |   page,
  953  | }) => {
  954  |   const commentsUrl = "**/items/*/comments";
  955  |   await page.route(commentsUrl, (route) => route.fulfill({ status: 503 }));
  956  |   await openList(page);
  957  |   await row(page, "Ship the sheet")
  958  |     .locator('[data-design="todo-title"] button[data-cell]')
  959  |     .click();
  960  |   const pane = page.getByRole("complementary", { name: "Item details" });
  961  |   await expect(pane.getByText(PINNED_TEXT)).toBeVisible();
  962  |   await expect(pane.getByText("Couldn’t refresh comments.")).toBeVisible();
  963  |   await page.unroute(commentsUrl);
  964  |   await pane.getByRole("button", { name: "Retry", exact: true }).click();
  965  |   const card = pane
  966  |     .locator('[data-design="todo-pane-fields"]')
  967  |     .locator('[data-design="todo-message-card"]');
  968  |   await expect(card).toContainText("general");
  969  |   await expect(
  970  |     card.getByRole("button", { name: "Go to message" })
  971  |   ).toBeVisible();
  972  |   await expect(
  973  |     pane.getByText("Sheet comment 16", { exact: true })
  974  |   ).toBeVisible();
  975  |   await expect(pane.getByText("Sheet comment 1", { exact: true })).toHaveCount(
  976  |     0
  977  |   );
  978  |   await expect(pane.getByText(SLACK_COMMENT_LINK_OUT)).toHaveCount(0);
  979  |   const more = pane
  980  |     .getByRole("region", { name: "Comments" })
  981  |     .getByRole("button", { name: "Load older" });
  982  |   await expect(more).toBeVisible();
  983  |   const screenshots = process.env.WORK_COMPLETION_SCREENSHOTS;
  984  |   if (screenshots) {
  985  |     await pane.screenshot({
  986  |       path: `${screenshots}/avazal-todo-comments-source.png`,
  987  |     });
  988  |   }
  989  |   await more.click();
  990  |   await expect(
  991  |     pane.getByText("Sheet comment 1", { exact: true })
  992  |   ).toBeVisible();
  993  |   await expect(more).toHaveCount(0);
  994  |   await expect(pane.getByText(SHEET_COMMENT)).toHaveText(
  995  |     Array.from({ length: 16 }, (_, index) => `Sheet comment ${index + 1}`)
  996  |   );
  997  |   if (screenshots) {
  998  |     await pane.screenshot({
  999  |       path: `${screenshots}/avazal-todo-comments-page.png`,
  1000 |     });
  1001 |   }
  1002 |   const composer = pane.getByRole("textbox", { name: "Add a comment…" });
  1003 |   await expect(
  1004 |     pane.locator('[data-design="todo-pane-body"]').getByRole("textbox")
  1005 |   ).toHaveCount(0);
  1006 |   await page.route(commentsUrl, (route) =>
  1007 |     route.request().method() === "POST"
  1008 |       ? route.fulfill({
  1009 |           status: 429,
  1010 |           json: {
  1011 |             _tag: "RateLimited",
  1012 |             message: "Slack is rate limiting requests",
  1013 |             retryAfterSeconds: 1,
  1014 |           },
  1015 |         })
  1016 |       : route.fallback()
  1017 |   );
  1018 |   await composer.fill(REPLY);
  1019 |   await composer.press("Enter");
  1020 |   await expect(page.getByText("Comment not posted")).toBeVisible();
  1021 |   await expect(composer).toHaveText(REPLY);
  1022 |   await expect(
  1023 |     pane
  1024 |       .locator('[data-design="todo-comments"]')
  1025 |       .getByText(REPLY, { exact: true })
  1026 |   ).toHaveCount(0);
  1027 |   await page.unroute(commentsUrl);
  1028 |   const posted = page.waitForResponse(
  1029 |     (response) =>
  1030 |       response.request().method() === "POST" &&
  1031 |       response.url().endsWith("/comments")
  1032 |   );
  1033 |   await page.keyboard.press("Enter");
  1034 |   const retry = await posted;
  1035 |   expect(retry.ok()).toBe(true);
  1036 |   expect(retry.request().postDataJSON()).toMatchObject({ retry: false });
  1037 |   await expect(composer).toHaveText("");
  1038 |   await expect(pane.getByText(REPLY)).toBeVisible();
  1039 | });
```