# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: 45-todo-message-picker.spec.ts >> persists a pasted bare reply permalink and resolves the reply after reload
- Location: apps/web/e2e/specs/45-todo-message-picker.spec.ts:271:1

# Error details

```
Error: expect(locator).toBeEditable() failed

Locator:  getByRole('combobox', { name: 'Search messages or paste a Slack link' })
Expected: editable
Received: disabled
Timeout:  10000ms

Call log:
  - Expect "toBeEditable" getByRole('combobox', { name: 'Search messages or paste a Slack link' }) with timeout 10000ms
  - waiting for getByRole('combobox', { name: 'Search messages or paste a Slack link' })
    24 × locator resolved to <input disabled value="" type="text" role="combobox" data-disabled="" autocorrect="off" data-list-empty="" autocomplete="off" spellcheck="false" id="base-ui-_r_6f_" autocapitalize="none" aria-expanded="false" aria-haspopup="listbox" aria-autocomplete="list" aria-label="Search messages or paste a Slack link" placeholder="Search messages or paste a Slack link" class="h-8 w-full min-w-0 rounded-control bg-transparent px-2 text-ink text-label outline-none ring-1 ring-border ring-inset placeholder:text-in…/>
       - unexpected value "disabled"

```

```yaml
- combobox "Search messages or paste a Slack link" [disabled]
```

# Test source

```ts
  188 |     if (
  189 |       new URL(route.request().url()).searchParams.get("q") === "oldpickerquery"
  190 |     ) {
  191 |       await new Promise((resolve) => setTimeout(resolve, 700));
  192 |     }
  193 |     await route.continue();
  194 |   });
  195 |   await input.fill("oldpickerquery");
  196 |   await page.waitForTimeout(220);
  197 |   await input.fill(QUERY);
  198 |   await expect(
  199 |     page.getByRole("option").filter({ hasText: REMOTE })
  200 |   ).toBeVisible();
  201 |   await page.waitForTimeout(800);
  202 |   await expect(
  203 |     page.getByRole("option").filter({ hasText: REMOTE })
  204 |   ).toBeVisible();
  205 |   await page.unroute("**/v1/chat/search?**");
  206 |   await page.route("**/v1/chat/search?**", (route) =>
  207 |     route.fulfill({ status: 503, body: "unavailable" })
  208 |   );
  209 |   await input.fill("retry picker");
  210 |   await expect(page.locator(POPUP).getByRole("alert")).toBeVisible();
  211 |   await page.unroute("**/v1/chat/search?**");
  212 |   await page
  213 |     .locator(POPUP)
  214 |     .getByRole("button", { name: "Retry search" })
  215 |     .click();
  216 |   await expect(page.locator(POPUP).getByRole("alert")).toHaveCount(0);
  217 | });
  218 | 
  219 | test("resolves an unimported message in a known channel and exits an untouched editor", async ({
  220 |   page,
  221 | }) => {
  222 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  223 |   const late = await slackControl<{ channel: string; ts: string }>("/post", {
  224 |     channel: "C0GENERAL",
  225 |     user: "U0BOB",
  226 |     text: "Picker late message missing from local history",
  227 |     ts: "1700000000.999999",
  228 |   });
  229 |   await page.goto(listUrl());
  230 |   const local = await page.request.get(
  231 |     `/v1/chat/conversations/${fixture.generalId}/messages/${late.ts}/replies`
  232 |   );
  233 |   expect(local.status()).toBe(404);
  234 |   const original = page
  235 |     .locator('[data-design="todo-row"]')
  236 |     .filter({ hasText: "Link a message" });
  237 |   await original.getByRole("button", { name: "Add link", exact: true }).click();
  238 |   const input = page.getByRole("combobox", { name: LABEL });
  239 |   await expect(input).toBeFocused();
  240 |   await input.press("Tab");
  241 |   await expect(input).toHaveCount(0);
  242 |   await page.getByRole("button", { name: "New item" }).first().click();
  243 |   await page
  244 |     .getByRole("textbox", { name: "Item title", exact: true })
  245 |     .fill("Known channel remote message");
  246 |   await input.fill("Picker late");
  247 |   await expect(
  248 |     page.getByRole("option").filter({ hasText: "missing from local history" })
  249 |   ).toBeVisible();
  250 |   await input.press("ArrowDown");
  251 |   await input.press("Enter");
  252 |   await expect(
  253 |     page.getByRole("button", { name: "Remove message", exact: true })
  254 |   ).toBeVisible();
  255 |   await page.getByRole("button", { name: "Create item", exact: true }).click();
  256 |   await page.reload();
  257 |   await page
  258 |     .locator('[data-design="todo-row"]')
  259 |     .filter({ hasText: "Known channel remote message" })
  260 |     .getByRole("button", { name: "Known channel remote message", exact: true })
  261 |     .click();
  262 |   const pane = page.getByRole("complementary", { name: "Item details" });
  263 |   await expect(pane).toContainText(
  264 |     "Picker late message missing from local history"
  265 |   );
  266 |   const linked = pane.locator('[data-design="todo-message-card"]');
  267 |   await expect(linked).toBeVisible();
  268 |   expect(late.channel).toBe("C0GENERAL");
  269 | });
  270 | 
  271 | test("persists a pasted bare reply permalink and resolves the reply after reload", async ({
  272 |   page,
  273 | }) => {
  274 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  275 |   expect(new URL(fixture.replyUrl).searchParams.has("thread_ts")).toBe(false);
  276 |   await page.goto(listUrl());
  277 |   await page.getByRole("button", { name: "New item" }).first().click();
  278 |   await page
  279 |     .getByRole("textbox", { name: "Item title", exact: true })
  280 |     .fill("Bare reply message selection");
  281 |   let searchRequests = 0;
  282 |   page.on("request", (request) => {
  283 |     if (new URL(request.url()).pathname === "/v1/chat/search") {
  284 |       searchRequests += 1;
  285 |     }
  286 |   });
  287 |   const input = page.getByRole("combobox", { name: LABEL });
> 288 |   await expect(input).toBeEditable();
      |                       ^ Error: expect(locator).toBeEditable() failed
  289 |   await input.focus();
  290 |   await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  291 |   await page.evaluate(
  292 |     (url) => navigator.clipboard.writeText(url),
  293 |     fixture.replyUrl
  294 |   );
  295 |   await input.press("ControlOrMeta+V");
  296 |   await expect(input).toHaveValue(fixture.replyUrl);
  297 |   await input.press("Enter");
  298 |   await expect(
  299 |     page.getByRole("button", { name: "Remove message", exact: true })
  300 |   ).toBeVisible();
  301 |   expect(searchRequests).toBe(0);
  302 |   await page.getByRole("button", { name: "Create item", exact: true }).click();
  303 |   await expect(async () => {
  304 |     const response = await page.request.get(
  305 |       `/v1/chat/conversations/${fixture.generalId}/lists/${fixture.listId}`
  306 |     );
  307 |     expect(response.ok()).toBe(true);
  308 |     const { tasks }: { tasks: { values: Record<string, unknown> }[] } =
  309 |       await response.json();
  310 |     const saved = tasks.find(({ values }) =>
  311 |       JSON.stringify(values.Col0).includes("Bare reply message selection")
  312 |     );
  313 |     expect(JSON.stringify(saved?.values)).toContain(fixture.replyUrl);
  314 |   }).toPass({ timeout: 10_000 });
  315 |   await page.reload();
  316 |   await page
  317 |     .locator('[data-design="todo-row"]')
  318 |     .filter({ hasText: "Bare reply message selection" })
  319 |     .getByRole("button", { name: "Bare reply message selection", exact: true })
  320 |     .click();
  321 |   const pane = page.getByRole("complementary", { name: "Item details" });
  322 |   const preview = pane.locator('[data-design="todo-message-card"]');
  323 |   await expect(preview).toContainText(fixture.replyText);
  324 |   await expect(preview).not.toContainText(REMOTE);
  325 | });
  326 | 
  327 | test("rapid typing waits 180ms and a distinguishable late response cannot replace current options", async ({
  328 |   page,
  329 | }) => {
  330 |   await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  331 |   await page.goto(listUrl());
  332 |   const response = await page.request.get(
  333 |     `/v1/chat/search?${new URLSearchParams({
  334 |       workspaceId: fixture.workspaceId,
  335 |       q: QUERY,
  336 |       type: "messages",
  337 |       provider: "always",
  338 |       limit: "20",
  339 |     })}`
  340 |   );
  341 |   expect(response.ok()).toBe(true);
  342 |   const payload: Schema.Schema.Encoded<typeof SearchPage> =
  343 |     await response.json();
  344 |   const hit = payload.remoteMessages?.[0];
  345 |   expect(hit).toBeDefined();
  346 |   if (hit === undefined) {
  347 |     throw new Error("Expected a seeded message search hit");
  348 |   }
  349 |   const result = (text: string) => ({
  350 |     ...payload,
  351 |     more: false,
  352 |     remoteMessages: [
  353 |       {
  354 |         ...hit,
  355 |         content: {
  356 |           blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text }] }],
  357 |         },
  358 |       },
  359 |     ],
  360 |   });
  361 |   const pending = new Map<string, Route>();
  362 |   const queries: string[] = [];
  363 |   await page.route("**/v1/chat/search?**", (route) => {
  364 |     const q = new URL(route.request().url()).searchParams.get("q") ?? "";
  365 |     queries.push(q);
  366 |     pending.set(q, route);
  367 |   });
  368 |   await page.getByRole("button", { name: "New item" }).first().click();
  369 |   const input = page.getByRole("combobox", { name: LABEL });
  370 |   await expect(input).toBeEditable();
  371 |   await input.focus();
  372 |   await page.clock.install();
  373 |   await page.clock.pauseAt(
  374 |     new Date(await page.evaluate(() => Date.now() + 1000))
  375 |   );
  376 |   await input.fill("P");
  377 |   await page.clock.runFor(200);
  378 |   expect(queries).toEqual([]);
  379 |   await input.fill("Pi");
  380 |   await page.clock.runFor(90);
  381 |   await input.fill("Picker old");
  382 |   await page.clock.runFor(179);
  383 |   expect(queries).toEqual([]);
  384 |   await page.clock.runFor(1);
  385 |   await expect.poll(() => queries).toEqual(["Picker old"]);
  386 |   await input.fill("Picker newest");
  387 |   await page.clock.runFor(179);
  388 |   expect(queries).toEqual(["Picker old"]);
```