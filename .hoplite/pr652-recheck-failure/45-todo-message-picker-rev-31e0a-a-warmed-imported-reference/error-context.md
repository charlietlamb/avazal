# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 45-todo-message-picker.spec.ts >> revoked private access rejects cached selection and hides a warmed imported reference
- Location: apps/web/e2e/specs/45-todo-message-picker.spec.ts:472:1

# Error details

```
Test timeout of 180000ms exceeded.
```

```
Error: locator.click: Test timeout of 180000ms exceeded.
Call log:
  - waiting for getByRole('button', { name: 'Create item', exact: true })
    - locator resolved to <button disabled tabindex="0" type="button" data-disabled="" class="group/button inline-flex select-none items-center justify-center whitespace-nowrap border-control border-transparent bg-clip-padding font-medium outline-none transition-[color,background-color,border-color,box-shadow,scale] ease-out focus-visible:border-ring active:scale-97 focus-visible:ring-4 focus-visible:ring-ring/20 disabled:pointer-events-none aria-invalid:border-destructive aria-invalid:ring-4 aria-invalid:ring-destructive/20 […>…</button>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
      - waiting 100ms
    343 × waiting for element to be visible, enabled and stable
        - element is not enabled
      - retrying click action
        - waiting 500ms
    - waiting for element to be visible, enabled and stable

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
  421 |   await expect(page.getByRole("option")).toHaveCount(0);
  422 |   await page.clock.resume();
  423 | });
  424 | 
  425 | test("offline authorization hides warmed detail and hover previews until revalidated", async ({
  426 |   page,
  427 | }) => {
  428 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  429 |   await page.goto(listUrl());
  430 |   const saved = page
  431 |     .locator('[data-design="todo-row"]')
  432 |     .filter({ hasText: "Remote message selection" });
  433 |   const title = saved.getByRole("button", {
  434 |     name: "Remote message selection",
  435 |     exact: true,
  436 |   });
  437 |   const pane = page.getByRole("complementary", { name: "Item details" });
  438 |   await title.click();
  439 |   await expect(pane.locator('[data-design="todo-message-card"]')).toContainText(
  440 |     REMOTE
  441 |   );
  442 |   const cell = saved.locator('button[data-cell$=":Col4"]');
  443 |   const hover = page.locator('[data-design="todo-message-preview"]');
  444 |   await cell.hover();
  445 |   await expect(hover).toContainText(REMOTE);
  446 |   const original = page
  447 |     .locator('[data-design="todo-row"]')
  448 |     .filter({ hasText: "Link a message" })
  449 |     .getByRole("button", { name: "Link a message", exact: true });
  450 |   await original.click();
  451 |   await expect(hover).toHaveCount(0);
  452 |   await page.context().setOffline(true);
  453 |   try {
  454 |     await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false);
  455 |     await title.click();
  456 |     await expect(pane.locator('[data-ref-state="loading"]')).toBeVisible();
  457 |     await expect(pane).not.toContainText(REMOTE);
  458 |     await cell.hover();
  459 |     await page.waitForTimeout(600);
  460 |     await expect(hover).toHaveCount(0);
  461 |   } finally {
  462 |     await page.context().setOffline(false);
  463 |   }
  464 |   await expect(pane.locator('[data-design="todo-message-card"]')).toContainText(
  465 |     REMOTE
  466 |   );
  467 |   await original.hover();
  468 |   await cell.hover();
  469 |   await expect(hover).toContainText(REMOTE);
  470 | });
  471 | 
  472 | test("revoked private access rejects cached selection and hides a warmed imported reference", async ({
  473 |   page,
  474 | }) => {
  475 |   test.setTimeout(SYNC_TIMEOUT_MS * 3);
  476 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  477 |   const channel = fixture.privateMessage.channel;
  478 |   const privateText = "Picker launch private material must stay hidden";
  479 |   const query = "Picker launch private";
  480 |   await slackControl("/join", { channel, user: SLACK.alice });
  481 |   try {
  482 |     await page.goto(listUrl());
  483 |     const imported = await page.request.put(
  484 |       `/v1/chat/workspaces/${fixture.workspaceId}/import`,
  485 |       { data: { mode: "all" } }
  486 |     );
  487 |     expect(imported.ok()).toBe(true);
  488 |     await expect(async () => {
  489 |       const response = await page.request.get(
  490 |         `/v1/chat/sidebar?workspaceId=${fixture.workspaceId}&scope=imported`
  491 |       );
  492 |       expect(response.ok()).toBe(true);
  493 |       const sidebar: {
  494 |         rows: { conversation: { id: string; externalId: string } }[];
  495 |       } = await response.json();
  496 |       const known = sidebar.rows.find(
  497 |         ({ conversation }) => conversation.externalId === channel
  498 |       );
  499 |       expect(known).toBeDefined();
  500 |       const history = await page.request.get(
  501 |         `/v1/chat/conversations/${known?.conversation.id}/messages`
  502 |       );
  503 |       expect(history.ok()).toBe(true);
  504 |       expect(await history.text()).toContain(privateText);
  505 |     }).toPass({ timeout: SYNC_TIMEOUT_MS });
  506 |     await page.reload();
  507 |     await page.getByRole("button", { name: "New item" }).first().click();
  508 |     await page
  509 |       .getByRole("textbox", { name: "Item title", exact: true })
  510 |       .fill("Private reference revocation");
  511 |     const input = page.getByRole("combobox", { name: LABEL });
  512 |     await input.fill(query);
  513 |     const option = page.getByRole("option").filter({ hasText: privateText });
  514 |     await expect(option).toBeVisible();
  515 |     await option.click();
  516 |     await expect(
  517 |       page.getByRole("button", { name: "Remove message", exact: true })
  518 |     ).toBeVisible();
  519 |     await page
  520 |       .getByRole("button", { name: "Create item", exact: true })
> 521 |       .click();
      |        ^ Error: locator.click: Test timeout of 180000ms exceeded.
  522 |     const saved = page
  523 |       .locator('[data-design="todo-row"]')
  524 |       .filter({ hasText: "Private reference revocation" });
  525 |     await saved
  526 |       .getByRole("button", {
  527 |         name: "Private reference revocation",
  528 |         exact: true,
  529 |       })
  530 |       .click();
  531 |     const pane = page.getByRole("complementary", { name: "Item details" });
  532 |     await expect(
  533 |       pane.locator('[data-design="todo-message-card"]')
  534 |     ).toContainText(privateText);
  535 |     await saved.locator('button[data-cell$=":Col4"]').hover();
  536 |     await expect(
  537 |       page.locator('[data-design="todo-message-preview"]')
  538 |     ).toContainText(privateText);
  539 |     const original = page
  540 |       .locator('[data-design="todo-row"]')
  541 |       .filter({ hasText: "Link a message" });
  542 |     await original
  543 |       .getByRole("button", { name: "Link a message", exact: true })
  544 |       .click();
  545 |     await expect(pane.locator('[data-design="todo-message-card"]')).toHaveCount(
  546 |       0
  547 |     );
  548 |     await page.getByRole("button", { name: "New item" }).first().click();
  549 |     let searches = 0;
  550 |     page.on("request", (request) => {
  551 |       if (new URL(request.url()).pathname === "/v1/chat/search") {
  552 |         searches += 1;
  553 |       }
  554 |     });
  555 |     await input.fill(query);
  556 |     await expect(option).toBeVisible();
  557 |     expect(searches).toBe(0);
  558 |     await slackControl("/leave", { channel, user: SLACK.alice, silent: true });
  559 |     const denied = page.waitForResponse((response) => {
  560 |       const url = new URL(response.url());
  561 |       return (
  562 |         url.pathname === "/v1/chat/search/message" &&
  563 |         url.searchParams.get("conversationId") === channel
  564 |       );
  565 |     });
  566 |     await option.click();
  567 |     const confirmation = await denied;
  568 |     expect(confirmation.ok()).toBe(true);
  569 |     expect((await confirmation.json()).message).toBeNull();
  570 |     await expect(page.locator(POPUP).getByRole("alert")).toContainText(
  571 |       "Couldn’t attach this message"
  572 |     );
  573 |     await expect(option).toHaveCount(0);
  574 |     await expect.poll(() => searches).toBeGreaterThan(0);
  575 |     await expect(
  576 |       page.getByRole("button", { name: "Remove message", exact: true })
  577 |     ).toHaveCount(0);
  578 |     await input.press("Escape");
  579 |     await expect(page.locator(POPUP)).toHaveCount(0);
  580 |     await page.getByRole("button", { name: "Cancel", exact: true }).click();
  581 |     await expect(input).toHaveCount(0);
  582 |     await expect(async () => {
  583 |       const response = await page.request.get(
  584 |         `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`
  585 |       );
  586 |       expect(response.ok()).toBe(true);
  587 |       const data: { tasks: { values: Record<string, unknown> }[] } =
  588 |         await response.json();
  589 |       const untouched = data.tasks.find(({ values }) =>
  590 |         JSON.stringify(values.Col0).includes("Link a message")
  591 |       );
  592 |       expect(untouched).toBeDefined();
  593 |       expect(JSON.stringify(untouched?.values.Col4 ?? null)).not.toContain(
  594 |         channel
  595 |       );
  596 |     }).toPass({ timeout: 10_000 });
  597 |     let pendingPreview: Route | undefined;
  598 |     await page.route("**/v1/chat/search/message?**", (route) => {
  599 |       if (
  600 |         new URL(route.request().url()).searchParams.get("conversationId") ===
  601 |         channel
  602 |       ) {
  603 |         pendingPreview = route;
  604 |         return;
  605 |       }
  606 |       return route.fallback();
  607 |     });
  608 |     await saved
  609 |       .getByRole("button", {
  610 |         name: "Private reference revocation",
  611 |         exact: true,
  612 |       })
  613 |       .click();
  614 |     await expect.poll(() => pendingPreview !== undefined).toBe(true);
  615 |     await expect(pane.locator('[data-ref-state="loading"]')).toBeVisible();
  616 |     await expect(pane).not.toContainText(privateText);
  617 |     const validation = page.waitForResponse((response) => {
  618 |       const url = new URL(response.url());
  619 |       return (
  620 |         url.pathname === "/v1/chat/search/message" &&
  621 |         url.searchParams.get("conversationId") === channel
```