import { DEVICES_PATH } from "@avazal/schema/agents/devices/devices-api";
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
  connection,
  encodeConnection,
  openConnect,
  removeAllKeys,
  routeRow,
  SIGN_IN_URL,
  serveConnections,
  serveRuns,
  serveSignIn,
} from "../agents";

const [GROUPED, SINGLE] = [
  CONNECTABLE.filter((harness) => routesOf(harness).length > 1),
  CONNECTABLE.filter((harness) => routesOf(harness).length === 1),
];

const BEST_FIRST = [...GROUPED, ...SINGLE].flatMap((harness) =>
  routesOf(harness).map((access) => `${harness}.${access}`)
);

const FIRE_URL =
  "https://api.anthropic.com/v1/claude_code/routines/trig_e2e/fire";

const MAC_NAME = "E2E MacBook";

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
      await page.goto("/agents");
      await removeAllKeys(page);
    });

    test(`Connect an agent lists every route best first and a key connects · ${theme}`, async ({
      page,
    }, info) => {
      const dialog = await openConnect(page);
      await expect(
        dialog.getByRole("heading", { name: "Connect an agent" })
      ).toBeVisible();
      expect(await routesOnScreen(page)).toEqual(BEST_FIRST);
      await page.screenshot({ path: info.outputPath(`routes-${theme}.png`) });

      await routeRow(page, "capy.key")
        .getByRole("button", { name: "Add key" })
        .click();
      await expect(
        dialog.getByRole("heading", { name: "Connect Capy" })
      ).toBeVisible();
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
      const dialog = await openConnect(page);
      await routeRow(page, "claude.routine")
        .getByRole("button", { name: "Paste" })
        .click();
      await expect(
        dialog.getByRole("heading", { name: "Connect a Claude Code routine" })
      ).toBeVisible();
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
      await page.screenshot({
        path: info.outputPath(`routine-connected-${theme}.png`),
      });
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
      const dialog = await openConnect(page);
      const popup = page.waitForEvent("popup");
      await routeRow(page, "hoplite.oauth")
        .getByRole("button", { name: "Sign in ↗" })
        .click();
      const tab = await popup;
      await expect(tab).toHaveURL(SIGN_IN_URL);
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

    test(`a broken connection reconnects from settings · ${theme}`, async ({
      page,
    }, info) => {
      const expired = connection(
        "hoplite",
        { _tag: "OAuth", scopes: ["runs"], expiresAt: new Date() },
        { status: "broken" }
      );
      await serveConnections(page, () => [expired]);
      await serveSignIn(page);
      await page.goto("/settings/coding-agents");
      const row = page.locator(`[data-credential="${expired.id}"]`);
      await expect(row.getByText("Sign-in expired")).toBeVisible();
      await page.screenshot({
        path: info.outputPath(`broken-row-${theme}.png`),
      });

      await row.getByRole("button", { name: "Reconnect" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByText("Hoplite sign-in expired")).toBeVisible();
      await page.screenshot({
        path: info.outputPath(`broken-dialog-${theme}.png`),
      });
      const popup = page.waitForEvent("popup");
      await dialog.getByRole("button", { name: "Reconnect ↗" }).click();
      await expect(await popup).toHaveURL(SIGN_IN_URL);
      await page.bringToFront();
      await expect(dialog.getByText("Waiting for Hoplite")).toBeVisible();
    });

    test(`the picker shows each route and an offline Mac falls back · ${theme}`, async ({
      page,
    }, info) => {
      const capy = connection("capy", { _tag: "Key", hint: "••••b7e1" });
      const mac = connection("claude", device(false));
      await serveConnections(page, () => [mac, capy]);
      await page.goto("/agents");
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
      const dialog = await openConnect(page);
      await routeRow(page, "claude.device")
        .getByRole("button", { name: "Connect" })
        .click();
      const mac = dialog.locator("[data-device=adev_e2e]");
      await expect(mac).toContainText("2.1.4 · signed in · Max");
      await page.screenshot({ path: info.outputPath(`device-${theme}.png`) });
      await mac.getByRole("button", { name: "Connect" }).click();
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
    }, info) => {
      await serveRuns(page, LIVE_ROUTES.map(liveRun));
      for (const route of LIVE_ROUTES) {
        const run = liveRun(route);
        await page.goto(`/agents?run=${run.id}`);
        await expect(
          page.getByRole("heading", { name: run.title })
        ).toBeVisible();
        await expect(page.getByLabel("Message the agent")).toHaveCount(
          route.followUps ? 1 : 0
        );
        if (route.access === "routine") {
          await page.screenshot({
            path: info.outputPath(`link-run-${theme}.png`),
          });
        }
      }
    });
  });
}
