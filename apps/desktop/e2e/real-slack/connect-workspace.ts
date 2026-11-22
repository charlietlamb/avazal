import { type Browser, expect, test } from "@playwright/test";
import type { Desktop } from "../desktop";
import type { SlackState } from "./slack-state";

export const TEAM_ID = process.env.SLACK_TEST_TEAM ?? "T0CB9435L4X";
export const SLACK_TIMEOUT_MS = 120_000;

interface WorkspaceConnection {
  readonly workspace: {
    readonly externalId: string;
    readonly id: string;
    readonly provider: string;
  };
}

export const refreshImport = (desktop: Desktop) =>
  desktop.window.evaluate(() =>
    (
      globalThis as unknown as {
        avazalDesktop: {
          invoke: (name: string, payload: null) => Promise<unknown>;
        };
      }
    ).avazalDesktop.invoke("refreshSlackImport", null)
  );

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

export const connectSlack = async (
  desktop: Desktop,
  browser: Browser,
  parity: SlackState
) => {
  const { window } = desktop;
  await window.goto("app://avazal/chat");
  await window
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: "Home" })
    .click();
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
      await expect(async () => {
        await page
          .getByRole("button", { name: "Allow" })
          .click({ timeout: 15_000 });
        await page.waitForURL((url) => !url.hostname.endsWith("slack.com"), {
          timeout: 15_000,
          waitUntil: "commit",
        });
      }).toPass({ timeout: SLACK_TIMEOUT_MS });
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

export const importEveryChannel = async (
  desktop: Desktop,
  workspaceId: string
) => {
  const status = await desktop.window.evaluate(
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
  await refreshImport(desktop);
};
