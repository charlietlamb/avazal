import { existsSync } from "node:fs";
import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  message,
  prepareChat,
  sidebarLink,
  threadPane,
} from "./chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "./slack";

export const RECOVER_MS = 45_000;
export const CHAOS_SEED = 72;
const CANVAS_TITLE = "Chaos plan";
const CANVAS_TEXT = "Ship the chaos harness";
const LEFTOVER_ATTACHMENT = /^Remove notes-/;

export interface ChaosRoom {
  readonly channel: string;
  readonly name: string;
  readonly workspaceId: string;
}

export interface HistoryEntry {
  readonly files: number;
  readonly reactions: readonly string[];
  readonly text: string;
  readonly ts: string;
  readonly user: string;
}

interface SlackCall {
  readonly at: number;
  readonly method: string;
}

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

export const setChaos = async (
  profile: string,
  overrides: Readonly<Record<string, unknown>> = {}
) => {
  const applied = await slackControl<Readonly<Record<string, unknown>>>(
    "/chaos",
    { profile, ...overrides }
  );
  expect(applied.error, `chaos profile ${profile}`).toBeUndefined();
};

export const clearChaos = () => slackControl("/chaos", {});

const chaosStats = async () =>
  (
    await slackControl<{ readonly stats: Readonly<Record<string, number>> }>(
      "/chaos"
    )
  ).stats;

const history = (channel: string) =>
  slackControl<readonly HistoryEntry[]>(`/history?channel=${channel}`);

export const inSlack = async (channel: string, text: string) =>
  (await history(channel)).filter((entry) => entry.text.includes(text));

export const slackCalls = () => slackControl<readonly SlackCall[]>("/requests");

export const callsPerSecond = (calls: readonly SlackCall[], method: string) => {
  const buckets = new Map<number, number>();
  for (const call of calls.filter((entry) => entry.method === method)) {
    const second = Math.floor(call.at / 1000);
    buckets.set(second, (buckets.get(second) ?? 0) + 1);
  }
  return Math.max(0, ...buckets.values());
};

export const postFrom = (
  room: ChaosRoom,
  user: string,
  text: string,
  threadTs?: string
) =>
  slackControl<{ readonly ts: string }>("/post", {
    channel: room.channel,
    user,
    text,
    ...(threadTs === undefined ? {} : { threadTs }),
  });

export const stamp = (label: string) =>
  `${label} ${test
    .info()
    .titlePath.slice(1)
    .join("-")
    .replaceAll(/\W+/g, "-")}-${test.info().retry}`;

export const watchCrashes = (page: Page) => {
  const crashes: string[] = [];
  page.on("pageerror", (error) => crashes.push(error.message));
  return crashes;
};

const expectSettled = async (page: Page) => {
  await expect(chatSidebar(page)).toBeVisible({ timeout: RECOVER_MS });
  await expect(page.locator("[data-skeleton]")).toHaveCount(0, {
    timeout: RECOVER_MS,
  });
  await expect(page.locator("main [aria-busy=true]")).toHaveCount(0, {
    timeout: RECOVER_MS,
  });
};

export const shoot = (page: Page, name: string) =>
  page.screenshot({ path: test.info().outputPath(`${name}.png`) });

const roomChannel = (name: string) =>
  `C0${name.replaceAll(/\W/g, "").toUpperCase()}`;

const seedRoom = async (channel: string, name: string) => {
  if ((await slackControl(`/members?channel=${channel}`)) !== null) {
    return;
  }
  await slackControl("/conversation", {
    id: channel,
    kind: "public_channel",
    name,
    members: [SLACK.alice, SLACK.bob],
  });
  const { id } = await slackControl<{ readonly id: string }>("/canvas", {
    title: CANVAS_TITLE,
    html: `<h1>${CANVAS_TITLE}</h1><p>${CANVAS_TEXT}</p>`,
    markdown: CANVAS_TEXT,
    user: SLACK.alice,
  });
  await slackControl("/tab", {
    channel,
    type: "canvas",
    fileId: id,
    label: "",
  });
  await slackControl("/post", {
    channel,
    user: SLACK.bob,
    text: `Welcome to #${name}`,
  });
};

const linkedWorkspace = async (browser: Browser) => {
  if (!existsSync(CHAT_STATE)) {
    return;
  }
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const response = await context.request.get("/v1/chat/workspaces");
  const rows: readonly {
    readonly workspace: { readonly id: string; readonly provider: string };
  }[] = response.ok() ? await response.json() : [];
  await context.close();
  return rows.find((row) => row.workspace.provider === "slack")?.workspace.id;
};

const findConversation = async (
  page: Page,
  workspaceId: string,
  channel: string
) => {
  const response = await page.request.get(
    `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
  );
  const sidebar: SidebarPage = response.ok()
    ? await response.json()
    : { rows: [] };
  return sidebar.rows.find((row) => row.conversation.externalId === channel)
    ?.conversation.id;
};

const linkFresh = async (browser: Browser) => {
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
  await context.close();
  return workspaceId;
};

const importAll = async (browser: Browser, workspaceId: string) => {
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const imported = await context.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.ok(), await imported.text()).toBe(true);
  await context.close();
};

const reusable = async (browser: Browser, channel: string) => {
  const workspaceId = await linkedWorkspace(browser);
  if (workspaceId === undefined) {
    return;
  }
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const found = await findConversation(
    await context.newPage(),
    workspaceId,
    channel
  );
  await context.close();
  return found === undefined ? undefined : workspaceId;
};

export const openChaosRoom = async (
  browser: Browser,
  name: string,
  options: {
    readonly before?: () => Promise<unknown>;
    readonly fresh?: boolean;
  } = {}
): Promise<ChaosRoom> => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  test.setTimeout(300_000);
  await clearChaos();
  const channel = roomChannel(name);
  const existing = options.fresh ? undefined : await reusable(browser, channel);
  if (existing !== undefined) {
    return { channel, name, workspaceId: existing };
  }
  await seedRoom(channel, name);
  await options.before?.();
  const workspaceId = await linkFresh(browser);
  await importAll(browser, workspaceId);
  return { channel, name, workspaceId };
};

export const closeChaosRoom = async (browser: Browser) => {
  if (SLACK_CONTROL !== undefined) {
    await clearChaos();
    await disconnectSlack(browser);
  }
};

export const openRoom = async (page: Page, room: ChaosRoom) => {
  let id: string | undefined;
  await expect(async () => {
    id = await findConversation(page, room.workspaceId, room.channel);
    expect(id, `conversation ${room.channel}`).toBeDefined();
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await page.goto(`/chat?workspace=${room.workspaceId}&conversation=${id}`);
  await expectSettled(page);
};

export const roomComposer = (page: Page, room: ChaosRoom) =>
  composer(page, `Message #${room.name}`);

const hoverAction = async (page: Page, target: Locator, action: string) => {
  const button = page
    .locator("[data-hover-bar]")
    .getByRole("button", { name: action });
  await expect(async () => {
    await page.mouse.move(0, 0);
    await target.hover();
    await expect(button).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: RECOVER_MS });
  await button.click();
};

const clearComposer = async (page: Page, room: ChaosRoom) => {
  const leftover = page.getByRole("button", { name: LEFTOVER_ATTACHMENT });
  while ((await leftover.count()) > 0) {
    await leftover.first().click({ force: true });
  }
  const box = roomComposer(page, room);
  await box.click();
  await box.press("ControlOrMeta+a");
  await box.press("Backspace");
};

export const postMessage = async (
  page: Page,
  room: ChaosRoom,
  text: string
) => {
  await clearComposer(page, room);
  await page.keyboard.insertText(text);
  await roomComposer(page, room).press("Enter");
};

export const expectShownOnce = async (page: Page, text: string) => {
  await expect(message(page, text)).toBeVisible({ timeout: RECOVER_MS });
  await expect(page.getByRole("article").filter({ hasText: text })).toHaveCount(
    1
  );
};

export const expectSentOnce = async (
  page: Page,
  room: ChaosRoom,
  text: string
) => {
  await expect
    .poll(async () => (await inSlack(room.channel, text)).length, {
      timeout: RECOVER_MS,
    })
    .toBe(1);
  await expectShownOnce(page, text);
};

type Journey = (page: Page, room: ChaosRoom) => Promise<void>;

const JOURNEYS: Readonly<Record<string, Journey>> = {
  "open the app": async (page, room) => {
    await openRoom(page, room);
    const latest = (await history(room.channel)).at(-1);
    await expect(message(page, latest?.text ?? "")).toBeVisible({
      timeout: RECOVER_MS,
    });
  },
  "switch channels": async (page, room) => {
    await openRoom(page, room);
    for (const name of ["general", "secret", room.name]) {
      await sidebarLink(page, name).click();
      await expectSettled(page);
    }
    await expect(roomComposer(page, room)).toBeVisible();
  },
  "read a thread": async (page, room) => {
    const root = stamp("thread root");
    const reply = stamp("thread reply");
    const { ts } = await postFrom(room, SLACK.bob, root);
    await postFrom(room, SLACK.alice, reply, ts);
    await openRoom(page, room);
    await message(page, root)
      .getByRole("link", { name: "1 reply" })
      .click({ timeout: RECOVER_MS });
    await expect(threadPane(page)).toContainText(reply, {
      timeout: RECOVER_MS,
    });
  },
  "send a message": async (page, room) => {
    await openRoom(page, room);
    const text = stamp("sent");
    await postMessage(page, room, text);
    await expectSentOnce(page, room, text);
    await page.reload();
    await expectSentOnce(page, room, text);
  },
  "edit a message": async (page, room) => {
    await openRoom(page, room);
    const text = stamp("to edit");
    await postMessage(page, room, text);
    await expectSentOnce(page, room, text);
    await hoverAction(page, message(page, text), "More actions");
    await page.getByRole("menuitem", { name: "Edit message" }).click();
    const editor = composer(page, "Edit message");
    await expect(editor).toBeFocused();
    await editor.press("ControlOrMeta+a");
    const edited = stamp("edited");
    await page.keyboard.insertText(edited);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(message(page, edited)).toContainText("(edited)", {
      timeout: RECOVER_MS,
    });
    await expect
      .poll(async () => (await inSlack(room.channel, edited)).length, {
        timeout: RECOVER_MS,
      })
      .toBe(1);
  },
  "react to a message": async (page, room) => {
    const text = stamp("react to me");
    await postFrom(room, SLACK.bob, text);
    await openRoom(page, room);
    const target = message(page, text);
    await hoverAction(page, target, "Add reaction");
    await page.getByRole("textbox", { name: "Search emoji" }).fill("tada");
    await page.getByRole("button", { name: ":tada:" }).first().click();
    await expect(target.getByRole("button", { name: "🎉 1" })).toBeVisible({
      timeout: RECOVER_MS,
    });
    await expect
      .poll(
        async () => (await inSlack(room.channel, text))[0]?.reactions ?? [],
        { timeout: RECOVER_MS }
      )
      .toContain("tada");
  },
  search: async (page, room) => {
    const text = stamp("findable");
    await postFrom(room, SLACK.bob, text);
    await openRoom(page, room);
    await expect(message(page, text)).toBeVisible({ timeout: RECOVER_MS });
    await chatSidebar(page).getByRole("button", { name: "Search" }).click();
    const input = page.getByRole("textbox", { name: "Search" });
    await input.fill(text);
    await input.press("Enter");
    await expect(page.getByRole("main")).toContainText(text, {
      timeout: RECOVER_MS,
    });
  },
  "open a canvas": async (page, room) => {
    await openRoom(page, room);
    await page
      .getByRole("navigation", { name: "Conversation tabs" })
      .getByRole("link", { name: CANVAS_TITLE, exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "Document editor" })
    ).toContainText(CANVAS_TEXT, { timeout: RECOVER_MS });
  },
  "upload a file": async (page, room) => {
    await openRoom(page, room);
    const name = `${stamp("notes").replaceAll(" ", "-")}.txt`;
    await clearComposer(page, room);
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from("chaos notes"),
      });
    const text = stamp("upload");
    await page.keyboard.insertText(text);
    const send = page.getByRole("button", { name: "Send", exact: true });
    await expect(send.first()).toBeEnabled({ timeout: RECOVER_MS });
    await roomComposer(page, room).press("Enter");
    await expectSentOnce(page, room, text);
    await expect
      .poll(async () => (await inSlack(room.channel, text))[0]?.files ?? 0, {
        timeout: RECOVER_MS,
      })
      .toBe(1);
  },
  "receive a message": async (page, room) => {
    await openRoom(page, room);
    const text = stamp("from bob");
    await postFrom(room, SLACK.bob, text);
    await expectShownOnce(page, text);
  },
};

const report = (id: string, entry: string, summary: string) =>
  `${id} (swarm context ${entry}): ${summary}`;

export const CHAOS_BUGS = {
  sendStuckConfirming: report(
    "CHAOS-1",
    "sc_1491e9015df0d5c5f907fc773d5bd649a9c5c61c59a3da0ee991624c09891f61",
    "a send that hits a 5xx stays on Confirming delivery and never reaches Slack"
  ),
  droppedEventsLate: report(
    "CHAOS-2",
    "sc_6119852528a932270f572a8a55383d8419e5ed922e79cee58346a64ba0288687",
    "messages whose Slack events were dropped stay missing for minutes"
  ),
  writesNotRetried: report(
    "CHAOS-3",
    "sc_1ae58a4345e9925eb3645b42879088e4155c7488b115a50617b12a5acb597459",
    "reactions, edits and uploads are not retried on 429 or 5xx"
  ),
  sendNotRetriedAfter429: report(
    "CHAOS-4",
    "sc_672f45cbf232e0cd8821246a974dc338675c5e5c4c3ae4a69c30a6ccdb24126f",
    "a 429'd send says try again in 2s but never retries"
  ),
  ownMessageNoActions: report(
    "CHAOS-5",
    "sc_a198bbe8f104056702d4610020e869bf71274344968a868ff385bdd662e5b8cb",
    "an own message without its echo event has no hover actions"
  ),
} as const;

export interface KnownBug {
  readonly journey: string;
  readonly profile: string;
  readonly report: string;
}

export const chaosSuite = (
  name: string,
  profiles: readonly string[],
  options: {
    readonly before?: () => Promise<unknown>;
    readonly known?: readonly KnownBug[];
  } = {}
) => {
  let room: ChaosRoom | undefined;
  const known = options.known ?? [];

  test.use({ storageState: CHAT_STATE, actionTimeout: RECOVER_MS });
  test.beforeAll(async ({ browser }) => {
    room = await openChaosRoom(
      browser,
      name,
      options.before === undefined ? {} : { before: options.before }
    );
  });
  test.afterAll(async () => {
    await clearChaos();
  });

  for (const profile of profiles) {
    test.describe(profile, () => {
      for (const [journeyName, journey] of Object.entries(JOURNEYS)) {
        test(journeyName, async ({ page }) => {
          const bug = known.find(
            (entry) =>
              entry.profile === profile && entry.journey === journeyName
          );
          test.fixme(bug !== undefined, bug?.report);
          test.setTimeout(150_000);
          const crashes = watchCrashes(page);
          await setChaos(profile, { seed: CHAOS_SEED });
          try {
            await journey(page, room as ChaosRoom);
          } finally {
            await shoot(page, "final");
            test.info().annotations.push({
              type: "chaos",
              description: JSON.stringify(await chaosStats()),
            });
            await clearChaos();
          }
          expect(crashes, "uncaught page errors").toEqual([]);
        });
      }
    });
  }
};
