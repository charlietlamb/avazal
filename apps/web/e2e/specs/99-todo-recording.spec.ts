import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import { recordShifts } from "../layout-shift";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}
interface Posted {
  readonly channel: string;
  readonly ts: string;
}
interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

const OUT = process.env.REC_OUT ?? "/tmp/verify/rec";
const ROW = '[data-design="todo-row"]';
const CARD = '[data-pane-card]:not([data-pane-card="main"])';
const TITLES = [
  "Ship the onboarding checklist",
  "Book the parity run",
  "Write the parity report",
  "Review the pricing page copy",
  "Fix the flaky sync retry",
  "Draft the launch email",
  "Audit Slack scopes",
  "Plan the Q1 roadmap review",
];
const SCHEMA = [
  { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
  { id: "Col2", name: "Assignee", type: "todo_assignee" },
  { id: "Col3", name: "Due date", type: "todo_due_date" },
  { id: "Col4", name: "Message", type: "message" },
];
const COMMENTS = [
  "Picked this up this morning",
  "Linked the doc with the details",
  "Blocked on the review, nudging now",
  "Looks good to me, ship it",
];

const permalink = (posted: Posted) =>
  `https://fake.slack.com/archives/${posted.channel}/p${posted.ts.replace(".", "")}`;

const timeline: string[] = [];
const started = Date.now();
const mark = (label: string) => {
  timeline.push(`${((Date.now() - started) / 1000).toFixed(2)}s ${label}`);
};

const armPaint = (page: Page) =>
  page.evaluate((card) => {
    const store = window as unknown as { paint?: number };
    store.paint = undefined;
    const before = document.querySelector(
      `${card} [data-design="todo-pane-title"]`
    )?.textContent;
    let at = performance.now();
    const start = () => {
      at = performance.now();
    };
    document.addEventListener("pointerdown", start, {
      capture: true,
      once: true,
    });
    document.addEventListener("keydown", start, { capture: true, once: true });
    const watch = () => {
      const now = document.querySelector(
        `${card} [data-design="todo-pane-title"]`
      )?.textContent;
      if (now !== undefined && now !== before) {
        store.paint = performance.now() - at;
        return;
      }
      if (performance.now() - at < 3000) {
        requestAnimationFrame(watch);
      }
    };
    requestAnimationFrame(watch);
  }, CARD);

const paintOf = async (page: Page, label: string) => {
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { paint?: number }).paint)
    )
    .toBeDefined();
  const ms = await page.evaluate(
    () => (window as unknown as { paint?: number }).paint ?? -1
  );
  await page.waitForTimeout(100);
  const focused = await page.evaluate(() => {
    const active = document.activeElement;
    return active instanceof HTMLElement
      ? `${active.tagName.toLowerCase()}[data-cell=${active.dataset.cell ?? ""}]`
      : "none";
  });
  mark(
    `${label}: pane title painted ${Math.round(ms)}ms after input; focus ${focused}`
  );
};

const titleCell = (page: Page, title: string) =>
  page
    .locator(`[data-pane-card="main"] ${ROW}`)
    .filter({ hasText: title })
    .locator('[data-design="todo-title"] button[data-cell]');

const paneTitle = (page: Page) =>
  page.locator(`${CARD} [data-design="todo-pane-title"]`);

let workspaceId = "";
let generalId = "";
let list: SeededList = { id: "", itemIds: [] };

test.use({
  storageState: CHAT_STATE,
  video: { mode: "on", size: { width: 1440, height: 1000 } },
});
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000);
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/channels", { count: 32 });
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  await page.evaluate(
    (id) =>
      fetch(`/v1/chat/workspaces/${id}/import`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "all" }),
      }),
    workspaceId
  );
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    generalId =
      sidebar.rows.find(
        (entry) => entry.conversation.externalId === SLACK.general
      )?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const posted = await slackControl<Posted>("/post", {
    channel: SLACK.general,
    text: "Can someone own the launch checklist before Friday?",
    user: SLACK.alice,
  });
  const filler = Array.from(
    { length: 52 },
    (_, index) => `Backlog item ${index + 1}`
  );
  list = await slackControl<SeededList>("/list", {
    title: "Todo",
    user: SLACK.bob,
    schema: SCHEMA,
    items: [...TITLES, ...filler].map((text, index) => ({
      fields: {
        Col0: { text },
        Col1: { checkbox: index >= TITLES.length && index % 5 === 4 },
        Col2: { user: [index % 2 === 0 ? SLACK.alice : SLACK.bob] },
        Col3: {
          date: [`2026-11-${String(20 + (index % 9)).padStart(2, "0")}`],
        },
        Col4: { message: [{ value: permalink(posted) }] },
      },
      comments:
        index < TITLES.length
          ? COMMENTS.slice(0, 1 + (index % COMMENTS.length)).map(
              (text, at) => ({
                user: at % 2 === 0 ? SLACK.bob : SLACK.alice,
                text,
              })
            )
          : [],
    })),
  });
  let source = await page.request.get(
    `/v1/chat/conversations/${generalId}/lists/${list.id}`
  );
  await expect(async () => {
    source = await page.request.get(
      `/v1/chat/conversations/${generalId}/lists/${list.id}`
    );
    expect(source.ok()).toBe(true);
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  const data: {
    readonly tasks: readonly { readonly id: string; readonly work?: { readonly id: string } }[];
  } = await source.json();
  for (const [index, name] of [
    [0, "Onboarding checklist spec"],
    [1, "Parity run plan"],
  ] as const) {
    const work = data.tasks.find((task) => task.id === list.itemIds[index])?.work;
    console.log(`SEED source ${source.status()} tasks ${data.tasks?.length} work ${work?.id}`);
    if (work) {
      const created = await page.request.post("/v1/documents", {
        data: { kind: "file", name, parentId: null },
      });
      const document: { readonly id: string } = await created.json();
      await page.request.post(`/v1/work/items/${work.id}/documents`, {
        data: { conversationId: generalId, documentId: document.id },
      });
    }
  }
  await context.close();
  await slackControl("/latency", { apiMs: 350, fileMs: 500 });
});

test.afterAll(async ({ browser }) => {
  await slackControl("/latency", { apiMs: 0, fileMs: 0 });
  await disconnectSlack(browser);
  console.log(`TIMELINE\n${timeline.join("\n")}`);
});

test("record the Todo item flow", async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on("console", (entry) => {
    if (entry.type() === "error") {
      errors.push(entry.text());
    }
  });
  await recordShifts(page);
  await page.goto(`/chat?workspace=${workspaceId}&conversation=${generalId}`);
  await expect(page.locator("main, body").first()).toBeVisible();
  await page.waitForTimeout(1200);
  mark("open the Todo sheet");
  await page.goto(
    `/chat?workspace=${workspaceId}&conversation=${generalId}&panel=list:${list.id}`
  );
  await expect(titleCell(page, TITLES[0] ?? "")).toBeVisible({
    timeout: SYNC_TIMEOUT_MS,
  });
  mark("Todo sheet visible");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/01-sheet.png` });

  for (const [index, title] of TITLES.slice(0, 3).entries()) {
    await titleCell(page, title).hover();
    await page.waitForTimeout(250);
    await armPaint(page);
    await titleCell(page, title).click();
    await paintOf(page, `click "${title}"`);
    await expect(paneTitle(page)).toContainText(title);
    await page.waitForTimeout(1400);
    await page.screenshot({
      path: `${OUT}/0${2 + index}-click-${index + 1}.png`,
    });
  }

  let current = TITLES[2] ?? "";
  await titleCell(page, current).focus();
  for (const [step, key] of [
    [3, "j"],
    [4, "ArrowDown"],
    [5, "j"],
    [4, "k"],
  ] as const) {
    if (process.env.REFOCUS) {
      await titleCell(page, current).focus();
    }
    await page.keyboard.press(key);
    await page.waitForTimeout(300);
    await armPaint(page);
    await page.keyboard.press("Enter");
    const title = TITLES[step] ?? "";
    current = title;
    await paintOf(page, `${key} + Enter → "${title}"`);
    await expect(paneTitle(page)).toContainText(title);
    await page.waitForTimeout(1300);
  }
  await page.screenshot({ path: `${OUT}/05-keyboard.png` });

  const header = page.locator(`${CARD} [data-design="todo-pane-header"]`);
  for (const name of ["Previous item", "Previous item", "Next item"]) {
    await armPaint(page);
    await header.getByRole("button", { name }).click();
    await paintOf(page, `pane header "${name}"`);
    await page.waitForTimeout(1100);
  }

  await armPaint(page);
  await titleCell(page, TITLES[0] ?? "").click();
  await paintOf(page, `switch to "${TITLES[0]}" while pane open`);
  const pane = page.locator(CARD);
  await expect(pane.getByText(COMMENTS[0] ?? "")).toBeVisible({
    timeout: 10_000,
  });
  mark("comments filled in");
  await expect(pane.getByText("Onboarding checklist spec")).toBeVisible({
    timeout: 10_000,
  });
  mark("documents filled in");
  await expect(
    pane.getByRole("button", { name: "Link branch or PR" })
  ).toBeVisible({ timeout: 10_000 });
  mark("GitHub section filled in");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/06-filled.png` });

  await header.getByRole("button", { name: "Close pane" }).click();
  await expect(page.locator(CARD)).toHaveCount(0);
  mark("pane closed");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/07-closed.png` });

  await armPaint(page);
  await titleCell(page, TITLES[1] ?? "").click();
  await paintOf(page, `reopen "${TITLES[1]}"`);
  await expect(paneTitle(page)).toContainText(TITLES[1] ?? "");
  await expect(page.locator(CARD).getByText("Parity run plan")).toBeVisible({
    timeout: 10_000,
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/08-reopened.png` });

  const shifts = await page.evaluate(
    () =>
      (
        window as unknown as {
          __shifts?: {
            value: number;
            hadRecentInput: boolean;
            sources: { node: string }[];
          }[];
        }
      ).__shifts ?? []
  );
  const unexpected = shifts.filter((shift) => !shift.hadRecentInput);
  mark(
    `layout shift without input: ${unexpected.reduce((sum, shift) => sum + shift.value, 0).toFixed(4)} (${unexpected.length} entries)`
  );
  for (const shift of unexpected) {
    mark(
      `  shift ${shift.value.toFixed(4)} ${shift.sources.map((source) => source.node).join(" | ")}`
    );
  }
  mark(`browser errors: ${errors.length}`);
  for (const error of errors.slice(0, 10)) {
    mark(`  ${error.slice(0, 200)}`);
  }
});
