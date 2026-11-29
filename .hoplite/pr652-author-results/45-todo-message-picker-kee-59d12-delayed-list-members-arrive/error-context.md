# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 45-todo-message-picker.spec.ts >> keeps a new-item draft mounted when delayed list members arrive
- Location: apps/web/e2e/specs/45-todo-message-picker.spec.ts:775:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('[data-design="todo-row"]').first()
Expected: visible
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" locator('[data-design="todo-row"]').first() with timeout 10000ms
  - waiting for locator('[data-design="todo-row"]').first()

```

```yaml
- navigation "Apps":
  - link "Home":
    - /url: /chat?conversation=chcv_9fcjw08hz09g8bqcx3mt
  - link "Notifications, 4 for you":
    - /url: /chat
    - text: "4"
  - link "Email":
    - /url: /
  - link "Calendar":
    - /url: /calendar
  - link "Files":
    - /url: /files
  - link "Agents":
    - /url: /agents
  - button "Connect another Slack workspace"
  - button "Toggle theme"
  - button "Account"
- button "Fake Workspace"
- button "Search"
- button "New message"
- button "Toggle sidebar" [pressed]
- list:
  - listitem:
    - link "Drafts & sent":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&view=drafts
  - listitem:
    - link "Later":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&view=later
- heading "Channels" [level=3]:
  - button "Channels" [expanded]
- button "Add channels"
- list:
  - listitem:
    - link "general 1":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&conversation=chcv_4v9ncf3ftejxz4w82txv
- heading "External connections" [level=3]:
  - button "External connections" [expanded]
- list:
  - listitem:
    - link "acme-partner":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&conversation=chcv_pyn9p6d87hc4d4700m6m
- heading "Direct messages" [level=3]:
  - button "Direct messages" [expanded]
- list:
  - listitem:
    - link "Bob Baker Control J":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&conversation=chcv_hhrr6j3q6df97j2fjerm
- separator "Resize sidebar"
- banner:
  - button "Back" [disabled]
  - button "Forward" [disabled]
  - navigation "Open tabs":
    - list:
      - listitem "Inbox":
        - link "Inbox":
          - /url: /?tab=all
      - listitem "general · Todo":
        - link "general · Todo":
          - /url: /chat?conversation=chcv_4v9ncf3ftejxz4w82txv&panel=list%3AF0LIST000015&workspace=chws_gtm96jxwr1270ya2yyy8
        - button "Close general · Todo"
    - button "New tab"
- main:
  - text: general Company-wide announcements
  - link "2 members":
    - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&conversation=chcv_4v9ncf3ftejxz4w82txv&panel=list%3AF0LIST000015&details=members
    - text: "2"
  - link "Notifications":
    - /url: /settings/notifications
  - 'button "Open #general in Slack"'
  - button "More"
  - navigation "Conversation tabs":
    - link "Messages":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&conversation=chcv_4v9ncf3ftejxz4w82txv
    - link "Files":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&conversation=chcv_4v9ncf3ftejxz4w82txv&panel=files
    - link "Todo":
      - /url: /chat?workspace=chws_gtm96jxwr1270ya2yyy8&conversation=chcv_4v9ncf3ftejxz4w82txv&panel=list%3AF0LIST000015
    - button "Add to channel"
  - region "Notifications alt+T"
- heading "Command menu" [level=2]
- paragraph: Run a command or jump to a place
```

# Test source

```ts
  694 |     .click();
  695 |   const preview = page
  696 |     .getByRole("complementary", { name: "Item details" })
  697 |     .locator('[data-design="todo-message-card"]');
  698 |   await expect(preview).toContainText(text);
  699 |   await expect(preview).toContainText(author);
  700 |   await expect(preview).not.toContainText("Unknown");
  701 | });
  702 | 
  703 | test("keeps focus during validation and lets an inline rejection retry", async ({
  704 |   page,
  705 | }, info) => {
  706 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  707 |   await page.goto(listUrl());
  708 |   const row = page
  709 |     .locator('[data-design="todo-row"]')
  710 |     .filter({ hasText: "Link a message" });
  711 |   await row.getByRole("button", { name: "Add link", exact: true }).click();
  712 |   const input = page.getByRole("combobox", { name: LABEL });
  713 |   await input.fill(REMOTE);
  714 |   await expect(
  715 |     page.getByRole("option").filter({ hasText: REMOTE })
  716 |   ).toBeVisible();
  717 |   let pending: Route | undefined;
  718 |   let confirmations = 0;
  719 |   await page.route("**/v1/chat/search/message?**", (route) => {
  720 |     confirmations += 1;
  721 |     pending = route;
  722 |   });
  723 |   await input.press("ArrowDown");
  724 |   await input.press("Enter");
  725 |   await expect.poll(() => pending !== undefined).toBe(true);
  726 |   await expect(page.locator(POPUP)).toContainText("Attaching message…");
  727 |   await expect(input).toBeFocused();
  728 |   await expect(input).toBeEnabled();
  729 |   await expect(input).toHaveAttribute("readonly", "");
  730 |   await input.press("Enter");
  731 |   expect(confirmations).toBe(1);
  732 |   await pending?.fulfill({ json: { message: null, provider: "searched" } });
  733 |   await expect(page.locator(POPUP).getByRole("alert")).toContainText(
  734 |     "Couldn’t attach this message"
  735 |   );
  736 |   await expect(input).toBeFocused();
  737 |   await expect(input).toHaveValue(REMOTE);
  738 |   await expect(input).not.toHaveAttribute("readonly");
  739 |   const response = await page.request.get(
  740 |     `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`
  741 |   );
  742 |   expect(response.ok()).toBe(true);
  743 |   const data: { tasks: { values: Record<string, unknown> }[] } =
  744 |     await response.json();
  745 |   const untouched = data.tasks.find(({ values }) =>
  746 |     JSON.stringify(values.Col0).includes("Link a message")
  747 |   );
  748 |   expect(untouched).toBeDefined();
  749 |   expect(JSON.stringify(untouched?.values.Col4 ?? null)).not.toContain(
  750 |     fixture.remoteUrl
  751 |   );
  752 |   for (const theme of ["light", "dark"]) {
  753 |     await page.evaluate((value) => {
  754 |       document.documentElement.classList.toggle("dark", value === "dark");
  755 |       document.documentElement.style.colorScheme = value;
  756 |     }, theme);
  757 |     await page.screenshot({
  758 |       path: info.outputPath(`inline-rejection-${theme}.png`),
  759 |       animations: "disabled",
  760 |     });
  761 |   }
  762 |   await page.unroute("**/v1/chat/search/message?**");
  763 |   await page.getByRole("button", { name: "Retry attachment" }).click();
  764 |   await expect(input).toHaveCount(0);
  765 |   await expect(row.locator('[data-design="todo-ref"]')).toBeVisible();
  766 |   await page.reload();
  767 |   await row
  768 |     .getByRole("button", { name: "Link a message", exact: true })
  769 |     .click();
  770 |   await expect(
  771 |     page.getByRole("complementary", { name: "Item details" })
  772 |   ).toContainText(REMOTE);
  773 | });
  774 | 
  775 | test("keeps a new-item draft mounted when delayed list members arrive", async ({
  776 |   page,
  777 | }, info) => {
  778 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  779 |   const endpoint = `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`;
  780 |   let arriving = false;
  781 |   let pending: Route | undefined;
  782 |   await page.route(`**${endpoint}`, async (route) => {
  783 |     if (arriving) {
  784 |       pending = route;
  785 |       return;
  786 |     }
  787 |     const response = await route.fetch();
  788 |     const source: Schema.Schema.Encoded<typeof TaskSource> =
  789 |       await response.json();
  790 |     expect(source.members.length).toBeGreaterThan(0);
  791 |     await route.fulfill({ json: { ...source, members: [] } });
  792 |   });
  793 |   await page.goto(listUrl());
> 794 |   await expect(page.locator('[data-design="todo-row"]').first()).toBeVisible();
      |                                                                  ^ Error: expect(locator).toBeVisible() failed
  795 |   await page.getByRole("button", { name: "New item" }).first().click();
  796 |   const dialog = page.locator('[data-design="todo-new-item-dialog"]');
  797 |   const title = dialog.getByRole("textbox", {
  798 |     name: "Item title",
  799 |     exact: true,
  800 |   });
  801 |   await title.fill("Draft survives member arrival");
  802 |   await page.getByRole("combobox", { name: LABEL }).fill(REMOTE);
  803 |   await page.getByRole("option").filter({ hasText: REMOTE }).click();
  804 |   await expect(
  805 |     dialog.getByRole("button", { name: "Remove message" })
  806 |   ).toBeVisible();
  807 |   const originalDialog = await dialog.elementHandle();
  808 |   const originalTitle = await title.elementHandle();
  809 |   await page.clock.install();
  810 |   await page.clock.fastForward(10_001);
  811 |   arriving = true;
  812 |   await page.evaluate(() => {
  813 |     Object.defineProperty(document, "visibilityState", {
  814 |       configurable: true,
  815 |       value: "hidden",
  816 |     });
  817 |     document.dispatchEvent(new Event("visibilitychange"));
  818 |     Reflect.deleteProperty(document, "visibilityState");
  819 |     document.dispatchEvent(new Event("visibilitychange"));
  820 |   });
  821 |   await expect.poll(() => pending !== undefined).toBe(true);
  822 |   const loaded = page.waitForResponse(
  823 |     (response) => new URL(response.url()).pathname === endpoint && response.ok()
  824 |   );
  825 |   await pending?.continue();
  826 |   const source: Schema.Schema.Encoded<typeof TaskSource> = await (
  827 |     await loaded
  828 |   ).json();
  829 |   expect(source.members.length).toBeGreaterThan(0);
  830 |   await page.clock.runFor(100);
  831 |   await expect(title).toHaveValue("Draft survives member arrival");
  832 |   await expect(
  833 |     dialog.getByRole("button", { name: "Remove message" })
  834 |   ).toBeVisible();
  835 |   expect(
  836 |     await dialog.evaluate((node, original) => node === original, originalDialog)
  837 |   ).toBe(true);
  838 |   expect(
  839 |     await title.evaluate((node, original) => node === original, originalTitle)
  840 |   ).toBe(true);
  841 |   await expect(
  842 |     dialog.getByRole("button", { name: "Create item", exact: true })
  843 |   ).toBeEnabled();
  844 |   for (const theme of ["light", "dark"] as const) {
  845 |     await page.evaluate((value) => {
  846 |       document.documentElement.classList.toggle("dark", value === "dark");
  847 |     }, theme);
  848 |     await page.screenshot({
  849 |       path: info.outputPath(`member-arrival-${theme}.png`),
  850 |       animations: "disabled",
  851 |     });
  852 |   }
  853 |   await dialog
  854 |     .getByRole("button", { name: "Create item", exact: true })
  855 |     .click();
  856 |   await expect(
  857 |     page
  858 |       .locator('[data-design="todo-row"]')
  859 |       .filter({ hasText: "Draft survives member arrival" })
  860 |   ).toBeVisible();
  861 | });
  862 | 
  863 | test("authorized app references retain persona and rich formatting in detail and hover", async ({
  864 |   page,
  865 | }, info) => {
  866 |   const text = "Picker app persona structured approval";
  867 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  868 |   await slackControl("/post", {
  869 |     channel: SLACK.random,
  870 |     user: SLACK.bob,
  871 |     text,
  872 |     extra: {
  873 |       subtype: "bot_message",
  874 |       bot_id: "B0PICKER",
  875 |       username: "Picker Helper",
  876 |       bot_profile: {
  877 |         id: "B0PICKER",
  878 |         app_id: "A0PICKER",
  879 |         name: "Helper",
  880 |         icons: {},
  881 |       },
  882 |     },
  883 |     blocks: [
  884 |       {
  885 |         type: "rich_text",
  886 |         elements: [
  887 |           {
  888 |             type: "rich_text_list",
  889 |             style: "ordered",
  890 |             indent: 0,
  891 |             elements: [
  892 |               {
  893 |                 type: "rich_text_section",
  894 |                 elements: [{ type: "text", text, style: { bold: true } }],
```