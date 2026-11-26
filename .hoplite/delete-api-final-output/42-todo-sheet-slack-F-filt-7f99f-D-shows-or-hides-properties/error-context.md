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
    - /url: /chat?conversation=chcv_8fvw92sygpem5v0zkq9x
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
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&view=drafts
  - listitem:
    - link "Later":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&view=later
  - listitem:
    - link "Threads":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&tab=threads
- heading "Channels" [level=3]:
  - button "Channels" [expanded]
- button "Add channels"
- list:
  - listitem:
    - link "general 1":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mtqxrn2bxyj3aeva0qzd
  - listitem:
    - link "secret":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_v2yqt3kmp5svrnwtwmq5
  - listitem:
    - link "team-1":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_xpzf8tthqmashdgwydjp
  - listitem:
    - link "team-10":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_xeqqjcr2b8k6rezfh6th
  - listitem:
    - link "team-11":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_ytzyggf19xjbbvppx6nm
  - listitem:
    - link "team-12":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_kbrcdmzjy0gv7dkkvd5p
  - listitem:
    - link "team-13":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_wkpshjxy3wrdbh4h5p9k
  - listitem:
    - link "team-14":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_w5f8b9jfhrwy5j3dx742
  - listitem:
    - link "team-15":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_hqsvca0t7jxveqpbpnm2
  - listitem:
    - link "team-16":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_cjm9pw5z5ag4aztrw3xq
  - listitem:
    - link "team-17":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_sa1svvcx11kyak119vjd
  - listitem:
    - link "team-18":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_a056jejmgpjb27z9akz3
  - listitem:
    - link "team-19":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_sdjn1w588gmd9dt0ta8r
  - listitem:
    - link "team-2":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_qmsw83d7xb0hhj4083t7
  - listitem:
    - link "team-20":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_eh885pvjhpcp8he7qzgf
  - listitem:
    - link "team-21":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_hvgt3sgcd8q17j1syz6d
  - listitem:
    - link "team-22":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_dt713b916xrr9aw8t6k9
  - listitem:
    - link "team-23":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_rgn570qaywd6e7n253ra
  - listitem:
    - link "team-24":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_s5sqg8b5hwe811cqphrn
  - listitem:
    - link "team-25":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_7x6e41rg6xs3vy23j74m
  - listitem:
    - link "team-26":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mt75rgqy0vn7x7v6yr20
  - listitem:
    - link "team-27":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mc4qcznanv8gn7vary2z
  - listitem:
    - link "team-28":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_s6tpgamvy5vy72rnhx7z
  - listitem:
    - link "team-29":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_pbgyyzb5mqk03b74s2vp
  - listitem:
    - link "team-3":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_m3qy71bknea1k0hq146n
  - listitem:
    - link "team-30":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_a08zccv4nf7n3bj2q6tb
  - listitem:
    - link "team-31":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_cvzyxvqpb7hzrsgfpvxd
  - listitem:
    - link "team-32":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_x13ks9fv6pbyd1p7vxx1
  - listitem:
    - link "team-4":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_h3466ae4122w1x8cedfj
  - listitem:
    - link "team-5":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_xn9fc4f0wxxrzpbt8x02
  - listitem:
    - link "team-6":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_qm23tyrfyrchmybpb1pk
  - listitem:
    - link "team-7":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_fa5mr3tbc758ag52rtwa
  - listitem:
    - link "team-8":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_cf25dz989dryvx9ttnkm
  - listitem:
    - link "team-9":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_vpa29xcgg7p8cccp3x7x
- heading "External connections" [level=3]:
  - button "External connections" [expanded]
- list:
  - listitem:
    - link "acme-partner":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_vwvdpp78f9v3x9fmt9tg
- heading "Direct messages" [level=3]:
  - button "Direct messages" [expanded]
- list:
  - listitem:
    - link "B Bob Baker Control J":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_y7heen205a530kgtafeb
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
          - /url: /chat?conversation=chcv_mtqxrn2bxyj3aeva0qzd&workspace=chws_sry540a3ry2z8t8k4vc9
        - button "Close general"
    - button "New tab"
- main:
  - text: general Company-wide announcements
  - link "2 members":
    - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mtqxrn2bxyj3aeva0qzd&panel=list%3AF0LIST000017&details=members
    - text: A B 2
  - link "Notifications":
    - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mtqxrn2bxyj3aeva0qzd&panel=list%3AF0LIST000017&prefs=notifications
  - 'button "Open #general in Slack"'
  - button "More"
  - navigation "Conversation tabs":
    - link "Messages":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mtqxrn2bxyj3aeva0qzd
    - link "Files":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mtqxrn2bxyj3aeva0qzd&panel=files
    - link "Launch":
      - /url: /chat?workspace=chws_sry540a3ry2z8t8k4vc9&conversation=chcv_mtqxrn2bxyj3aeva0qzd&panel=list%3AF0LIST000012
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
      - row "Mark done Ship the sheet A Alice Archer Overdue Nov 20 general":
        - gridcell "Mark done Ship the sheet":
          - button "Mark done"
          - button "Ship the sheet"
        - gridcell "A Alice Archer":
          - button "A Alice Archer"
        - gridcell "Overdue Nov 20":
          - button "Overdue Nov 20":
            - img "Overdue"
            - text: Nov 20
        - gridcell "general":
          - button "general"
        - gridcell
      - row "Mark done Book the parity run A Alice Archer Set date Add link":
        - gridcell "Mark done Book the parity run":
          - button "Mark done"
          - button "Book the parity run"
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
  1150 |   await page.locator(TITLES).first().focus();
  1151 |   await page.keyboard.press("f");
  1152 |   const search = page.getByRole("textbox", { name: "Filter…" });
> 1153 |   await expect(search).toBeFocused();
       |                        ^ Error: expect(locator).toBeFocused() failed
  1154 |   await page.keyboard.type("zzz");
  1155 |   await expect(page.getByText("No matching fields or values")).toBeVisible();
  1156 |   await search.fill("due");
  1157 |   await expect(
  1158 |     page.locator('[data-design="todo-filter-menu"] [role^="menuitem"]')
  1159 |   ).toHaveText(["Due date"]);
  1160 |   await search.fill("");
  1161 |   await page.getByRole("menuitem", { name: "Due date" }).click();
  1162 |   await page.getByRole("menuitem", { name: "is empty" }).click();
  1163 |   await expect(
  1164 |     page.getByRole("group", { name: "Due date is empty" })
  1165 |   ).toBeVisible();
  1166 |   await expect(page.locator(TITLES)).toHaveText(["Book the parity run"]);
  1167 | 
  1168 |   await page
  1169 |     .getByRole("button", { name: "Due date operator, is empty" })
  1170 |     .click();
  1171 |   await page.getByRole("menuitemcheckbox", { name: "is not empty" }).click();
  1172 |   await expect(page.locator(TITLES)).toHaveText(["Ship the sheet"]);
  1173 |   await page
  1174 |     .getByRole("button", { name: "Remove Due date is not empty" })
  1175 |     .click();
  1176 |   await expect(page.locator('[data-design="todo-chip"]')).toHaveCount(0);
  1177 |   await expect(page.locator(TITLES)).toHaveCount(2);
  1178 | 
  1179 |   await page.keyboard.press("Shift+D");
  1180 |   const message = page.getByRole("button", { name: "Message", exact: true });
  1181 |   await expect(message).toHaveAttribute("aria-pressed", "true");
  1182 |   await message.click();
  1183 |   await expect(
  1184 |     page.locator(HEADERS).filter({ hasText: "Message" })
  1185 |   ).toHaveCount(0);
  1186 |   await message.click();
  1187 |   await expect(
  1188 |     page.locator(HEADERS).filter({ hasText: "Message" })
  1189 |   ).toHaveCount(1);
  1190 |   await page.keyboard.press("Escape");
  1191 | });
  1192 | 
  1193 | test("Display switches to the List layout and groups by due window", async ({
  1194 |   page,
  1195 | }, info) => {
  1196 |   await openList(page);
  1197 |   await page.getByRole("button", { name: "Display" }).click();
  1198 |   await page.getByRole("button", { name: "List", exact: true }).click();
  1199 |   await page.getByRole("button", { name: "Grouping, No grouping" }).click();
  1200 |   await page.getByRole("menuitemcheckbox", { name: "Due window" }).click();
  1201 |   const menu = page.locator('[data-design="todo-display-menu"]');
  1202 |   await expect(async () => {
  1203 |     await page.keyboard.press("Escape");
  1204 |     await expect(menu).toBeHidden({ timeout: 500 });
  1205 |   }).toPass();
  1206 |   await expect(page.locator(HEADERS).first()).toBeHidden();
  1207 |   const groups = page.locator('[data-design="todo-group"]');
  1208 |   await expect(groups).toHaveText([OVERDUE_1, LATER_1]);
  1209 |   await expect(page.locator('[data-design="todo-group-add"]')).toHaveCount(0);
  1210 |   await expect(page.locator(TITLES)).toHaveText([
  1211 |     "Ship the sheet",
  1212 |     "Book the parity run",
  1213 |   ]);
  1214 |   for (const colorScheme of ["light", "dark"] as const) {
  1215 |     await page.emulateMedia({ colorScheme });
  1216 |     await page.screenshot({
  1217 |       path: info.outputPath(`list-due-window-${colorScheme}.png`),
  1218 |     });
  1219 |   }
  1220 |   await page.reload();
  1221 |   await expect(page.locator(TITLES)).toHaveCount(2);
  1222 |   await expect(page.locator(HEADERS).first()).toBeHidden();
  1223 |   await page.getByRole("button", { name: "Display" }).click();
  1224 |   await page.getByRole("button", { name: "Table", exact: true }).click();
  1225 |   await page.keyboard.press("Escape");
  1226 |   await expect(page.locator(HEADERS).first()).toBeVisible();
  1227 | });
  1228 | 
  1229 | test("an in-place rename writes the title to Slack", async ({ page }) => {
  1230 |   await openList(page);
  1231 |   const [, itemId = ""] = list.itemIds;
  1232 |   await row(page, "Book the parity run").hover();
  1233 |   await row(page, "Book the parity run")
  1234 |     .getByRole("button", { name: "Rename" })
  1235 |     .click();
  1236 |   await page.keyboard.press("ControlOrMeta+A");
  1237 |   await page.keyboard.type("Book the parity run for Friday");
  1238 |   await page.keyboard.press("Enter");
  1239 |   await expect(row(page, "Book the parity run for Friday")).toBeVisible();
  1240 |   await expect(async () => {
  1241 |     expect(JSON.stringify(await cellsOf(itemId))).toContain(
  1242 |       "Book the parity run for Friday"
  1243 |     );
  1244 |   }).toPass({ timeout: SYNC_TIMEOUT_MS });
  1245 | });
  1246 | 
  1247 | test("New item creates the title, due date and message in one Slack write", async ({
  1248 |   page,
  1249 | }) => {
  1250 |   await openList(page, launch.id);
  1251 |   await page.locator('[data-design="todo-new-item"]').click();
  1252 |   const dialog = page.getByRole("dialog", { name: "New item" });
  1253 |   await dialog.getByRole("textbox", { name: "Item title" }).fill("Draft kept");
```