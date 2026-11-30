import { type Browser, expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { stackQuery } from "../support";

export interface SeededList {
  readonly id: string;
  readonly itemIds: readonly string[];
}

export interface SharedSeed {
  readonly list: SeededList;
  readonly secret: SeededList;
  readonly team: string;
}

export const LIST_TITLE = "Launch todo";
export const SECRET_TITLE = "Layoff plan";
export const ITEMS = [
  "Ship the shared page",
  "Book the parity run",
  "Write the launch note",
] as const;
export const SECRET_ITEM = "Tell the team on Friday";
export const ROW = '[data-design="todo-row"]';
export const NOINDEX = "noindex, nofollow";
export const THEMES = ["light", "dark"] as const;
export const SHOTS = process.env.SHARED_PAGES_SHOTS;

const PASSWORD = "correct-horse-battery-staple";

const TODO_SCHEMA = [
  { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
  { id: "Col1", name: "Done", type: "todo_completed" },
  { id: "Col2", name: "Assignee", type: "todo_assignee" },
];

type ListCells = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

const baseUrl = () => {
  const { baseURL } = test.info().project.use;
  return baseURL ?? "";
};

const originHeader = () => ({ origin: new URL(baseUrl()).origin });

export const doneInSlack = async (listId: string, itemId: string) => {
  const cells = await slackControl<ListCells | null>(
    `/list-item?list=${listId}&item=${itemId}`
  );
  return cells?.Col1?.checkbox === true;
};

export const resolved = async (page: Page, id: string) => {
  const response = await page.request.get(`/v1/shared/objects/${id}`);
  return { status: response.status(), body: await response.text() };
};

const importAll = async (page: Page, workspaceId: string) => {
  const status = await page.evaluate(
    async (id) =>
      (
        await fetch(`/v1/chat/workspaces/${id}/import`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        })
      ).status,
    workspaceId
  );
  expect(status).toBeLessThan(300);
};

const tagOf = async (page: Page, id: string) => {
  const response = await page.request.get(`/v1/shared/objects/${id}`);
  const shared: { readonly _tag?: string } = response.ok()
    ? await response.json()
    : {};
  return shared._tag;
};

const snapshotRows = async (page: Page, list: SeededList) => {
  const [first = ""] = list.itemIds;
  const touched = await page.request.patch(
    `/v1/shared/lists/${list.id}/items/${first}`,
    { data: { fieldId: "Col1", value: { _tag: "Checkbox", checked: false } } }
  );
  expect(touched.status(), await touched.text()).toBe(200);
  await expect
    .poll(() => tagOf(page, `tsk_${list.id}.${first}`), {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe("Item");
};

export const listOf = (
  title: string,
  items: readonly string[],
  done: readonly string[] = []
) =>
  slackControl<SeededList>("/list", {
    title,
    user: SLACK.bob,
    schema: TODO_SCHEMA,
    items: items.map((text) => ({
      fields: {
        Col0: { text },
        Col1: { checkbox: done.includes(text) },
        Col2: { user: [SLACK.alice] },
      },
    })),
  });

export const hostList = async (
  channel: string,
  name: string,
  kind: "public_channel" | "private_channel",
  list: SeededList,
  label: string
) => {
  await slackControl("/conversation", {
    id: channel,
    kind,
    name,
    members: [SLACK.alice, SLACK.bob],
    tabs: [{ type: "list", fileId: list.id, label }],
  });
  await slackControl("/share", {
    channel,
    fileId: list.id,
    user: SLACK.bob,
  });
};

export const seedShared = async (
  browser: Browser,
  slug: string,
  extra: (team: string) => Promise<void> = async () => undefined
): Promise<SharedSeed> => {
  await disconnectSlack(browser);
  await prepareChat(browser);
  const upper = slug.toUpperCase();
  const team = `C0${upper}TEAM`;
  const list = await listOf(LIST_TITLE, ITEMS, [ITEMS[2]]);
  const secret = await listOf(SECRET_TITLE, [SECRET_ITEM]);
  await hostList(team, `${slug}-team`, "public_channel", list, "Todo");
  await hostList(
    `C0${upper}PRIV`,
    `${slug}-launch`,
    "private_channel",
    secret,
    "Plan"
  );
  await extra(team);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  await importAll(page, await slackWorkspaceId(page));
  for (const seeded of [list, secret]) {
    await expect
      .poll(() => tagOf(page, `lst_${seeded.id}`), { timeout: SYNC_TIMEOUT_MS })
      .toBe("List");
    await snapshotRows(page, seeded);
  }
  await context.close();
  return { list, secret, team };
};

export const signedOutPage = async (browser: Browser) => {
  const context = await browser.newContext({
    baseURL: baseUrl(),
    storageState: { cookies: [], origins: [] },
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  });
  return context.newPage();
};

const signUp = async (page: Page, email: string, name: string) => {
  const signedUp = await page.request.post("/api/auth/sign-up/email", {
    headers: originHeader(),
    data: { email, password: PASSWORD, name },
  });
  expect(signedUp.status(), await signedUp.text()).toBe(200);
};

export const outsider = async (browser: Browser, label: string) => {
  const page = await signedOutPage(browser);
  const email = `${label}.${Date.now()}@mintlify.test`;
  await signUp(page, email, "Lena Park");
  return { email, page };
};

export const teammate = async (browser: Browser, label: string) => {
  const email = `${label}.${Date.now()}@avazal.test`;
  const owner = await browser.newContext({
    baseURL: baseUrl(),
    storageState: CHAT_STATE,
  });
  const invited = await owner.request.post(
    "/api/auth/organization/invite-member",
    { headers: originHeader(), data: { email, role: "member" } }
  );
  expect(invited.status(), await invited.text()).toBe(200);
  const { id }: { readonly id: string } = await invited.json();
  await owner.close();
  const page = await signedOutPage(browser);
  await signUp(page, email, "Maya Reed");
  await stackQuery(`UPDATE "user" SET email_verified = true WHERE email = $1`, [
    email,
  ]);
  await page.request.get("/api/auth/get-session?disableCookieCache=true");
  const accepted = await page.request.post(
    "/api/auth/organization/accept-invitation",
    { headers: originHeader(), data: { invitationId: id } }
  );
  expect(accepted.status(), await accepted.text()).toBe(200);
  return { email, page };
};

export const themed = async (page: Page, theme: (typeof THEMES)[number]) => {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript((value) => {
    localStorage.setItem("theme", value);
  }, theme);
};

export const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOTS}/${name}.png` });
