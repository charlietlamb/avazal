# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 42-todo-sheet-slack.spec.ts >> F filters through three-part chips and ⇧D shows or hides properties
- Location: apps/web/e2e/specs/42-todo-sheet-slack.spec.ts:1146:1

# Error details

```
Error: expect(locator).toBeFocused() failed

Locator: getByRole('textbox', { name: 'Filter…' })
Expected: focused
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toBeFocused" getByRole('textbox', { name: 'Filter…' }) with timeout 10000ms
  - waiting for getByRole('textbox', { name: 'Filter…' })

```

```yaml
- navigation "Apps":
  - img "Avazal"
  - link "Home":
    - /url: /chat?conversation=chcv_19dnarwve6gsj7t5ez5s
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
  - button "Account and status": A
- button "Fake Workspace"
- button "Search"
- button "New message"
- button "Toggle sidebar" [pressed]
- list:
  - listitem:
    - link "Drafts & sent":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&view=drafts
  - listitem:
    - link "Later":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&view=later
  - listitem:
    - link "Threads":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&tab=threads
- heading "Channels" [level=3]:
  - button "Channels" [expanded]
- button "Add channels"
- list:
  - listitem:
    - link "general 2":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_x9cew032088sjf73k543
  - listitem:
    - link "secret":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_m2x6s8ebvq3jhtg1sjd0
  - listitem:
    - link "team-1":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_akrb6bkzqh2dn4yanvdq
  - listitem:
    - link "team-10":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_gfqnbpm44kkahqcvnhas
  - listitem:
    - link "team-11":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_759w7tgegevy7wcmmt5t
  - listitem:
    - link "team-12":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_eba2fvy93k7zb48pkps8
  - listitem:
    - link "team-13":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_a1dnak0rnstg0afvnhjn
  - listitem:
    - link "team-14":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_n466f8de5npmq99psxah
  - listitem:
    - link "team-15":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_wwvaqm7bas8byk0x88e9
  - listitem:
    - link "team-16":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_gtbqe7ac8k1astqy5q7z
  - listitem:
    - link "team-17":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_8c5bn0ecewbcdnv3x3d8
  - listitem:
    - link "team-18":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_gq3sj7p5jbjk2y9bx7cp
  - listitem:
    - link "team-19":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_87h0rn9asgx8sdbn0gyk
  - listitem:
    - link "team-2":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_3k5a9gr8m5aak0z2c0qc
  - listitem:
    - link "team-20":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_drmw79x0extmfp733whs
  - listitem:
    - link "team-21":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_bxrrgge9bnsp74jd0659
  - listitem:
    - link "team-22":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_6w839667d9d1dxwrsgpd
  - listitem:
    - link "team-23":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_qpgtg3kq49q34t2pmyrd
  - listitem:
    - link "team-24":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_a6mcyf3mf3c33sja9s77
  - listitem:
    - link "team-25":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_qvpq4xwdqych4brp6z5h
  - listitem:
    - link "team-26":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_xf038sntycc40wdxvqwg
  - listitem:
    - link "team-27":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_fz5m972k90cj4c376w13
  - listitem:
    - link "team-28":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_nc9nkrjnqyde002hj8jt
  - listitem:
    - link "team-29":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_r44tk26jme7jdecvqeg4
  - listitem:
    - link "team-3":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_f6sbnvtdsnk2b1qhtsb2
  - listitem:
    - link "team-30":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_fmw69a0sa588xamg72kd
  - listitem:
    - link "team-31":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_32h41rmwgam3msss6jn6
  - listitem:
    - link "team-32":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_6h4p31s7hcspmxpy24vt
  - listitem:
    - link "team-4":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_61fymqawgsb8fkxwctf9
  - listitem:
    - link "team-5":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_ffyb4aghaha37cm42evn
  - listitem:
    - link "team-6":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_w4v7f416vybv7hswwenz
  - listitem:
    - link "team-7":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_xa96w3kdkwvtsgjf5e4k
  - listitem:
    - link "team-8":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_vr0f85rw205r5j3ftxhx
  - listitem:
    - link "team-9":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_ydcmyyyec8421v3akfpa
- heading "External connections" [level=3]:
  - button "External connections" [expanded]
- list:
  - listitem:
    - link "acme-partner":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_fp580hp1sa6wnhd9ybd2
- heading "Direct messages" [level=3]:
  - button "Direct messages" [expanded]
- list:
  - listitem:
    - link "B Bob Baker Control J":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_053gx8sd8bn5va2ba8tn
- separator "Resize sidebar"
- banner:
  - button "Back" [disabled]
  - button "Forward" [disabled]
  - navigation "Open tabs":
    - list:
      - listitem "Inbox":
        - link "Inbox":
          - /url: /?tab=all
      - listitem "general":
        - link "general":
          - /url: /chat?conversation=chcv_x9cew032088sjf73k543&workspace=chws_932eppt4082h2ctm0waz
        - button "Close general"
    - button "New tab"
- main:
  - text: general Company-wide announcements
  - link "2 members":
    - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_x9cew032088sjf73k543&panel=list%3AF0LIST000017&details=members
    - text: A B 2
  - link "Notifications":
    - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_x9cew032088sjf73k543&panel=list%3AF0LIST000017&prefs=notifications
  - 'button "Open #general in Slack"'
  - button "More"
  - navigation "Conversation tabs":
    - link "Messages":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_x9cew032088sjf73k543
    - link "Files":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_x9cew032088sjf73k543&panel=files
    - link "Launch":
      - /url: /chat?workspace=chws_932eppt4082h2ctm0waz&conversation=chcv_x9cew032088sjf73k543&panel=list%3AF0LIST000012
    - button "Add to channel"
  - tablist "Views":
    - tab "Open 2" [selected]
    - tab "Completed 1"
    - tab "All items 3"
    - tab "Assigned to me 2"
  - button "Search Todo"
  - button "Filter"
  - button "Display"
  - button "New item"
  - grid "Todo":
    - rowgroup:
      - row "Todo field Todo Assignee field Assignee Due date field Due date Message field Message":
        - columnheader "Todo field Todo":
          - button "Todo field"
          - text: Todo
        - columnheader "Assignee field Assignee":
          - button "Assignee field"
          - text: Assignee
        - columnheader "Due date field Due date":
          - button "Due date field"
          - text: Due date
        - columnheader "Message field Message":
          - button "Message field"
          - text: Message
        - gridcell
    - rowgroup:
      - row "Mark done Ship the sheet 17 A Alice Archer Overdue Nov 20 general":
        - gridcell "Mark done Ship the sheet 17":
          - button "Mark done"
          - button "Ship the sheet"
          - text: "17"
        - gridcell "A Alice Archer":
          - button "A Alice Archer"
        - gridcell "Overdue Nov 20":
          - button "Overdue Nov 20":
            - img "Overdue"
            - text: Nov 20
        - gridcell "general":
          - button "general"
        - gridcell
      - row "Mark done Book the parity run 1 A Alice Archer Set date Add link":
        - gridcell "Mark done Book the parity run 1":
          - button "Mark done"
          - button "Book the parity run"
          - text: "1"
        - gridcell "A Alice Archer":
          - button "A Alice Archer"
        - gridcell "Set date":
          - button "Set date"
        - gridcell "Add link":
          - button "Add link"
        - gridcell
    - rowgroup:
      - row "New item":
        - gridcell "New item":
          - button "New item"
  - region "Notifications alt+T"
- heading "Command menu" [level=2]
- paragraph: Run a command or jump to a place
- region "Notifications alt+T"
```

# Test source

```ts
  1052 |   const error = pane.getByText("Couldn’t refresh comments.");
  1053 |   const retry = pane.getByRole("button", { name: "Retry", exact: true });
  1054 |   await expect(comment).toBeVisible();
  1055 |   const commentsUrl = "**/items/*/comments**";
  1056 |   let refreshes = 0;
  1057 |   let failing = true;
  1058 |   await page.route(commentsUrl, (route) => {
  1059 |     if (route.request().method() !== "GET") {
  1060 |       return route.fallback();
  1061 |     }
  1062 |     refreshes += 1;
  1063 |     return failing ? route.fulfill({ status: 503 }) : route.fallback();
  1064 |   });
  1065 |   await page.clock.setSystemTime(new Date(Date.now() + 30_000));
  1066 |   await page.evaluate(() => {
  1067 |     Object.defineProperty(document, "visibilityState", {
  1068 |       configurable: true,
  1069 |       value: "hidden",
  1070 |     });
  1071 |     document.dispatchEvent(new Event("visibilitychange"));
  1072 |     Reflect.deleteProperty(document, "visibilityState");
  1073 |     document.dispatchEvent(new Event("visibilitychange"));
  1074 |   });
  1075 |   await expect(error).toBeVisible();
  1076 |   await expect(comment).toBeVisible();
  1077 |   await expect(pane.getByText("No comments yet.")).toHaveCount(0);
  1078 |   expect(refreshes).toBe(1);
  1079 |   await info.attach("comments-background-refresh-failed", {
  1080 |     body: await pane.screenshot({
  1081 |       path: info.outputPath("comments-background-refresh-failed.png"),
  1082 |     }),
  1083 |     contentType: "image/png",
  1084 |   });
  1085 |   await retry.click();
  1086 |   await expect.poll(() => refreshes).toBe(2);
  1087 |   await expect(error).toBeVisible();
  1088 |   await expect(comment).toBeVisible();
  1089 |   await expect(pane.getByText("No comments yet.")).toHaveCount(0);
  1090 |   failing = false;
  1091 |   await retry.click();
  1092 |   await expect.poll(() => refreshes).toBe(3);
  1093 |   await expect(error).toHaveCount(0);
  1094 |   await expect(retry).toHaveCount(0);
  1095 |   await expect(comment).toBeVisible();
  1096 |   await expect(comment).toHaveCount(1);
  1097 |   await expect(pane.getByText("No comments yet.")).toHaveCount(0);
  1098 |   await info.attach("comments-background-refresh-recovered", {
  1099 |     body: await pane.screenshot({
  1100 |       path: info.outputPath("comments-background-refresh-recovered.png"),
  1101 |     }),
  1102 |     contentType: "image/png",
  1103 |   });
  1104 | });
  1105 | 
  1106 | test("rows follow Slack position and columns follow each view", async ({
  1107 |   page,
  1108 | }) => {
  1109 |   await openList(page);
  1110 |   await expect(page.getByRole("tab", { name: OPEN_2 })).toHaveAttribute(
  1111 |     "aria-selected",
  1112 |     "true"
  1113 |   );
  1114 |   await expect(page.locator(TITLES)).toHaveText([
  1115 |     "Ship the sheet",
  1116 |     "Book the parity run",
  1117 |   ]);
  1118 |   await expect(page.locator(HEADERS)).toContainText([
  1119 |     "Todo",
  1120 |     "Assignee",
  1121 |     "Due date",
  1122 |     "Message",
  1123 |   ]);
  1124 |   await page.getByRole("tab", { name: ASSIGNED }).click();
  1125 |   await expect(page.locator(TITLES)).toHaveText([
  1126 |     "Ship the sheet",
  1127 |     "Book the parity run",
  1128 |   ]);
  1129 |   await clearSort(page);
  1130 |   await expect(page.locator(TITLES)).toHaveText([
  1131 |     "Book the parity run",
  1132 |     "Ship the sheet",
  1133 |   ]);
  1134 |   await expect(page.locator(HEADERS)).toContainText([
  1135 |     "Todo",
  1136 |     "Due date",
  1137 |     "Assignee",
  1138 |   ]);
  1139 |   await expect(
  1140 |     page.locator(HEADERS).filter({ hasText: "Message" })
  1141 |   ).toHaveCount(0);
  1142 |   await page.getByRole("tab", { name: COMPLETED_1 }).click();
  1143 |   await expect(page.locator(TITLES)).toHaveText(["Write the parity report"]);
  1144 | });
  1145 | 
  1146 | test("F filters through three-part chips and ⇧D shows or hides properties", async ({
  1147 |   page,
  1148 | }) => {
  1149 |   await openList(page);
  1150 |   await page.keyboard.press("f");
  1151 |   const search = page.getByRole("textbox", { name: "Filter…" });
> 1152 |   await expect(search).toBeFocused();
       |                        ^ Error: expect(locator).toBeFocused() failed
  1153 |   await page.keyboard.type("zzz");
  1154 |   await expect(page.getByText("No matching fields or values")).toBeVisible();
  1155 |   await search.fill("due");
  1156 |   await expect(
  1157 |     page.locator('[data-design="todo-filter-menu"] [role^="menuitem"]')
  1158 |   ).toHaveText(["Due date"]);
  1159 |   await search.fill("");
  1160 |   await page.getByRole("menuitem", { name: "Due date" }).click();
  1161 |   await page.getByRole("menuitem", { name: "is empty" }).click();
  1162 |   await expect(
  1163 |     page.getByRole("group", { name: "Due date is empty" })
  1164 |   ).toBeVisible();
  1165 |   await expect(page.locator(TITLES)).toHaveText(["Book the parity run"]);
  1166 | 
  1167 |   await page
  1168 |     .getByRole("button", { name: "Due date operator, is empty" })
  1169 |     .click();
  1170 |   await page.getByRole("menuitemcheckbox", { name: "is not empty" }).click();
  1171 |   await expect(page.locator(TITLES)).toHaveText(["Ship the sheet"]);
  1172 |   await page
  1173 |     .getByRole("button", { name: "Remove Due date is not empty" })
  1174 |     .click();
  1175 |   await expect(page.locator('[data-design="todo-chip"]')).toHaveCount(0);
  1176 |   await expect(page.locator(TITLES)).toHaveCount(2);
  1177 | 
  1178 |   await page.keyboard.press("Shift+D");
  1179 |   const message = page.getByRole("button", { name: "Message", exact: true });
  1180 |   await expect(message).toHaveAttribute("aria-pressed", "true");
  1181 |   await message.click();
  1182 |   await expect(
  1183 |     page.locator(HEADERS).filter({ hasText: "Message" })
  1184 |   ).toHaveCount(0);
  1185 |   await message.click();
  1186 |   await expect(
  1187 |     page.locator(HEADERS).filter({ hasText: "Message" })
  1188 |   ).toHaveCount(1);
  1189 |   await page.keyboard.press("Escape");
  1190 | });
  1191 | 
  1192 | test("Display switches to the List layout and groups by due window", async ({
  1193 |   page,
  1194 | }, info) => {
  1195 |   await openList(page);
  1196 |   await page.getByRole("button", { name: "Display" }).click();
  1197 |   await page.getByRole("button", { name: "List", exact: true }).click();
  1198 |   await page.getByRole("button", { name: "Grouping, No grouping" }).click();
  1199 |   await page.getByRole("menuitemcheckbox", { name: "Due window" }).click();
  1200 |   const menu = page.locator('[data-design="todo-display-menu"]');
  1201 |   await expect(async () => {
  1202 |     await page.keyboard.press("Escape");
  1203 |     await expect(menu).toBeHidden({ timeout: 500 });
  1204 |   }).toPass();
  1205 |   await expect(page.locator(HEADERS).first()).toBeHidden();
  1206 |   const groups = page.locator('[data-design="todo-group"]');
  1207 |   await expect(groups).toHaveText([OVERDUE_1, LATER_1]);
  1208 |   await expect(page.locator('[data-design="todo-group-add"]')).toHaveCount(0);
  1209 |   await expect(page.locator(TITLES)).toHaveText([
  1210 |     "Ship the sheet",
  1211 |     "Book the parity run",
  1212 |   ]);
  1213 |   for (const colorScheme of ["light", "dark"] as const) {
  1214 |     await page.emulateMedia({ colorScheme });
  1215 |     await page.screenshot({
  1216 |       path: info.outputPath(`list-due-window-${colorScheme}.png`),
  1217 |     });
  1218 |   }
  1219 |   await page.reload();
  1220 |   await expect(page.locator(TITLES)).toHaveCount(2);
  1221 |   await expect(page.locator(HEADERS).first()).toBeHidden();
  1222 |   await page.getByRole("button", { name: "Display" }).click();
  1223 |   await page.getByRole("button", { name: "Table", exact: true }).click();
  1224 |   await page.keyboard.press("Escape");
  1225 |   await expect(page.locator(HEADERS).first()).toBeVisible();
  1226 | });
  1227 | 
  1228 | test("an in-place rename writes the title to Slack", async ({ page }) => {
  1229 |   await openList(page);
  1230 |   const [, itemId = ""] = list.itemIds;
  1231 |   await row(page, "Book the parity run").hover();
  1232 |   await row(page, "Book the parity run")
  1233 |     .getByRole("button", { name: "Rename" })
  1234 |     .click();
  1235 |   await page.keyboard.press("ControlOrMeta+A");
  1236 |   await page.keyboard.type("Book the parity run for Friday");
  1237 |   await page.keyboard.press("Enter");
  1238 |   await expect(row(page, "Book the parity run for Friday")).toBeVisible();
  1239 |   await expect(async () => {
  1240 |     expect(JSON.stringify(await cellsOf(itemId))).toContain(
  1241 |       "Book the parity run for Friday"
  1242 |     );
  1243 |   }).toPass({ timeout: SYNC_TIMEOUT_MS });
  1244 | });
  1245 | 
  1246 | test("New item creates the title, due date and message in one Slack write", async ({
  1247 |   page,
  1248 | }) => {
  1249 |   await openList(page, launch.id);
  1250 |   await page.locator('[data-design="todo-new-item"]').click();
  1251 |   const dialog = page.getByRole("dialog", { name: "New item" });
  1252 |   await dialog.getByRole("textbox", { name: "Item title" }).fill("Draft kept");
```