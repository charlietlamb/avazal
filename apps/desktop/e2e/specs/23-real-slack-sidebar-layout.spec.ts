import { writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  importEveryChannel,
  refreshImport,
  SLACK_TIMEOUT_MS,
} from "../real-slack/connect-workspace";
import {
  type SidebarLayoutSection,
  slackSidebarLayout,
} from "../real-slack/slack-sidebar";
import {
  arrangeSlackSidebar,
  PARKED,
  PROJECTS,
  STARRED_CHANNEL,
} from "../real-slack/slack-sidebar-fixture";
import {
  loadSlackStateIntoElectron,
  readSlackState,
} from "../real-slack/slack-state";

const SYNC_TIMEOUT_MS = 240_000;

interface SidebarBody {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
    readonly mentions: number;
  }[];
  readonly sections: readonly {
    readonly collapsed: boolean;
    readonly conversationIds: readonly string[];
    readonly name: string | null;
    readonly type: string;
  }[];
}

const sidebarOf = (desktop: Desktop, workspaceId: string) =>
  desktop.window.evaluate(
    async (id) =>
      (await (
        await fetch(`/v1/chat/sidebar?workspaceId=${id}`)
      ).json()) as SidebarBody,
    workspaceId
  );

const avazalLayout = async (desktop: Desktop, body: SidebarBody) => {
  const externalOf = new Map(
    body.rows.map((row) => [row.conversation.id, row.conversation.externalId])
  );
  const items = await desktop.window
    .locator(
      "[data-design=chat-sidebar] h3 button, [data-design=chat-sidebar] a[href*='conversation=chcv_']"
    )
    .evaluateAll((nodes) =>
      nodes.map((node) =>
        node.tagName === "A"
          ? {
              conversation: new URL(
                node.getAttribute("href") ?? "",
                "app://avazal"
              ).searchParams.get("conversation"),
            }
          : { label: (node.textContent ?? "").trim() }
      )
    );
  const sections: { ids: string[]; label: string }[] = [];
  for (const item of items) {
    if ("label" in item) {
      sections.push({ label: item.label ?? "", ids: [] });
    } else {
      const id = externalOf.get(item.conversation ?? "");
      if (id !== undefined) {
        sections.at(-1)?.ids.push(id);
      }
    }
  }
  return sections;
};

const shownUnder = (
  sections: readonly SidebarLayoutSection[],
  labels: ReadonlySet<string>
) =>
  new Set(
    sections
      .filter((section) => labels.has(section.label))
      .flatMap((section) => section.ids)
  );

/* Slack files some app and Slackbot DMs under its own Apps section, which Avazal doesn't draw. */
const withoutAppDms = (
  sections: readonly SidebarLayoutSection[],
  shown: ReadonlySet<string>
) =>
  sections.map((section) => ({
    label: section.label,
    ids: section.ids.filter((id) => !id.startsWith("D") || shown.has(id)),
  }));

const without = (
  sections: readonly SidebarLayoutSection[],
  skip: ReadonlySet<string>
) =>
  sections.map((section) => ({
    label: section.label,
    ids: section.ids.filter((id) => !skip.has(id)),
  }));

const comparable = (
  sections: readonly SidebarLayoutSection[],
  labels: ReadonlySet<string>,
  known: ReadonlySet<string>
) =>
  sections
    .filter((section) => labels.has(section.label))
    .map((section) => ({
      label: section.label,
      ids: section.ids.filter((id) => known.has(id)),
    }));

test("@real-slack the sidebar keeps Slack's sections, stars, sorting and collapse", async ({
  browser,
}) => {
  test.setTimeout(900_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const restore = await arrangeSlackSidebar(parity);
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const workspaceId = await test.step("connect the workspace", () =>
      connectSlack(desktop, browser, parity));
    await test.step("import every channel", () =>
      importEveryChannel(desktop, workspaceId));

    await test.step("Avazal imports Slack's sections and stars", () =>
      expect
        .poll(
          async () => {
            await refreshImport(desktop);
            const body = await sidebarOf(desktop, workspaceId);
            const starred = body.rows.find(
              (row) => row.conversation.externalId === STARRED_CHANNEL
            )?.conversation.id;
            return body.sections.map((section) => ({
              type: section.type,
              name: section.name,
              collapsed: section.collapsed,
              starred:
                starred !== undefined &&
                section.conversationIds.includes(starred),
            }));
          },
          { timeout: SLACK_TIMEOUT_MS, intervals: [5000] }
        )
        .toEqual([
          { type: "stars", name: null, collapsed: false, starred: true },
          {
            type: "slack_connect",
            name: null,
            collapsed: false,
            starred: false,
          },
          {
            type: "standard",
            name: PROJECTS,
            collapsed: false,
            starred: false,
          },
          { type: "standard", name: PARKED, collapsed: true, starred: false },
          { type: "channels", name: null, collapsed: false, starred: false },
          {
            type: "direct_messages",
            name: null,
            collapsed: false,
            starred: false,
          },
        ]));

    const slack = await slackSidebarLayout(browser, parity, STARRED_CHANNEL);
    const slackShot = test.info().outputPath("slack-sidebar.png");
    writeFileSync(slackShot, slack.screenshot);
    await test.info().attach("slack-sidebar", {
      path: slackShot,
      contentType: "image/png",
    });

    await test.step("Avazal orders sections and rows like Slack", async () => {
      let avazal: readonly SidebarLayoutSection[] = [];
      let expected: readonly SidebarLayoutSection[] = [];
      let badgeGap: readonly string[] = [];
      await expect
        .poll(
          async () => {
            const body = await sidebarOf(desktop, workspaceId);
            const open = body.rows.find(
              (row) => row.conversation.externalId === STARRED_CHANNEL
            );
            await desktop.window.goto(
              `app://avazal/chat?workspace=${workspaceId}&conversation=${open?.conversation.id ?? ""}`
            );
            await desktop.window.waitForTimeout(3000);
            const drawn = await avazalLayout(desktop, body);
            const labels = new Set(drawn.map((section) => section.label));
            const known = new Set(
              body.rows.map((row) => row.conversation.externalId)
            );
            const badged = new Set(
              body.rows
                .filter((row) => row.mentions > 0)
                .map((row) => row.conversation.externalId)
            );
            badgeGap = [...known].filter(
              (id) => slack.badged.has(id) !== badged.has(id)
            );
            const gap = new Set(badgeGap);
            avazal = without(
              withoutAppDms(drawn, shownUnder(slack.sections, labels)),
              gap
            );
            expected = without(comparable(slack.sections, labels, known), gap);
            return JSON.stringify(avazal) === JSON.stringify(expected);
          },
          { timeout: SYNC_TIMEOUT_MS, intervals: [10_000] }
        )
        .toBe(true)
        .catch(() => undefined);
      expect(avazal).toEqual(expected);
      const avazalShot = test.info().outputPath("avazal-sidebar.png");
      await desktop.window.screenshot({ path: avazalShot });
      await test.info().attach("avazal-sidebar", {
        path: avazalShot,
        contentType: "image/png",
      });
      test
        .info()
        .annotations.push(
          { type: "sidebar", description: JSON.stringify(avazal) },
          { type: "badge-gap", description: badgeGap.join(", ") }
        );
    });
  } finally {
    await restore();
    await desktop.app.close();
  }
});
