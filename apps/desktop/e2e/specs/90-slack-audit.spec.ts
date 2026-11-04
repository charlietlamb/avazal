import { existsSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { launchDesktop, signInDesktop } from "../desktop";
import {
  loadSlackStateIntoElectron,
  readSlackState,
} from "../real-slack/slack-state";

/*
 * Keeps a desktop app connected to the real test workspace open so an audit
 * can drive it over CDP (E2E_DESKTOP_DEBUG_PORT) alongside the Slack web
 * client. Run with E2E_SLACK_AUDIT=<dir>; it writes <dir>/ready.json and
 * exits when <dir>/stop exists.
 */
const AUDIT_DIR = process.env.E2E_SLACK_AUDIT ?? "";
const TEAM_ID = process.env.SLACK_TEST_TEAM ?? "T0CB9435L4X";
const SLACK_TIMEOUT_MS = 120_000;
const IDLE_POLL_MS = 5000;
const SESSION_MS = 8 * 60 * 60 * 1000;

interface WorkspaceConnection {
  readonly workspace: {
    readonly externalId: string;
    readonly id: string;
    readonly provider: string;
  };
}

test("@real-slack @slack-audit hold a connected desktop app open for an audit", async ({
  browser,
}) => {
  test.skip(AUDIT_DIR === "", "set E2E_SLACK_AUDIT to an output directory");
  test.setTimeout(SESSION_MS);
  const parity = readSlackState("SLACK_PARITY_STATE");
  const desktop = await launchDesktop();
  try {
    await signInDesktop(desktop, browser);
    await loadSlackStateIntoElectron(desktop.app, parity);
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
    const page = await context.newPage();
    await page.goto(linkUrl);
    await page
      .getByRole("button", { name: "Allow" })
      .click({ timeout: SLACK_TIMEOUT_MS });
    await page.waitForURL((url) => !url.hostname.endsWith("slack.com"), {
      timeout: SLACK_TIMEOUT_MS,
      waitUntil: "commit",
    });
    await context.close();
    let workspaceId: string | undefined;
    await expect
      .poll(
        async () => {
          const connections = (await window.evaluate(async () =>
            (await fetch("/v1/chat/workspaces")).json()
          )) as WorkspaceConnection[];
          workspaceId = connections.find(
            (connection) =>
              connection.workspace.provider === "slack" &&
              connection.workspace.externalId === TEAM_ID
          )?.workspace.id;
          return workspaceId;
        },
        { timeout: SLACK_TIMEOUT_MS }
      )
      .toBeDefined();
    await window.evaluate(
      async (id) =>
        await fetch(`/v1/chat/workspaces/${id}/import`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        }),
      workspaceId
    );
    await window.evaluate(() =>
      (
        globalThis as unknown as {
          avazalDesktop: {
            invoke: (name: string, payload: null) => Promise<unknown>;
          };
        }
      ).avazalDesktop.invoke("refreshSlackImport", null)
    );
    writeFileSync(
      `${AUDIT_DIR}/ready.json`,
      JSON.stringify({
        workspaceId,
        webUrl: process.env.E2E_WEB_URL,
        apiUrl: process.env.AUTH_SERVER_URL,
        debugPort: process.env.E2E_DESKTOP_DEBUG_PORT,
      })
    );
    while (!existsSync(`${AUDIT_DIR}/stop`)) {
      await new Promise((done) => setTimeout(done, IDLE_POLL_MS));
    }
  } finally {
    await desktop.app.close();
  }
});
