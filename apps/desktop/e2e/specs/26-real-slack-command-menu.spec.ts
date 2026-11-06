import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import {
  connectSlack,
  importEveryChannel,
  refreshImport,
  SLACK_TIMEOUT_MS,
} from "../real-slack/connect-workspace";
import {
  loadSlackStateIntoElectron,
  readSlackState,
} from "../real-slack/slack-state";

const PARITY = process.env.SLACK_PARITY_CHANNEL ?? "C0CBU6N0XKK";
const SHOTS = process.env.E2E_SHOT_DIR;

interface Entry {
  readonly conversationId: string;
  readonly fileId: string;
  readonly kind: "canvas" | "list";
  readonly title: string | null;
}

interface SidebarBody {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

test("@real-slack ⌘K finds the canvas and list tabs of a Slack channel", async ({
  browser,
}) => {
  test.setTimeout(900_000);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
    const workspaceId = await test.step("connect the workspace", () =>
      connectSlack(desktop, browser, parity));
    await test.step("import every channel", () =>
      importEveryChannel(desktop, workspaceId));

    const entries =
      await test.step("the directory lists #parity's canvas and list", async () => {
        let found: readonly Entry[] = [];
        let channel: string | undefined;
        await expect
          .poll(
            async () => {
              await refreshImport(desktop);
              const { sidebar, directory } = await desktop.window.evaluate(
                async (id) => ({
                  sidebar: (await (
                    await fetch(`/v1/chat/sidebar?workspaceId=${id}`)
                  ).json()) as SidebarBody,
                  directory: (await (
                    await fetch(`/v1/chat/workspaces/${id}/canvases`)
                  ).json()) as { readonly canvases: readonly Entry[] },
                }),
                workspaceId
              );
              channel = sidebar.rows.find(
                (row) => row.conversation.externalId === PARITY
              )?.conversation.id;
              found = directory.canvases.filter(
                (entry) => entry.conversationId === channel
              );
              return found.map((entry) => entry.kind).toSorted();
            },
            { timeout: SLACK_TIMEOUT_MS, intervals: [5000] }
          )
          .toEqual(["canvas", "list"]);
        await desktop.window.goto(
          `app://avazal/chat?workspace=${workspaceId}&conversation=${channel ?? ""}`
        );
        return found;
      });

    for (const entry of entries) {
      await test.step(`⌘K finds the ${entry.kind} by its title`, async () => {
        expect(entry.title).not.toBeNull();
        const menu = desktop.window.getByRole("dialog", {
          name: "Command menu",
        });
        await expect(async () => {
          await desktop.window.keyboard.press("ControlOrMeta+k");
          await expect(menu).toBeVisible({ timeout: 1000 });
        }).toPass();
        await menu.getByRole("combobox").fill(entry.title ?? "");
        const hint = entry.kind === "canvas" ? "Canvas in" : "List in";
        await expect(
          menu.getByRole("option").filter({ hasText: hint }).first()
        ).toBeVisible({ timeout: SLACK_TIMEOUT_MS });
        if (SHOTS !== undefined) {
          await desktop.window.screenshot({
            path: `${SHOTS}/cmdk-${entry.kind}.png`,
          });
        }
        await desktop.window.keyboard.press("Escape");
      });
    }
  } finally {
    await desktop.app.close();
  }
});
