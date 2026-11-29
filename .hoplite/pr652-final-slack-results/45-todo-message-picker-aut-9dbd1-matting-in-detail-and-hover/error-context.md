# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 45-todo-message-picker.spec.ts >> authorized app references retain persona and rich formatting in detail and hover
- Location: apps/web/e2e/specs/45-todo-message-picker.spec.ts:863:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('option').filter({ hasText: 'Picker app persona structured approval' })
Expected substring: "Picker Helper"
Received string:    "Bob BakerrandomSun 9:14 PMPicker app persona structured approval"
Timeout: 10000ms

Call log:
  - Expect "toContainText" getByRole('option').filter({ hasText: 'Picker app persona structured approval' }) with timeout 10000ms
  - waiting for getByRole('option').filter({ hasText: 'Picker app persona structured approval' })
    20 × locator resolved to <div role="option" id="base-ui-_r_2h_-0" aria-selected="false" class="flex h-16 cursor-default flex-col justify-center gap-0.5 rounded-control px-2 text-label outline-none data-highlighted:bg-menu-selected data-disabled:opacity-50">…</div>
       - unexpected value "Bob BakerrandomSun 9:14 PMPicker app persona structured approval"

```

```yaml
- option "Bob Baker random Sun 9:14 PM Picker app persona structured approval":
  - text: Bob Baker random
  - time: Sun 9:14 PM
  - text: Picker app persona structured approval
```

# Test source

```ts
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
  907 |   await page.getByRole("combobox", { name: LABEL }).fill("Picker app persona");
  908 |   const option = page.getByRole("option").filter({ hasText: text });
> 909 |   await expect(option).toContainText("Picker Helper");
      |                        ^ Error: expect(locator).toContainText(expected) failed
  910 |   await option.click();
  911 |   await page.getByRole("button", { name: "Create item", exact: true }).click();
  912 |   const row = page
  913 |     .locator('[data-design="todo-row"]')
  914 |     .filter({ hasText: "App persona reference" });
  915 |   const title = row.getByRole("button", {
  916 |     name: "App persona reference",
  917 |     exact: true,
  918 |   });
  919 |   await title.click();
  920 |   const card = page
  921 |     .getByRole("complementary", { name: "Item details" })
  922 |     .locator('[data-design="todo-message-card"]');
  923 |   await expect(card).toContainText("Picker Helper");
  924 |   await expect(card.locator("ol li strong")).toHaveText(text);
  925 |   await row.locator('button[data-cell$=":Col4"]').hover();
  926 |   const hover = page.locator('[data-design="todo-message-preview"]');
  927 |   await expect(hover).toContainText("Picker Helper");
  928 |   await expect(hover.locator("ol li strong")).toHaveText(text);
  929 |   for (const theme of ["light", "dark"]) {
  930 |     await page.evaluate((value) => {
  931 |       document.documentElement.classList.toggle("dark", value === "dark");
  932 |       document.documentElement.style.colorScheme = value;
  933 |     }, theme);
  934 |     await page.screenshot({
  935 |       path: info.outputPath(`app-reference-${theme}.png`),
  936 |       animations: "disabled",
  937 |     });
  938 |   }
  939 | });
  940 | 
```