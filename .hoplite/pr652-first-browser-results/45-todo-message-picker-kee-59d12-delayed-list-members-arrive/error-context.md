# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 45-todo-message-picker.spec.ts >> keeps a new-item draft mounted when delayed list members arrive
- Location: apps/web/e2e/specs/45-todo-message-picker.spec.ts:775:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.waitForResponse: Test timeout of 60000ms exceeded.
```

# Page snapshot

```yaml
- generic [ref=e1]:
  - heading "Command menu" [level=2] [ref=e2]
  - paragraph [ref=e3]: Run a command or jump to a place
```

# Test source

```ts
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
  794 |   await expect(page.locator('[data-design="todo-row"]').first()).toBeVisible();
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
> 822 |   const loaded = page.waitForResponse(
      |                       ^ Error: page.waitForResponse: Test timeout of 60000ms exceeded.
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
  868 |   const posted = await slackControl<{ channel: string; ts: string }>("/post", {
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
  895 |               },
  896 |             ],
  897 |           },
  898 |         ],
  899 |       },
  900 |     ],
  901 |   });
  902 |   await page.goto(listUrl());
  903 |   await page.getByRole("button", { name: "New item" }).first().click();
  904 |   await page
  905 |     .getByRole("textbox", { name: "Item title", exact: true })
  906 |     .fill("App persona reference");
  907 |   const input = page.getByRole("combobox", { name: LABEL });
  908 |   await input.fill(
  909 |     `https://fake-workspace.slack.com/archives/${posted.channel}/p${posted.ts.replace(".", "")}`
  910 |   );
  911 |   await input.press("Enter");
  912 |   await expect(
  913 |     page.getByRole("button", { name: "Remove message", exact: true })
  914 |   ).toBeVisible();
  915 |   await page.getByRole("button", { name: "Create item", exact: true }).click();
  916 |   const row = page
  917 |     .locator('[data-design="todo-row"]')
  918 |     .filter({ hasText: "App persona reference" });
  919 |   const title = row.getByRole("button", {
  920 |     name: "App persona reference",
  921 |     exact: true,
  922 |   });
```