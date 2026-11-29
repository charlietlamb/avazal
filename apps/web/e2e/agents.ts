import type { Access } from "@avazal/schema/agents/connections/access";
import { Connection } from "@avazal/schema/agents/connections/connection";
import {
  CONNECTIONS_PATH,
  OAUTH_PATH,
} from "@avazal/schema/agents/connections/connections-api";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { RunView } from "@avazal/schema/agents/runs/run";
import {
  RUNS_PATH,
  RunSnapshot,
  runEventsPath,
} from "@avazal/schema/agents/runs/runs-api";
import { expect, type Page } from "@playwright/test";
import { Schema } from "effect";

export const removeAllKeys = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/v1/agents/connections", {
      credentials: "include",
    });
    const keys = (await response.json()) as { id: string; mine: boolean }[];
    for (const key of keys.filter(({ mine }) => mine)) {
      await fetch(`/v1/agents/connections/${key.id}`, {
        method: "DELETE",
        credentials: "include",
      });
    }
  });

export const openConnect = async (page: Page) => {
  await page.goto("/settings/coding-agents");
  await page.getByRole("button", { name: "Connect an agent" }).click();
  return page.getByRole("dialog");
};

export const routeRow = (page: Page, route: string) =>
  page.getByRole("dialog").locator(`[data-route="${route}"]`);

export const connectFakeAgent = async (page: Page) => {
  await page.goto("/agents");
  await removeAllKeys(page);
  const connect = await openConnect(page);
  await routeRow(page, "capy.key")
    .getByRole("button", { name: "Add key" })
    .click();
  await connect.getByLabel("API key").fill("fake_e2e_key_1234");
  await connect.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(connect).toHaveCount(0);
  await page.goto("/agents");
};

export const ensureFakeKey = (page: Page) =>
  page.evaluate(async () => {
    const keys: { harness: string }[] = await (
      await fetch("/v1/agents/connections", { credentials: "include" })
    ).json();
    if (!keys.some(({ harness }) => harness === "fake")) {
      await fetch("/v1/agents/connections", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          _tag: "PasteKey",
          key: "fake_e2e_key_1234",
          shared: false,
        }),
      });
    }
  });

export const encodeConnection = Schema.encodeSync(Connection);

export const connection = (
  harness: HarnessId,
  access: Access,
  fields: Partial<Connection> = {}
): Connection => ({
  id: AgentConnectionId.make(`acred_e2e_${harness}_${access._tag}`),
  provider: HARNESS_INFO[harness].provider,
  harness,
  access,
  label: "E2E",
  principal: "e2e@avazal.com",
  shared: false,
  mine: true,
  status: "ok",
  targets: [{ id: "acme/demo", label: "acme/demo" }],
  createdAt: new Date(),
  ...fields,
});

export const serveConnections = (
  page: Page,
  list: () => readonly Connection[]
) =>
  page.route(`**${CONNECTIONS_PATH}`, (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: list().map((item) => encodeConnection(item)) })
      : route.fallback()
  );

const encodeRun = Schema.encodeSync(RunView);
const encodeSnapshot = Schema.encodeSync(RunSnapshot);

export const serveRuns = (page: Page, runs: readonly RunView[]) =>
  page.route(`**${RUNS_PATH}**`, (route) => {
    const { pathname } = new URL(route.request().url());
    const run = runs.find(({ id }) =>
      pathname.startsWith(`${RUNS_PATH}/${id}`)
    );
    if (route.request().method() !== "GET") {
      return route.fallback();
    }
    if (pathname === RUNS_PATH) {
      return route.fulfill({ json: runs.map((item) => encodeRun(item)) });
    }
    if (run === undefined) {
      return route.fallback();
    }
    return pathname === runEventsPath(run.id)
      ? route.fulfill({ contentType: "text/event-stream", body: "" })
      : route.fulfill({ json: encodeSnapshot({ run, events: [] }) });
  });

export const SIGN_IN_URL = "https://hoplite.example/oauth/authorize?state=e2e";

export const serveSignIn = async (page: Page) => {
  await page.route(`**${OAUTH_PATH}`, (route) =>
    route.fulfill({ json: { url: SIGN_IN_URL } })
  );
  await page
    .context()
    .route("https://hoplite.example/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<p>Hoplite</p>" })
    );
};
