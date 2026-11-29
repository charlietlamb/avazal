# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 45-todo-message-picker.spec.ts >> authorized app references retain persona and rich formatting in detail and hover
- Location: apps/web/e2e/specs/45-todo-message-picker.spec.ts:863:1

# Error details

```
Error: expect(locator).toHaveText(expected) failed

Locator: getByRole('complementary', { name: 'Item details' }).locator('[data-design="todo-message-card"]').locator('ol li strong')
Expected: "Picker app persona structured approval"
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toHaveText" getByRole('complementary', { name: 'Item details' }).locator('[data-design="todo-message-card"]').locator('ol li strong') with timeout 10000ms
  - waiting for getByRole('complementary', { name: 'Item details' }).locator('[data-design="todo-message-card"]').locator('ol li strong')

```

```yaml
- navigation "Apps":
  - button "Avazal Test workspace": A
  - link "Home":
    - /url: /chat?conversation=chcv_r4jhf1byh9wnpyetjt85
  - link "Notifications, 4 for you":
    - /url: /chat
    - text: "4"
  - link "Email, 8 for you":
    - /url: /
    - text: "8"
  - link "Calendar":
    - /url: /calendar
  - link "Files":
    - /url: /files
  - link "Agents":
    - /url: /agents
  - button "Connect another Slack workspace"
  - button "Toggle theme"
  - button "Account and status": C
- button "Fake Workspace"
- button "Search"
- button "New message"
- button "Toggle sidebar" [pressed]
- list:
  - listitem:
    - link "Drafts & sent":
      - /url: /chat?workspace=chws_f5eaj2vyp83zx5n0cq60&view=drafts
  - listitem:
    - link "Later":
      - /url: /chat?workspace=chws_f5eaj2vyp83zx5n0cq60&view=later
- heading "Channels" [level=3]:
  - button "Channels" [expanded]
- button "Add channels"
- list:
  - listitem:
    - link "general 1":
      - /url: /chat?workspace=chws_f5eaj2vyp83zx5n0cq60&conversation=chcv_06ebvbdbdzm7ern2gfpy
- heading "External connections" [level=3]:
  - button "External connections" [expanded]
- list:
  - listitem:
    - link "acme-partner":
      - /url: /chat?workspace=chws_f5eaj2vyp83zx5n0cq60&conversation=chcv_m0ntrn4hkbng57a854qg
- heading "Direct messages" [level=3]:
  - button "Direct messages" [expanded]
- list:
  - listitem:
    - link "B Bob Baker Control J":
      - /url: /chat?workspace=chws_f5eaj2vyp83zx5n0cq60&conversation=chcv_g92y3rmp6dg43y749qcg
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
          - /url: /chat?conversation=chcv_06ebvbdbdzm7ern2gfpy&panel=list%3AF0LIST000015&workspace=chws_f5eaj2vyp83zx5n0cq60
        - button "Close general · Todo"
    - button "New tab"
- main:
  - button "Back" [disabled]
  - button "Forward"
  - text: general
  - 'button "Conversation tab: Todo"': Todo
  - link "2 members":
    - /url: /chat?workspace=chws_f5eaj2vyp83zx5n0cq60&conversation=chcv_06ebvbdbdzm7ern2gfpy&panel=list%3AF0LIST000015&details=members
    - text: A B 2
  - link "Notifications":
    - /url: /settings/notifications
  - button "More"
  - button "Pane actions"
  - button "Close pane"
  - tablist "Views":
    - tab "Open 2" [selected]
    - tab "Completed 0"
    - button "More"
  - button "Search Todo"
  - button "Filter"
  - button "Display"
  - button "New item"
  - grid "Todo":
    - rowgroup:
      - row "Todo field Todo Message field Message":
        - columnheader "Todo field Todo":
          - button "Todo field"
          - text: Todo
        - columnheader "Message field Message":
          - button "Message field"
          - text: Message
        - gridcell
    - rowgroup:
      - row "Mark done Link a message Add link":
        - gridcell "Mark done Link a message":
          - button "Mark done"
          - button "Link a message"
        - gridcell "Add link":
          - button "Add link"
        - gridcell
      - row "Mark done App persona reference Message Item actions":
        - gridcell "Mark done App persona reference":
          - button "Mark done"
          - button "App persona reference"
        - gridcell "Message":
          - button "Message"
        - gridcell "Item actions":
          - button "Item actions"
    - rowgroup:
      - row "New item":
        - gridcell "New item":
          - button "New item"
  - region "Notifications alt+T"
- separator "Resize panes"
- region "Split pane":
  - complementary "Item details":
    - button "Back" [disabled]
    - button "Forward" [disabled]
    - text: Todo in general 2 of 2
    - button "Previous item"
    - button "Next item" [disabled]
    - button "Item actions"
    - button "Pane actions"
    - button "Close pane"
    - button "Mark done"
    - button "App persona reference"
    - term: Message
    - definition:
      - button "Go to message"
      - text: P Picker Helper in random
      - time: 9:17 PM
      - list:
        - listitem: Picker app persona structured approval
    - region "GitHub":
      - heading "GitHub" [level=3]
      - button "Link branch or PR":
        - img
        - text: Link branch or PR
      - text: Auto-complete on merge Complete when a linked PR merges.
      - switch "Auto-complete on merge"
    - region "Documents":
      - heading "Documents" [level=3]
      - button "Link document":
        - img
        - text: Link document
    - region "Comments":
      - heading "Comments" [level=3]
      - status:
        - text: Couldn’t refresh comments.
        - button "Retry"
    - region "Add a comment…":
      - textbox "Add a comment…"
      - button "Emoji"
      - button "Send" [disabled]
- heading "Command menu" [level=2]
- paragraph: Run a command or jump to a place
```

# Test source

```ts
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
  923 |   await title.click();
  924 |   const card = page
  925 |     .getByRole("complementary", { name: "Item details" })
  926 |     .locator('[data-design="todo-message-card"]');
  927 |   await expect(card).toContainText("Picker Helper");
> 928 |   await expect(card.locator("ol li strong")).toHaveText(text);
      |                                              ^ Error: expect(locator).toHaveText(expected) failed
  929 |   await row.locator('button[data-cell$=":Col4"]').hover();
  930 |   const hover = page.locator('[data-design="todo-message-preview"]');
  931 |   await expect(hover).toContainText("Picker Helper");
  932 |   await expect(hover.locator("ol li strong")).toHaveText(text);
  933 |   for (const theme of ["light", "dark"]) {
  934 |     await page.evaluate((value) => {
  935 |       document.documentElement.classList.toggle("dark", value === "dark");
  936 |       document.documentElement.style.colorScheme = value;
  937 |     }, theme);
  938 |     await page.screenshot({
  939 |       path: info.outputPath(`app-reference-${theme}.png`),
  940 |       animations: "disabled",
  941 |     });
  942 |   }
  943 | });
  944 | 
```