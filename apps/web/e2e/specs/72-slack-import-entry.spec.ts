import type { SidebarPage } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { ChatAccountId, ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  chatSidebar,
  composer,
  openChat,
  prepareChat,
} from "../chat";
import { addTeammate, ownerSession, themedShots } from "../share";
import { stackQuery } from "../support";

const WORKSPACES = "/v1/chat/workspaces";
const FIRST = ChatWorkspaceId.make("chws_first_slack");
const SANDBOX = ChatWorkspaceId.make("chws_sandbox_fixture");
const SANDBOX_NAME = "Sandbox fixture";
const FIRST_NAME = "First Slack";
const TARGET_NAME = "Studio Slack";
const SETTINGS = "/w/settings/slack-import";
const CHOOSE = "Choose Slack history channels";
const MANAGE = "Manage Slack history channels";
const NO_HISTORY = "No Slack history is set to import.";
const ASK_ADMIN = "Ask an Avazal owner or admin to choose channels to import.";
const SHOTS = process.env.SLACK_IMPORT_SHOTS;

test.use({ storageState: CHAT_STATE });
test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  try {
    const { session } = await ownerSession(await context.newPage());
    const organization = session.activeOrganizationId;
    const backup = await addTeammate(browser, organization, {
      name: "Backup owner",
      email: `slack-import-owner.${Date.now()}@avazal.test`,
    });
    await stackQuery(
      "UPDATE member SET role = 'owner' WHERE organization_id = $1 AND user_id = $2",
      [organization, backup]
    );
  } finally {
    await context.close();
  }
});

const path = (workspace: ChatWorkspaceId) =>
  `${SETTINGS}?workspace=${workspace}`;

const workspaceFixture = async (
  page: Page,
  progress: () => WorkspaceConnection["sync"],
  status: () => WorkspaceConnection["workspace"]["status"] = () => "live"
) => {
  const response = await page.request.get(WORKSPACES);
  expect(response.ok()).toBe(true);
  const connections: WorkspaceConnection[] = await response.json();
  const seed = connections[0];
  if (seed === undefined) {
    throw new Error("Expected a seeded chat workspace");
  }
  const workspace = {
    ...seed.workspace,
    provider: "slack",
    name: TARGET_NAME,
  } as const;
  await page.route(`**${WORKSPACES}`, (route) =>
    route.fulfill({
      json: [
        {
          ...seed,
          workspace: { ...seed.workspace, id: SANDBOX, name: SANDBOX_NAME },
          account: {
            ...seed.account,
            id: ChatAccountId.make("chac_sandbox_fixture"),
            workspaceId: SANDBOX,
          },
          sync: null,
        },
        {
          workspace: { ...workspace, id: FIRST, name: FIRST_NAME },
          account: {
            ...seed.account,
            id: ChatAccountId.make("chac_first_slack"),
            workspaceId: FIRST,
          },
          sync: null,
        },
        {
          workspace: { ...workspace, status: status() },
          account: seed.account,
          sync: progress(),
        },
      ] satisfies WorkspaceConnection[],
    })
  );
  return workspace.id;
};

const openGeneral = async (page: Page, workspace: ChatWorkspaceId) => {
  const response = await page.request.get(
    `/v1/chat/sidebar?workspaceId=${workspace}`
  );
  expect(response.ok()).toBe(true);
  const { rows }: SidebarPage = await response.json();
  const general = rows.find(
    ({ conversation }) => conversation.name === "general"
  );
  if (general === undefined) {
    throw new Error("Expected the seeded #general channel");
  }
  await openChat(
    page,
    `/w/chat?workspace=${workspace}&conversation=${general.conversation.id}`
  );
  await expect(composer(page, "Message #general")).toBeEditable();
};

const withRole = async (
  page: Page,
  role: "admin" | "member",
  run: () => Promise<void>
) => {
  const { session, user } = await ownerSession(page);
  const setRole = (next: typeof role | "owner") =>
    stackQuery(
      "UPDATE member SET role = $1 WHERE organization_id = $2 AND user_id = $3",
      [next, session.activeOrganizationId, user.id]
    );
  await setRole(role);
  try {
    await run();
  } finally {
    await setRole("owner");
  }
};

test("an owner can choose history for the current Slack workspace, not the first connection", async ({
  page,
}) => {
  const workspace = await workspaceFixture(page, () => null);
  await openChat(page, `/w/chat?workspace=${workspace}`);
  const choose = page.getByRole("link", { name: CHOOSE });
  await expect(choose).toHaveAttribute("href", path(workspace));
  await themedShots(page, SHOTS, "owner-no-history");

  await openGeneral(page, workspace);
  const requested = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `${WORKSPACES}/${workspace}/import`
  );
  await choose.click();
  expect((await requested).ok()).toBe(true);
  await expect(
    page
      .getByRole("combobox", { name: "Slack workspace" })
      .getByText(TARGET_NAME, { exact: true })
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Channels" })).toBeVisible();
  await themedShots(page, SHOTS, "owner-workspace-settings");
  const picker = page.getByRole("combobox", { name: "Slack workspace" });
  await picker.click();
  await expect(page.getByRole("option", { name: FIRST_NAME })).toBeVisible();
  await expect(page.getByRole("option", { name: SANDBOX_NAME })).toHaveCount(0);
  await picker.press("Escape");
  await page.reload();
  await expect(
    page
      .getByRole("combobox", { name: "Slack workspace" })
      .getByText(TARGET_NAME, { exact: true })
  ).toBeVisible();
});

test("an admin can reach history settings while syncing and still choose channels after progress becomes null", async ({
  page,
}) => {
  const starting = { conversations: 1, backfilled: 0, complete: 0 };
  let progress: WorkspaceConnection["sync"] = starting;
  const workspace = await workspaceFixture(page, () => progress);
  await withRole(page, "admin", async () => {
    await openChat(page, `/w/chat?workspace=${workspace}`);
    const sync = page.locator("[data-design=sync-card]");
    await expect(sync.getByRole("link", { name: MANAGE })).toHaveAttribute(
      "href",
      path(workspace)
    );
    await themedShots(page, SHOTS, "admin-syncing");
    progress = null;
    await expect(sync).toHaveCount(0);
    const choose = page.getByRole("link", { name: CHOOSE });
    await expect(choose).toHaveAttribute("href", path(workspace));
    await choose.click();
    await expect(page.getByRole("heading", { name: "Channels" })).toBeVisible();
    await expect(page).toHaveURL(
      (url) => url.pathname + url.search === path(workspace)
    );
  });
});

test("a member knows who can enable history, retains live chat and cannot manage imports", async ({
  page,
}) => {
  let status: WorkspaceConnection["workspace"]["status"] = "connecting";
  const workspace = await workspaceFixture(
    page,
    () => null,
    () => status
  );
  await withRole(page, "member", async () => {
    await openChat(page, `/w/chat?workspace=${workspace}&tab=all`);
    await expect(page.getByText(`Syncing ${TARGET_NAME}`)).toBeVisible();
    await expect(page.getByText(NO_HISTORY, { exact: false })).toHaveCount(0);
    status = "live";
    const guidance = page.getByText(ASK_ADMIN, { exact: false });
    await expect(guidance).toBeVisible();
    await themedShots(page, SHOTS, "member-notifications");
    await openGeneral(page, workspace);
    await expect(guidance).toBeVisible();
    await expect(page.getByRole("link", { name: CHOOSE })).toHaveCount(0);
    await composer(page, "Message #general").fill("A live chat draft");
    await themedShots(page, SHOTS, "member-live-chat");

    const settings = await page.request.get(
      `${WORKSPACES}/${workspace}/import`
    );
    expect(settings.status()).toBe(403);
    await page.goto(path(workspace));
    await expect(page.getByText("Admins only", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Import history from" })
    ).toHaveCount(0);
  });
});

const desktopSignedOutOfSlack = (page: Page, workspace: ChatWorkspaceId) =>
  page.addInitScript((id) => {
    const listeners = new Set<(statuses: unknown) => void>();
    let first = true;
    Object.defineProperty(window, "avazalDesktop", {
      value: {
        call: (channel: string) => {
          if (channel !== "signInSlack") {
            return Promise.resolve(null);
          }
          const outcome = first ? "timed_out" : "cancelled";
          first = false;
          return Promise.resolve(outcome);
        },
        invoke: (channel: string) => {
          if (channel === "requestSlackImport") {
            for (const listener of listeners) {
              listener([{ workspaceId: id, status: "signed_out" }]);
            }
          }
          return Promise.resolve();
        },
        on: (channel: string, listener: (statuses: unknown) => void) => {
          if (channel === "slackImport") {
            listeners.add(listener);
          }
          return () => listeners.delete(listener);
        },
      },
    });
  }, workspace);

test("a desktop signed out of Slack can turn on Full sync from Notifications", async ({
  page,
}) => {
  const workspace = await workspaceFixture(page, () => null);
  await desktopSignedOutOfSlack(page, workspace);
  await openChat(page, `/w/chat?workspace=${workspace}`);
  await expect(
    chatSidebar(page).getByRole("heading", { name: "Notifications" })
  ).toBeVisible();
  const fullSync = page.locator("[data-design=sidebar-full-sync]");
  await expect(fullSync).toHaveCount(1);
  await themedShots(page, SHOTS, "notifications-signed-out");

  const button = fullSync.getByRole("button", { name: "Turn on Full sync" });
  await button.click();
  const status = fullSync.getByRole("status");
  await expect(status).toHaveText("Slack sign-in timed out. Try again.");
  await themedShots(page, SHOTS, "notifications-sign-in-timeout");
  await button.click();
  await expect(button).toBeEnabled();
  await expect(status).toHaveCount(0);
});
