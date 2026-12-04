import type { LocalMcpStatus } from "@avazal/schema/desktop/desktop";
import { APP_CLI_PATH as CLI } from "@avazal/schema/desktop/local-mcp";
import { expect, type Page, test } from "@playwright/test";
import { identity, serveIdentities, shot } from "../identities";
import {
  layoutScore,
  recordShifts,
  settle,
  shiftReport,
  takeShifts,
} from "../layout-shift";

const CLAUDE = identity("claude");

interface LocalMcpAsk {
  readonly forget?: string;
  readonly set?: { readonly agent: string; readonly added: boolean };
}

const desktopWithLocalMcp = async (page: Page) => {
  let status: LocalMcpStatus = {
    running: true,
    cli: { command: CLI, args: ["mcp"] },
    agents: [
      { agent: "claude-code", added: false },
      { agent: "codex", added: false },
      { agent: "cursor", added: false },
    ],
    clients: [],
  };
  await page.exposeFunction(
    "e2eLocalMcp",
    ({ set }: LocalMcpAsk): LocalMcpStatus => {
      if (set === undefined) {
        return status;
      }
      if (set.agent === "cursor") {
        throw new Error("Cursor config is read-only");
      }
      status = {
        ...status,
        agents: status.agents.map((state) =>
          state.agent === set.agent ? { ...state, added: set.added } : state
        ),
        clients:
          set.agent === "claude-code"
            ? [{ client: "claude-code", identityId: CLAUDE.id }]
            : status.clients,
      };
      return status;
    }
  );
  await page.addInitScript(() => {
    const scope = window as unknown as Record<string, unknown>;
    const localMcp = scope.e2eLocalMcp as (input: unknown) => Promise<unknown>;
    scope.avazalDesktop = {
      call: (_channel: string, input: unknown) => localMcp(input),
      invoke: () => Promise.resolve(),
      on: () => () => undefined,
      read: () => Promise.resolve("e2e"),
    };
  });
};

const row = (page: Page, title: string) =>
  page.locator(`[data-local-mcp="${title}"]`);

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ colorScheme: theme }));

    test(`every agent shares one row and others get a copyable config · ${theme}`, async ({
      context,
      page,
    }, info) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await recordShifts(page);
      await desktopWithLocalMcp(page);
      await serveIdentities(page, { identities: [CLAUDE] });
      await page.goto("/w/settings/agents");

      await expect(row(page, "Cursor")).toContainText("Not added");
      await expect(row(page, "Other agents")).not.toContainText(CLI);
      await settle(page);
      const shifts = await takeShifts(page);
      expect(layoutScore(shifts), shiftReport(shifts)).toBe(0);
      await shot(page, info, "local-mcp-default", theme);

      await row(page, "Claude Code")
        .getByRole("button", { name: "Add" })
        .click();
      await row(page, "Codex").getByRole("button", { name: "Add" }).click();
      await expect(row(page, "Claude Code")).toContainText("Posts as Claude");
      await expect(row(page, "Codex")).toContainText(
        "Added · restart Codex to connect"
      );
      const lanes = await page
        .locator("[data-local-mcp] button:last-of-type")
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getBoundingClientRect().right)
        );
      expect(new Set(lanes).size).toBe(1);
      await shot(page, info, "local-mcp-installed", theme);

      await row(page, "Cursor").getByRole("button", { name: "Add" }).click();
      await expect(row(page, "Cursor").getByRole("alert")).toHaveText(
        "Couldn’t update Cursor. Try again."
      );
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
      await shot(page, info, "local-mcp-error", theme);

      const other = row(page, "Other agents");
      await other.getByRole("button", { name: "Show config" }).click();
      const config = other.locator("[data-code-block]");
      await expect(config).toContainText('"command": ');
      await expect(config).toContainText(CLI);
      await shot(page, info, "local-mcp-config", theme);

      await config.getByRole("button", { name: "Copy code" }).click();
      await expect(
        config.getByRole("button", { name: "Copied" })
      ).toBeVisible();
      const copied = JSON.parse(
        await page.evaluate(() => navigator.clipboard.readText())
      );
      expect(copied).toEqual({
        mcpServers: { avazal: { command: CLI, args: ["mcp"] } },
      });
      await shot(page, info, "local-mcp-copied", theme);

      await other.getByRole("button", { name: "Hide config" }).click();
      await expect(config).toHaveCount(0);
    });
  });
}
