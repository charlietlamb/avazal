import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";

const CONVERSATION = /conversation=/;

test("Slack conversation links stay inside Avazal", async ({ browser }) => {
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    const { window } = desktop;
    const connections = await window.evaluate(async () =>
      (await fetch("/v1/chat/workspaces")).json()
    );
    await window.route("**/v1/chat/workspaces", async (route) => {
      await route.fulfill({
        json: connections.map((connection: { workspace: object }) => ({
          ...connection,
          workspace: { ...connection.workspace, provider: "slack" },
        })),
      });
    });
    await window.goto("app://avazal/chat");
    await expect(window.locator('[data-design="chat-sidebar"]')).toBeVisible();
    const link = await window.evaluate(async () => {
      const [connection] = await (await fetch("/v1/chat/workspaces")).json();
      const page = await (
        await fetch(`/v1/chat/sidebar?workspaceId=${connection.workspace.id}`)
      ).json();
      const row = page.rows.find(
        (entry: { conversation: { kind: string; readOnly: boolean } }) =>
          entry.conversation.kind === "channel" && !entry.conversation.readOnly
      );
      return {
        url: `https://app.slack.com/client/${connection.workspace.externalId}/${row.conversation.externalId}`,
        id: row.conversation.id,
        name: row.conversation.name,
      };
    });
    await window.evaluate((url) => globalThis.open(url, "_blank"), link.url);
    await expect(window).toHaveURL(CONVERSATION);
    expect(new URL(window.url()).searchParams.get("conversation")).toBe(
      link.id
    );
    await expect(
      window.getByRole("textbox", {
        name: `Message #${link.name}`,
        exact: true,
      })
    ).toBeVisible();
    expect(
      await desktop.app.evaluate(() => Reflect.get(globalThis, "__opened"))
    ).toEqual([]);
    await desktop.app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("avazal:openSlack");
      ipcMain.handle("avazal:openSlack", (_event, url: string) => {
        Reflect.set(globalThis, "slackFallback", url);
      });
    });
    const fallback = "https://app.slack.com/client/T_UNKNOWN/C_UNKNOWN";
    await window.evaluate((url) => globalThis.open(url, "_blank"), fallback);
    await expect
      .poll(() =>
        desktop.app.evaluate(() => Reflect.get(globalThis, "slackFallback"))
      )
      .toBe(fallback);
    expect(new URL(window.url()).searchParams.get("conversation")).toBe(
      link.id
    );
  } finally {
    await desktop.app.close();
  }
});
