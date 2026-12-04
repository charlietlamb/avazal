import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { DEVICES_PATH } from "@avazal/schema/agents/devices/devices-api";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { AgentDeviceId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  CONNECTABLE,
  routeOf,
  routesOf,
} from "@avazal/schema/agents/runs/routes";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { expect, type Page, test } from "@playwright/test";
import { Option } from "effect";
import {
  chooseRoute,
  connection,
  encodeConnection,
  openConnect,
  removeAllKeys,
  SIGN_IN_URL,
  serveConnections,
  serveDevices,
  serveRuns,
  serveSignIn,
} from "../agents";

const FIRE_URL =
  "https://api.anthropic.com/v1/claude_code/routines/trig_e2e/fire";

const MAC_NAME = "E2E MacBook";

const LONG_MAC_NAME =
  "Charlie's MacBook Pro 16-inch (2024) · Studio desk by the window";

const device = (online: boolean) =>
  ({
    _tag: "Device",
    deviceId: AgentDeviceId.make("adev_e2e"),
    deviceName: MAC_NAME,
    cli: "claude",
    version: "2.1.4",
    plan: "Max",
    online,
    lastSeenAt: new Date(),
  }) as const;

const mac = (online: boolean, name = MAC_NAME) => ({
  id: AgentDeviceId.make("adev_e2e"),
  name,
  online,
  lastSeenAt: new Date(Date.now() - 3_600_000),
  clis: [
    {
      cli: "claude" as const,
      version: "2.1.4",
      signedIn: true,
      account: "e2e@avazal.com",
      plan: "Max",
      targets: [{ id: "acme/demo", label: "acme/demo" }],
    },
    {
      cli: "codex" as const,
      version: "0.40.0",
      signedIn: false,
      account: null,
      plan: null,
      targets: [],
    },
  ],
});

const LIVE_ROUTES = CONNECTABLE.flatMap((harness) =>
  routesOf(harness).map((access) => ({
    harness,
    access,
    followUps: Option.exists(
      routeOf(harness, access),
      ({ delivery }) => delivery.length > 0
    ),
  }))
);

const liveRun = ({
  harness,
  access,
}: (typeof LIVE_ROUTES)[number]): RunView => ({
  id: AgentRunId.make(`arun_e2e_${harness}_${access}`),
  harness,
  connectionId: null,
  access,
  title: `Rename Later to Saved ${harness} ${access}`,
  target: null,
  state: "working",
  externalUrl: "https://claude.ai/code/session_01E2E",
  replyId: null,
  source: { _tag: "Direct" },
  bound: false,
  requesterId: "u_e2e",
  lastSeq: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const routesOnScreen = (page: Page) =>
  page
    .getByRole("dialog")
    .locator("[data-route]")
    .evaluateAll((rows) =>
      rows.map((row) => row.getAttribute("data-route") ?? "")
    );

for (const theme of ["light", "dark"] as const) {
  test.describe(theme, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/w/agents");
      await removeAllKeys(page);
    });

    test(`the dropdown lists every agent in ROUTES order with its routes best first · ${theme}`, async ({
      page,
    }, info) => {
      const dialog = await openConnect(page);
      await expect(
        dialog.getByRole("heading", { name: "Connect an agent" })
      ).toBeVisible();
      await page.screenshot({ path: info.outputPath(`dialog-${theme}.png`) });
      await dialog.getByRole("combobox", { name: "Agent" }).click();
      await expect(page.getByRole("option")).toHaveText(
        CONNECTABLE.map(
          (harness) => new RegExp(`${HARNESS_INFO[harness].name}$`)
        )
      );
      await page.screenshot({
        path: info.outputPath(`agent-menu-${theme}.png`),
      });
      await page.keyboard.press("Escape");

      for (const harness of CONNECTABLE) {
        await chooseRoute(page, harness);
        const routes = routesOf(harness);
        expect(await routesOnScreen(page)).toEqual(
          routes.length > 1
            ? routes.map((access) => `${harness}.${access}`)
            : []
        );
        if (routes.length > 1) {
          await expect(
            dialog.locator(`[data-route="${harness}.${routes[0]}"]`)
          ).toHaveAttribute("aria-pressed", "true");
        }
      }
    });

    test(`a key connects from the dialog · ${theme}`, async ({
      page,
    }, info) => {
      await openConnect(page);
      const dialog = await chooseRoute(page, "capy");
      await dialog.getByLabel("API key").fill("fake_e2e_key_1234");
      await page.screenshot({ path: info.outputPath(`key-${theme}.png`) });
      await dialog
        .getByRole("button", { name: "Connect", exact: true })
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.locator("[data-credential]")).toHaveCount(1);
      await page.screenshot({
        path: info.outputPath(`key-connected-${theme}.png`),
      });
    });

    test(`a pasted routine is sent as a personal routine · ${theme}`, async ({
      page,
    }, info) => {
      const routine = connection("claude", {
        _tag: "Routine",
        routineId: "trig_e2e",
      });
      let saved = false;
      await serveConnections(page, () => (saved ? [routine] : []));
      const posted = page.waitForRequest(
        (request) =>
          request.method() === "POST" && request.url().endsWith("/connections")
      );
      await page.route("**/v1/agents/connections", (route) => {
        if (route.request().method() !== "POST") {
          return route.fallback();
        }
        saved = true;
        return route.fulfill({ json: encodeConnection(routine) });
      });
      await openConnect(page);
      const dialog = await chooseRoute(page, "claude", "routine");
      const connect = dialog.getByRole("button", {
        name: "Connect",
        exact: true,
      });
      await expect(connect).toBeDisabled();
      await dialog.getByLabel("Routine URL").fill(FIRE_URL);
      await dialog.getByLabel("Token").fill("sk-ant-oat01-e2e-routine");
      await expect(
        dialog.getByText("Only you can start runs with it")
      ).toBeVisible();
      await page.screenshot({ path: info.outputPath(`routine-${theme}.png`) });
      await connect.click();
      expect((await posted).postDataJSON()).toEqual({
        _tag: "PasteRoutine",
        fireUrl: FIRE_URL,
        token: "sk-ant-oat01-e2e-routine",
      });
      await expect(dialog).toHaveCount(0);
      await expect(
        page.locator("[data-credential]").getByText("Routine · E2E")
      ).toBeVisible();
    });

    test(`Hoplite OAuth opens sign-in, waits, then shows the account · ${theme}`, async ({
      page,
    }, info) => {
      const granted = connection("hoplite", {
        _tag: "OAuth",
        scopes: ["runs"],
        expiresAt: new Date(Date.now() + 3_600_000),
      });
      let signedIn = false;
      await serveConnections(page, () => (signedIn ? [granted] : []));
      await serveSignIn(page);
      await openConnect(page);
      const dialog = await chooseRoute(page, "hoplite", "oauth");
      await page.screenshot({ path: info.outputPath(`oauth-${theme}.png`) });
      const popup = page.waitForEvent("popup");
      await dialog
        .getByRole("button", { name: routeCopy("hoplite", "oauth").action })
        .click();
      await expect(await popup).toHaveURL(SIGN_IN_URL);
      await page.bringToFront();
      await expect(dialog.getByText("Waiting for Hoplite")).toBeVisible();
      await expect(
        dialog.getByRole("link", { name: "Open sign-in again" })
      ).toHaveAttribute("href", SIGN_IN_URL);
      await page.screenshot({
        path: info.outputPath(`oauth-wait-${theme}.png`),
      });

      signedIn = true;
      await expect(
        dialog.getByText(`Connected as ${granted.principal}`)
      ).toBeVisible();
      await page.screenshot({
        path: info.outputPath(`oauth-connected-${theme}.png`),
      });
    });

    test(`the page is one line and a button when nothing is connected · ${theme}`, async ({
      page,
    }, info) => {
      await serveConnections(page, () => []);
      await serveDevices(page, []);
      await page.goto("/w/settings/coding-agents");
      await expect(page.getByText("No agents connected yet.")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Connect an agent" })
      ).toHaveCount(1);
      await expect(page.locator("[data-credential]")).toHaveCount(0);
      await page.screenshot({
        path: info.outputPath(`page-empty-${theme}.png`),
      });
    });

    test(`a broken connection reconnects through the preselected dialog · ${theme}`, async ({
      page,
    }, info) => {
      const expired = connection(
        "hoplite",
        { _tag: "OAuth", scopes: ["runs"], expiresAt: new Date() },
        { status: "broken" }
      );
      await serveConnections(page, () => [expired]);
      await serveSignIn(page);
      await page.goto("/w/settings/coding-agents");
      const row = page.locator(`[data-credential="${expired.id}"]`);
      await expect(row.getByText("Sign-in expired")).toBeVisible();
      await page.screenshot({
        path: info.outputPath(`page-broken-${theme}.png`),
      });

      await row.getByRole("button", { name: "Reconnect" }).click();
      const dialog = page.getByRole("dialog");
      await expect(
        dialog.getByRole("combobox", { name: "Agent" })
      ).toContainText("Hoplite");
      await expect(
        dialog.locator('[data-route="hoplite.oauth"]')
      ).toHaveAttribute("aria-pressed", "true");
      await page.screenshot({
        path: info.outputPath(`broken-dialog-${theme}.png`),
      });
      const popup = page.waitForEvent("popup");
      await dialog
        .getByRole("button", { name: routeCopy("hoplite", "oauth").action })
        .click();
      await expect(await popup).toHaveURL(SIGN_IN_URL);
      await page.bringToFront();
      await expect(dialog.getByText("Waiting for Hoplite")).toBeVisible();
    });

    test(`an offline Mac keeps its tools and the dialog waits for it · ${theme}`, async ({
      page,
    }, info) => {
      await serveConnections(page, () => [connection("claude", device(false))]);
      await serveDevices(page, [mac(false)]);
      await page.goto("/w/settings/coding-agents");
      const computer = page.locator("[data-device=adev_e2e]");
      await expect(computer).toContainText("Offline");
      await expect(page.locator("[data-device-cli=claude]")).toContainText(
        "Signed in"
      );
      await expect(page.locator("[data-device-cli=codex]")).toContainText(
        "Signed out"
      );
      await page.screenshot({
        path: info.outputPath(`page-mac-offline-${theme}.png`),
      });

      const dialog = await openConnect(page);
      await expect(dialog.getByText("Waiting for your Mac")).toBeVisible();
      await expect(dialog.getByText(`${MAC_NAME} is offline`)).toBeVisible();
      await page.screenshot({
        path: info.outputPath(`device-offline-${theme}.png`),
      });
    });

    test(`many connections and a long Mac name wrap without truncating · ${theme}`, async ({
      page,
    }, info) => {
      await serveConnections(page, () => [
        connection("claude", device(true)),
        connection("claude", { _tag: "Routine", routineId: "trig_e2e" }),
        connection("codex", { _tag: "Key", hint: "••••c0d3" }),
        connection(
          "cursor",
          { _tag: "Key", hint: "••••a11e" },
          { shared: true }
        ),
        connection("devin", { _tag: "Key", hint: "••••d3v1" }),
        connection("capy", { _tag: "Key", hint: "••••b7e1" }),
        connection("hoplite", {
          _tag: "OAuth",
          scopes: ["runs"],
          expiresAt: new Date(Date.now() + 3_600_000),
        }),
      ]);
      await serveDevices(page, [mac(true, LONG_MAC_NAME)]);
      await page.goto("/w/settings/coding-agents");
      await expect(page.locator("[data-credential]")).toHaveCount(7);
      const name = page
        .locator("[data-device=adev_e2e]")
        .getByText(LONG_MAC_NAME);
      await expect(name).toBeVisible();
      expect(
        await name.evaluate((node) => node.scrollWidth <= node.clientWidth)
      ).toBe(true);
      await page.screenshot({
        fullPage: true,
        path: info.outputPath(`page-many-${theme}.png`),
      });
    });

    test(`the picker shows each route and an offline Mac falls back · ${theme}`, async ({
      page,
    }, info) => {
      const capy = connection("capy", { _tag: "Key", hint: "••••b7e1" });
      const linked = connection("claude", device(false));
      await serveConnections(page, () => [linked, capy]);
      await page.goto("/w/agents");
      const prompt = page.locator("#prompt");
      await prompt.fill("fix invite links");
      const picker = page.getByRole("button", {
        name: "Agent: Claude Code, offline",
      });
      await expect(picker.locator("[data-offline]")).toBeVisible();
      const notice = page.locator("[data-route-notice=Browser]");
      await expect(notice).toContainText(
        "Your Claude plan runs from the Avazal app on your Mac."
      );
      await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();
      await page.screenshot({
        path: info.outputPath(`browser-fallback-${theme}.png`),
      });

      await picker.click();
      const agents = page.getByRole("listbox", { name: "Agents" });
      const options = agents.getByRole("option");
      await expect(options).toHaveCount(3);
      await expect(options.nth(0)).toContainText(`your plan · ${MAC_NAME}`);
      await expect(options.nth(1)).toContainText("API key ••••b7e1");
      await expect(options.nth(2)).toContainText("Connect an agent…");
      await page.screenshot({ path: info.outputPath(`picker-${theme}.png`) });
      await agents.getByRole("option", { name: "Capy" }).click();
      await expect(notice).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Agent: Capy" })
      ).toBeVisible();
    });

    test(`a registered Mac links its plan · ${theme}`, async ({
      page,
    }, info) => {
      await page.evaluate(
        ([path, name]) =>
          fetch(`${path}/adev_e2e`, {
            method: "PUT",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name,
              clis: [
                {
                  cli: "claude",
                  version: "2.1.4",
                  signedIn: true,
                  account: "e2e@avazal.com",
                  plan: "Max",
                  targets: [{ id: "acme/demo", label: "acme/demo" }],
                },
              ],
            }),
          }),
        [DEVICES_PATH, MAC_NAME] as const
      );
      await openConnect(page);
      const dialog = await chooseRoute(page, "claude", "device");
      const linked = dialog.locator("[data-device=adev_e2e]");
      await expect(linked).toContainText("2.1.4 · signed in · Max");
      await page.screenshot({ path: info.outputPath(`device-${theme}.png`) });
      await linked.getByRole("button", { name: "Connect" }).click();
      await expect(dialog).toHaveCount(0);
      const row = page.locator("[data-credential]");
      await expect(row).toContainText(`Your plan · ${MAC_NAME}`);
      await expect(row).toContainText("Online");
      await expect(page.locator("[data-device-cli=claude]")).toContainText(
        "1 repo"
      );
      await page.screenshot({
        path: info.outputPath(`device-connected-${theme}.png`),
      });
    });

    test(`a live run offers follow-ups only where its route takes them · ${theme}`, async ({
      page,
    }) => {
      await serveRuns(page, LIVE_ROUTES.map(liveRun));
      for (const route of LIVE_ROUTES) {
        const run = liveRun(route);
        await page.goto(`/w/agents?run=${run.id}`);
        await expect(
          page.getByRole("heading", { name: run.title })
        ).toBeVisible();
        await expect(page.getByLabel("Message the agent")).toHaveCount(
          route.followUps ? 1 : 0
        );
      }
    });
  });
}
