import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";
import { openSlackLive } from "../real-slack/slack-live-client";
import {
  loadSlackStateIntoElectron,
  readSlackState,
  type SlackState,
} from "../real-slack/slack-state";

const TEAM_ID = process.env.SLACK_TEST_TEAM ?? "T0CB9435L4X";
const CHANNEL_ID = process.env.SLACK_PARITY_CHANNEL ?? "C0CBU6N0XKK";
const CHANNEL_NAME = "parity";
const SLACK_TIMEOUT_MS = 120_000;
const OPEN_ATTEMPT_MS = 10_000;
const RUN = `e2e-${Date.now().toString(36)}`;
const TYPING = /is typing…$/;
const TYPING_EVERY_MS = 3000;
const TYPING_TIMEOUT_MS = 60_000;

interface WorkspaceConnection {
  readonly workspace: {
    readonly id: string;
    readonly provider: string;
    readonly externalId: string;
  };
}

interface SidebarRow {
  readonly conversation: { readonly id: string; readonly externalId: string };
}

interface SlackMessage {
  readonly text?: string;
  readonly ts: string;
}

const NETWORK_TRIES = 4;
const RETRY_MS = 2000;

const retrying = async <A>(attempt: () => Promise<A>) => {
  for (let left = NETWORK_TRIES; ; left--) {
    try {
      return await attempt();
    } catch (error) {
      if (left <= 1) {
        throw error;
      }
      await new Promise((done) => setTimeout(done, RETRY_MS));
    }
  }
};

const jimBob = async (method: string, params: Record<string, string>) => {
  const response = await retrying(() =>
    fetch(`https://slack.com/api/${method}`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.SLACK_JIMBOB_TOKEN}` },
      body: new URLSearchParams(params),
    })
  );
  const body = (await response.json()) as { ok: boolean; error?: string };
  if (!body.ok) {
    throw new Error(`${method} failed: ${body.error}`);
  }
  return body as unknown as Record<string, unknown>;
};

const refreshImport = (desktop: Desktop) =>
  desktop.window.evaluate(() =>
    (
      globalThis as unknown as {
        avazalDesktop: {
          invoke: (name: string, payload: null) => Promise<unknown>;
        };
      }
    ).avazalDesktop.invoke("refreshSlackImport", null)
  );

const parityDelete = (state: SlackState, ts: string) =>
  fetch("https://slack.com/api/chat.delete", {
    method: "POST",
    headers: {
      cookie: state.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
      "user-agent": state.userAgent,
    },
    body: new URLSearchParams({
      token: state.token ?? "",
      channel: CHANNEL_ID,
      ts,
    }),
  });

const slackWorkspace = async (desktop: Desktop) =>
  (
    (await desktop.window.evaluate(async () =>
      (await fetch("/v1/chat/workspaces")).json()
    )) as WorkspaceConnection[]
  ).find(
    (connection) =>
      connection.workspace.provider === "slack" &&
      connection.workspace.externalId === TEAM_ID
  )?.workspace.id;

const parityConversation = async (desktop: Desktop, workspaceId: string) =>
  (
    (await desktop.window.evaluate(
      async (id) => (await fetch(`/v1/chat/sidebar?workspaceId=${id}`)).json(),
      workspaceId
    )) as { rows: SidebarRow[] }
  ).rows.find((row) => row.conversation.externalId === CHANNEL_ID)?.conversation
    .id;

const connectSlack = async (
  desktop: Desktop,
  browser: import("@playwright/test").Browser,
  parity: SlackState
) => {
  const { window } = desktop;
  await window.goto("app://avazal/chat");
  await window
    .locator("[data-design=chat-sidebar]")
    .locator("[data-design=workspace-menu-trigger]")
    .click();
  await window
    .getByRole("menuitem", { name: "Connect another workspace" })
    .click();
  const linkUrl = await desktop.nextExternalUrl();
  const context = await browser.newContext({
    storageState: { cookies: [...parity.cookies], origins: [] },
    userAgent: parity.userAgent,
  });
  try {
    const page = await context.newPage();
    try {
      await page.goto(linkUrl);
      await page
        .getByRole("button", { name: "Allow" })
        .click({ timeout: SLACK_TIMEOUT_MS });
      await page.waitForURL((url) => !url.hostname.endsWith("slack.com"), {
        timeout: SLACK_TIMEOUT_MS,
        waitUntil: "commit",
      });
    } catch (error) {
      await test.info().attach("consent-page", {
        body: await page.screenshot({ fullPage: true }),
        contentType: "image/png",
      });
      await test.info().attach("consent-url", { body: page.url() });
      throw error;
    }
  } finally {
    await context.close();
  }
  let workspaceId: string | undefined;
  await expect
    .poll(
      async () => {
        workspaceId = await slackWorkspace(desktop);
        return workspaceId;
      },
      { timeout: SLACK_TIMEOUT_MS }
    )
    .toBeDefined();
  return workspaceId ?? "";
};

test("@real-slack Avazal and Slack exchange messages in the test workspace", async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const desktop = await launchDesktop();
  const cleanup: { readonly ts: string; readonly byJimBob: boolean }[] = [];
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const { window } = desktop;

    const workspaceId = await test.step("connect the workspace", () =>
      connectSlack(desktop, browser, parity));

    await test.step("import every channel", async () => {
      const status = await window.evaluate(
        async (id) =>
          (
            await fetch(`/v1/chat/workspaces/${id}/import`, {
              method: "PUT",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ mode: "all" }),
            })
          ).status,
        workspaceId
      );
      expect(status).toBe(204);
    });
    await test.step("start the desktop Slack import", () =>
      refreshImport(desktop));

    let conversationId: string | undefined;
    await test.step("sync #parity", () =>
      expect
        .poll(
          async () => {
            conversationId = await parityConversation(desktop, workspaceId);
            return conversationId;
          },
          { timeout: SLACK_TIMEOUT_MS }
        )
        .toBeDefined());
    const composer = window.getByRole("textbox", {
      name: `Message #${CHANNEL_NAME}`,
      exact: true,
    });
    await test.step("open #parity", () =>
      expect
        .poll(
          async () => {
            await window.goto(
              `app://avazal/chat?workspace=${workspaceId}&conversation=${conversationId}`
            );
            return composer
              .waitFor({ timeout: OPEN_ATTEMPT_MS })
              .then(() => true)
              .catch(() => false);
          },
          { timeout: SLACK_TIMEOUT_MS }
        )
        .toBe(true));

    await test.step("typing goes both ways between Slack and Avazal", async () => {
      if (!process.env.SLACK_JIMBOB_STATE) {
        test.info().annotations.push({
          type: "skipped",
          description:
            "SLACK_JIMBOB_STATE is not captured; typing needs Jim Bob's Slack client session (bun apps/desktop/e2e/real-slack/capture.ts jimbob)",
        });
        return;
      }
      const jim = await openSlackLive(readSlackState("SLACK_JIMBOB_STATE"));
      try {
        const indicator = window.getByText(TYPING);
        await expect
          .poll(
            async () => {
              jim.typing(CHANNEL_ID);
              return await indicator.isVisible();
            },
            { timeout: TYPING_TIMEOUT_MS, intervals: [TYPING_EVERY_MS] }
          )
          .toBe(true);
        await composer.click();
        await composer.pressSequentially(`Typing ${RUN}`, { delay: 60 });
        await expect
          .poll(() => jim.othersTyping(CHANNEL_ID), {
            timeout: TYPING_TIMEOUT_MS,
          })
          .toBe(true);
        await composer.fill("");
      } finally {
        jim.close();
      }
    });

    await test.step("the channel canvas another member created opens", async () => {
      const info = await jimBob("conversations.info", { channel: CHANNEL_ID });
      const tabs = (
        info.channel as {
          readonly properties?: {
            readonly tabs?: readonly {
              readonly type: string;
              readonly data?: { readonly file_id?: string };
            }[];
          };
        }
      ).properties?.tabs;
      const fileId = tabs?.find((tab) => tab.type === "canvas")?.data?.file_id;
      expect(fileId).toBeDefined();
      const opened = await window.evaluate(
        async (input) => {
          const response = await fetch("/v1/documents/slack/connect", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(input),
          });
          const body = await response.json();
          return {
            status: response.status,
            markdown: typeof body.markdown === "string",
            source: body.source?.remoteId,
          };
        },
        { conversationId, fileId }
      );
      expect(opened).toEqual({ status: 200, markdown: true, source: fileId });
    });

    await test.step("a Slack message from Jim Bob appears in Avazal", async () => {
      const inbound = `Inbound ${RUN}`;
      const posted = await jimBob("chat.postMessage", {
        channel: CHANNEL_ID,
        text: inbound,
      });
      cleanup.push({ ts: String(posted.ts), byJimBob: true });
      const message = window.getByText(inbound, { exact: true });
      await expect
        .poll(
          async () => {
            if (await message.isVisible()) {
              return true;
            }
            await refreshImport(desktop);
            return message
              .waitFor({ timeout: OPEN_ATTEMPT_MS })
              .then(() => true)
              .catch(() => false);
          },
          { timeout: SLACK_TIMEOUT_MS }
        )
        .toBe(true);
    });

    await test.step("a reply sent from Avazal reaches Slack", async () => {
      const outbound = `Outbound ${RUN}`;
      await composer.fill(outbound);
      await composer.press("Enter");
      let sent: SlackMessage | undefined;
      await expect
        .poll(
          async () => {
            const history = (await jimBob("conversations.history", {
              channel: CHANNEL_ID,
              limit: "20",
            })) as unknown as { messages: SlackMessage[] };
            sent = history.messages.find(
              (message) => message.text === outbound
            );
            return sent?.ts;
          },
          { timeout: SLACK_TIMEOUT_MS }
        )
        .toBeDefined();
      cleanup.push({ ts: sent?.ts ?? "", byJimBob: false });
    });
  } finally {
    for (const message of cleanup) {
      await (message.byJimBob
        ? jimBob("chat.delete", { channel: CHANNEL_ID, ts: message.ts })
        : parityDelete(parity, message.ts)
      ).catch(() => undefined);
    }
    await desktop.app.close();
  }
});
