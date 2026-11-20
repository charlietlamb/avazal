import { expect, type Locator, type Page } from "@playwright/test";
import { type ContentKind, contentOf } from "../fuzz/content";
import { makeRng, type Rng } from "../fuzz/rng";

type Cells = Readonly<Record<string, unknown>> | null;

export interface NewItemFuzzPlan {
  readonly cells: (itemId: string) => Promise<Cells>;
  readonly listId: string;
  readonly messageTs: string;
  readonly messageUrl: string;
  readonly open: () => Promise<void>;
  readonly page: Page;
  readonly seed: number;
  readonly steps: number;
}

interface Draft {
  context: string;
  due: boolean;
  message: boolean;
  title: string;
}

interface Created extends Draft {
  readonly id: string;
  readonly token: string;
}

interface Run {
  readonly created: Created[];
  readonly dialog: Locator;
  draft: Draft;
  readonly errors: string[];
  failures: number;
  readonly log: string[];
  readonly plan: NewItemFuzzPlan;
  posts: number;
  readonly rng: Rng;
  serial: number;
}

const KINDS: readonly (readonly [ContentKind, number])[] = [
  ["short", 5],
  ["unicode", 3],
  ["malformed", 3],
  ["mentions", 1],
];
const BLANKS = ["", " ", "   ", "\n", " \t \n "] as const;
const NOT_MESSAGES = [
  "notion.so/acme",
  "https://fake.slack.com/archives/C0NOPE",
  "https://github.com/acme/app/pull/1",
  "slack message",
] as const;
const NOT_GITHUB = [
  "https://gitlab.com/acme/app/pull/1",
  "github.com/acme",
  "https://github.com/acme/app/issues/3",
] as const;
const CREATE_FAILED = "Couldn’t create the item";
const ARRIVAL_MS = 20_000;
const LINK_OPTION = /^Link /u;
const WHITESPACE = /\s/u;

const blankDraft = (): Draft => ({
  context: "",
  due: false,
  message: false,
  title: "",
});

const itemsUrl = (run: Run) => `**/lists/${run.plan.listId}/items`;
const titleBox = (run: Run) =>
  run.dialog.getByRole("textbox", { name: "Item title" });
const contextBox = (run: Run) =>
  run.dialog.getByRole("textbox", { name: "Context" });
const createButton = (run: Run) =>
  run.dialog.getByRole("button", { name: "Create item" });

const openDialog = async (run: Run) => {
  const { page } = run.plan;
  await (run.rng.chance(0.5)
    ? page.locator('[data-design="todo-new-item"]').click()
    : page.keyboard.press("n"));
  await expect(titleBox(run)).toBeFocused();
};

const checkDialog = async (run: Run) => {
  const { draft } = run;
  await expect(titleBox(run)).toHaveValue(draft.title);
  await expect(contextBox(run)).toHaveValue(draft.context);
  await expect(run.dialog.locator('[data-design="todo-new-link"]')).toHaveCount(
    draft.message ? 1 : 0
  );
  await expect(createButton(run)).toBeEnabled({
    enabled: draft.title.trim() !== "",
  });
  expect(run.errors, "page errors").toEqual([]);
};

const title = async (run: Run) => {
  const blank = run.rng.chance(0.15);
  run.serial += 1;
  const token = `fz${run.plan.seed}x${run.serial}x`;
  const value = blank
    ? run.rng.pick(BLANKS)
    : `${token} ${contentOf(run.rng, run.rng.weighted(KINDS))}`;
  await titleBox(run).fill(value);
  run.draft.title = value;
  return blank ? "blank" : token;
};

const context = async (run: Run) => {
  const value = run.rng.chance(0.3)
    ? ""
    : contentOf(run.rng, run.rng.weighted(KINDS));
  await contextBox(run).fill(value);
  run.draft.context = value;
  return value === "" ? "cleared" : "set";
};

const enterInTitle = async (run: Run) => {
  await titleBox(run).press("End");
  await titleBox(run).press("Enter");
  await expect(contextBox(run)).toBeFocused();
  return "moves to context";
};

const due = async (run: Run) => {
  if (run.draft.due) {
    return "skip: already set";
  }
  await run.dialog.getByRole("button", { name: "Due date" }).click();
  await run.plan.page.getByRole("button", { name: "Tomorrow" }).click();
  run.draft.due = true;
  return "tomorrow";
};

const attachMessage = async (run: Run, url: string) => {
  const { page } = run.plan;
  await run.dialog.getByRole("button", { name: "Attach" }).click();
  await page.getByRole("option", { name: "Link a message" }).click();
  await page
    .getByRole("combobox", { name: "Paste a Slack message link" })
    .fill(url);
};

const message = async (run: Run) => {
  await attachMessage(run, run.plan.messageUrl);
  await run.plan.page
    .getByRole("option", { name: "Link this message" })
    .click();
  run.draft.message = true;
  return "linked";
};

const badMessage = async (run: Run) => {
  const { page } = run.plan;
  const text = run.rng.pick(NOT_MESSAGES);
  await attachMessage(run, text);
  await expect(
    page.getByText("That isn’t a Slack message link.")
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Link this message" })
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(run.dialog).toBeVisible();
  return text;
};

const unlinkMessage = async (run: Run) => {
  if (!run.draft.message) {
    return "skip: no message";
  }
  await run.dialog.getByRole("button", { name: "Remove message" }).click();
  run.draft.message = false;
  return "removed";
};

const badGithub = async (run: Run) => {
  const { page } = run.plan;
  const text = run.rng.pick(NOT_GITHUB);
  await run.dialog.getByRole("button", { name: "Branch or PR" }).click();
  await page
    .getByRole("combobox", { name: "Search or paste a GitHub link" })
    .fill(text);
  await expect(page.getByRole("option", { name: LINK_OPTION })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(
    run.dialog.getByRole("button", { name: "Branch or PR" })
  ).toBeVisible();
  return text;
};

const dismiss = async (run: Run) => {
  await titleBox(run).focus();
  await run.plan.page.keyboard.press("Escape");
  await expect(run.dialog).toHaveCount(0);
  await openDialog(run);
  return "draft kept";
};

const create = async (run: Run) => {
  const { draft, plan } = run;
  if (draft.title.trim() === "") {
    await expect(createButton(run)).toBeDisabled();
    return "blocked: blank title";
  }
  const { page } = plan;
  if (run.rng.chance(0.25)) {
    await page.route(itemsUrl(run), (route) => route.fulfill({ status: 500 }), {
      times: 1,
    });
    await createButton(run).click();
    await expect(run.dialog.getByText(CREATE_FAILED)).toBeVisible();
    await page.unroute(itemsUrl(run));
    run.failures += 1;
    return "failed, draft intact";
  }
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith(`/lists/${plan.listId}/items`)
  );
  const double = run.rng.chance(0.3);
  await (double ? createButton(run).dblclick() : createButton(run).click());
  const response = await saved;
  expect(response.ok()).toBe(true);
  const { id }: { readonly id: string } = await response.json();
  await expect(run.dialog).toHaveCount(0, { timeout: ARRIVAL_MS });
  const token = draft.title.trim().split(WHITESPACE)[0] ?? "";
  run.created.push({ ...draft, id, token });
  run.draft = blankDraft();
  await openDialog(run);
  return `${token} ${id}${double ? " double-click" : ""}`;
};

const ACTIONS: readonly (readonly [
  string,
  (run: Run) => Promise<string>,
  number,
])[] = [
  ["title", title, 6],
  ["context", context, 3],
  ["enter", enterInTitle, 1],
  ["due", due, 2],
  ["message", message, 2],
  ["bad-message", badMessage, 1],
  ["unlink", unlinkMessage, 1],
  ["bad-github", badGithub, 1],
  ["dismiss", dismiss, 2],
  ["create", create, 4],
];

const verify = async (run: Run) => {
  const { page, cells, messageTs } = run.plan;
  expect(run.posts, "one Slack write per created item").toBe(
    run.created.length + run.failures
  );
  await titleBox(run).focus();
  await page.keyboard.press("Escape");
  await expect(run.dialog).toHaveCount(0);
  for (const item of run.created) {
    await expect(
      page.locator('[data-design="todo-row"]').filter({ hasText: item.token }),
      `${item.token} shows once`
    ).toHaveCount(1, { timeout: ARRIVAL_MS });
    await expect(async () => {
      const saved = await cells(item.id);
      expect(JSON.stringify(saved?.Col0)).toContain(item.token);
      expect(saved?.Col3 !== undefined, `${item.token} due`).toBe(item.due);
      expect(
        JSON.stringify(saved?.Col4 ?? "").includes(messageTs.replace(".", "")),
        `${item.token} message`
      ).toBe(item.message);
      expect(saved?.Col5 !== undefined, `${item.token} context`).toBe(
        item.context.trim() !== ""
      );
    }).toPass({ timeout: ARRIVAL_MS });
  }
};

export const runNewItemFuzz = async (plan: NewItemFuzzPlan) => {
  const run: Run = {
    created: [],
    dialog: plan.page.getByRole("dialog", { name: "New item" }),
    draft: blankDraft(),
    errors: [],
    failures: 0,
    log: [],
    plan,
    posts: 0,
    rng: makeRng(plan.seed),
    serial: 0,
  };
  plan.page.on("pageerror", (error) => run.errors.push(error.message));
  plan.page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().endsWith(`/lists/${plan.listId}/items`)
    ) {
      run.posts += 1;
    }
  });
  await plan.open();
  await openDialog(run);
  try {
    for (let step = 0; step < plan.steps; step += 1) {
      const [name, action] = run.rng.weighted(
        ACTIONS.map(([label, act, weight]) => [[label, act] as const, weight])
      );
      run.log.push(`${step} ${name} ${await action(run)}`);
      await checkDialog(run);
    }
    if (run.draft.title.trim() !== "") {
      run.log.push(`final create ${await create(run)}`);
    }
    await verify(run);
  } catch (error) {
    throw new Error(
      `new item fuzz seed ${plan.seed} failed\n${run.log.join("\n")}\n${String(error)}`
    );
  }
  return run.log;
};
