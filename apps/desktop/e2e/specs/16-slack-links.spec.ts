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
    await window.evaluate(
      (url) => globalThis.open(url, "_blank"),
      "https://app.slack.com/client/T_UNKNOWN/C_UNKNOWN"
    );
    expect(await desktop.nextExternalUrl()).toBe(
      "slack://channel?team=T_UNKNOWN&id=C_UNKNOWN"
    );
    expect(new URL(window.url()).searchParams.get("conversation")).toBe(
      link.id
    );
  } finally {
    await desktop.app.close();
  }
});

test("Open in Slack opens the Slack app, not the synced conversation", async ({
  browser,
}) => {
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    const { window } = desktop;
    const connections = await window.evaluate(async () =>
      (await fetch("/v1/chat/workspaces")).json()
    );
    await window.route("**/v1/chat/workspaces", async (route) => {
      await route.fulfill({
        json: connections.map(
          (connection: { workspace: { capabilities: object } }) => ({
            ...connection,
            workspace: {
              ...connection.workspace,
              provider: "slack",
              capabilities: {
                ...connection.workspace.capabilities,
                linkOut: { label: "Slack" },
              },
            },
          })
        ),
      });
    });
    const appUrl = "slack://channel?team=T_SLACK&id=C_SLACK";
    await window.route("**/v1/chat/conversations/*/link*", (route) =>
      route.fulfill({
        json: {
          url: "https://slack.com/app_redirect?team=T_SLACK&channel=C_SLACK",
          appUrl,
        },
      })
    );
    const channel = await window.evaluate(async () => {
      const [connection] = await (await fetch("/v1/chat/workspaces")).json();
      const page = await (
        await fetch(`/v1/chat/sidebar?workspaceId=${connection.workspace.id}`)
      ).json();
      const row = page.rows.find(
        (entry: { conversation: { kind: string } }) =>
          entry.conversation.kind === "channel"
      );
      return { id: row.conversation.id, name: row.conversation.name };
    });
    await window.goto(`app://avazal/chat?conversation=${channel.id}`);
    await expect(
      window.getByRole("textbox", {
        name: `Message #${channel.name}`,
        exact: true,
      })
    ).toBeVisible();
    await window
      .getByRole("button", {
        name: `Open #${channel.name} in Slack`,
        exact: true,
      })
      .click();
    expect(await desktop.nextExternalUrl()).toBe(appUrl);
    expect(new URL(window.url()).searchParams.get("conversation")).toBe(
      channel.id
    );
  } finally {
    await desktop.app.close();
  }
});
