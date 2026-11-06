import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  importEveryChannel,
  refreshImport,
  SLACK_TIMEOUT_MS,
} from "../real-slack/connect-workspace";
import {
  setSlackSidebarBehavior,
  slackSidebarIds,
} from "../real-slack/slack-sidebar";
import {
  loadSlackStateIntoElectron,
  readSlackState,
} from "../real-slack/slack-state";

const OPEN_CHANNEL = process.env.SLACK_SIDEBAR_OPEN ?? "C0CBU6UPZS8";
const JOINS_ONLY = process.env.SLACK_SIDEBAR_JOINS_ONLY ?? "C0CEU3YUXB5";
const SYNC_TIMEOUT_MS = 240_000;

interface SidebarRow {
  readonly conversation: { readonly externalId: string; readonly id: string };
  readonly unread: number;
}

interface SidebarBody {
  readonly rows: readonly SidebarRow[];
  readonly slackSidebar: { readonly filter: string } | null;
}

const sidebarOf = (desktop: Desktop, workspaceId: string) =>
  desktop.window.evaluate(
    async (id) =>
      (await (
        await fetch(`/v1/chat/sidebar?workspaceId=${id}`)
      ).json()) as SidebarBody,
    workspaceId
  );

const shownExternalIds = async (desktop: Desktop, body: SidebarBody) => {
  const hrefs = await desktop.window
    .locator("[data-design=chat-sidebar] a[href*='conversation=chcv_']")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  const shown = new Set(
    hrefs.map((href) =>
      new URL(href ?? "", "app://avazal").searchParams.get("conversation")
    )
  );
  return body.rows
    .filter((row) => shown.has(row.conversation.id))
    .map((row) => row.conversation.externalId)
    .toSorted();
};

test("@real-slack the sidebar shows the conversations Slack's sidebar shows", async ({
  browser,
}) => {
  test.setTimeout(900_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  await setSlackSidebarBehavior(parity, "hide_read_channels");
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const workspaceId = await test.step("connect the workspace", () =>
      connectSlack(desktop, browser, parity));
    await test.step("import every channel", () =>
      importEveryChannel(desktop, workspaceId));

    await test.step("the desktop app reads Slack's sidebar filter", () =>
      expect
        .poll(
          async () => {
            await refreshImport(desktop);
            return (await sidebarOf(desktop, workspaceId)).slackSidebar;
          },
          { timeout: SLACK_TIMEOUT_MS, intervals: [5000] }
        )
        .toMatchObject({ filter: "unreads", hideMuted: false }));

    const slack = await slackSidebarIds(browser, parity, OPEN_CHANNEL);
    await test.info().attach("slack-sidebar", {
      body: slack.screenshot,
      contentType: "image/png",
    });

    await test.step("Avazal shows the same conversations as Slack", async () => {
      let avazal: readonly string[] = [];
      await expect
        .poll(
          async () => {
            const body = await sidebarOf(desktop, workspaceId);
            const open = body.rows.find(
              (row) => row.conversation.externalId === OPEN_CHANNEL
            );
            await desktop.window.goto(
              `app://avazal/chat?workspace=${workspaceId}&conversation=${open?.conversation.id ?? ""}`
            );
            await desktop.window.waitForTimeout(3000);
            avazal = await shownExternalIds(desktop, body);
            return avazal;
          },
          { timeout: SYNC_TIMEOUT_MS, intervals: [10_000] }
        )
        .toEqual(slack.ids);
      await test.info().attach("avazal-sidebar", {
        body: await desktop.window.screenshot(),
        contentType: "image/png",
      });
      test.info().annotations.push({
        type: "sidebar",
        description: `Slack and Avazal both show ${avazal.join(", ")}`,
      });
    });

    await test.step("a channel with only a join since it was read is not unread", async () => {
      const body = await sidebarOf(desktop, workspaceId);
      expect(
        body.rows.find((row) => row.conversation.externalId === JOINS_ONLY)
          ?.unread
      ).toBe(0);
    });
  } finally {
    await setSlackSidebarBehavior(parity, "hide_inactive_channels");
    await desktop.app.close();
  }
});
